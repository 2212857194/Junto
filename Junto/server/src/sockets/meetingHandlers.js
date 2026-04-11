// server/src/sockets/meetingHandlers.js
import RoomParticipantsRepository from "../infra/drizzle/repositories/RoomParticipantsRepository.js";
import RoomConnectionsRepository from "../infra/drizzle/repositories/RoomConnectionsRepository.js";
import AttendanceRepository from "../infra/drizzle/repositories/AttendanceRepository.js";
import RoomStateService from "../services/meeting/roomStateService.js";
import { RoomWhiteboard } from "../models/RoomWhiteboard.js";
import RoomNotesRepository from "../infra/drizzle/repositories/RoomNotesRepository.js";
import RoomsRepository from "../infra/drizzle/repositories/RoomsRepository.js";
import MessagesRepository from "../infra/drizzle/repositories/MessagesRepository.js";
import ChatsRepository from "../infra/drizzle/repositories/ChatsRepository.js";
import UserProfileRepository from "../infra/drizzle/repositories/UserProfileRepository.js";
import summarizerService from "../services/ai/summarizerService.js";
import { AIService } from "../services/ai/AIService.js";
import transcriptionService from "../services/ai/TranscriptionService.js";
import { TranslationService } from "../services/ai/TranslationService.js";
import TTSService from "../services/ai/TTSService.js";
import MeetingTranslationsRepository from "../infra/drizzle/repositories/MeetingTranslationsRepository.js";

/**
 * Meeting socket handlers: join-room, leave-room and disconnect
 * Emits: participants-updated, participant:joined, participant:left, room-participants-update
 */
const meetingHandlers = (io) => {
  io.on("connection", (socket) => {
    console.log(`🎧 [meetingHandlers] socket connected: ${socket.id}`);
    try {
      if (socket.userId) {
        socket.join(`user:${socket.userId}`);
        console.log(
          `[meetingHandlers] socket ${socket.id} auto-joined user:${socket.userId}`,
        );
      }
    } catch (e) {
      console.warn(
        `[meetingHandlers] failed to auto-join user room for socket ${socket.id}:`,
        e?.message || e,
      );
    }
    // In-memory whiteboard persistence per room (basic)
    // shape: Map<roomId, { owner: socketId|null, enabled: bool, ops: [] }>
    if (!io._roomWhiteboards) io._roomWhiteboards = new Map();
    // In-memory summary flags per room (single-use enable by a participant)
    if (!io._roomSummaryFlags) io._roomSummaryFlags = new Map();
    const roomWhiteboards = io._roomWhiteboards;
    const roomSummaryFlags = io._roomSummaryFlags;

    async function broadcastParticipants(roomId, reason = null) {
      try {
        // Try to produce a richer canonical snapshot using the participants repository
        let canonical = { participants: [] };
        try {
          const parts = await RoomParticipantsRepository.findByRoomId(roomId, {
            limit: 1000,
          });

          // Enrich participant rows with profile names when display_name is missing
          canonical.participants = await Promise.all(
            (parts || []).map(async (p) => {
              let resolvedName = p.display_name || null;
              if (!resolvedName && p.user_id) {
                try {
                  const profile = await UserProfileRepository.findByUserId(
                    p.user_id,
                  );
                  if (profile && (profile.full_name || profile.display_name))
                    resolvedName = profile.full_name || profile.display_name;
                } catch (ee) {
                  // ignore profile lookup errors
                }
              }
              return {
                id: p.user_id || p.guest_session_id || p.participant_id,
                displayName: resolvedName || null,
                audioEnabled: !!(
                  p.last_media_state && p.last_media_state.audio
                ),
                videoEnabled: !!(
                  p.last_media_state && p.last_media_state.video
                ),
                micLockedByHost: !!p.mic_locked_by_host,
                cameraLockedByHost: !!p.camera_locked_by_host,
                is_hand_raised: !!p.is_hand_raised,
                is_pinned: !!p.is_pinned,
              };
            }),
          );
        } catch (e) {
          // fallback to RoomStateService if repository query fails
          const svc = await RoomStateService.getRoomMediaState(roomId);
          if (svc && Array.isArray(svc.participants))
            canonical.participants = svc.participants;
        }

        if (canonical && canonical.participants) {
          io.to(roomId).emit("participants-updated", canonical.participants);
        }

        // Also broadcast raw socket list (peerId + socketId + user info)
        try {
          const roomSockets = io.sockets.adapter.rooms.get(roomId);
          if (roomSockets) {
            const participants = Array.from(roomSockets).map((socketId) => {
              const s = io.sockets.sockets.get(socketId);
              return {
                socketId: s?.id,
                peerId: s?.peerId || null,
                userId: s?.userId || null,
                userName: s?.userName || null,
              };
            });
            io.to(roomId).emit("room-participants-update", participants);
          }
        } catch (e) {
          // ignore
        }
      } catch (e) {
        console.warn(
          "[meetingHandlers] broadcastParticipants failed:",
          e?.message || e,
        );
      }
    }

    socket.on("join-room", async (payload = {}) => {
      try {
        console.log(
          `[meetingHandlers] join-room from socket ${socket.id} handshake.cookies=${socket.handshake?.headers?.cookie} userId=${socket.userId}`,
        );
        // Give a short window for any other per-connection auth resolution (workspaceHandlers) to complete
        if (!socket.userId) {
          const waitForUser = async (timeoutMs = 300) => {
            const start = Date.now();
            while (!socket.userId && Date.now() - start < timeoutMs) {
              // eslint-disable-next-line no-await-in-loop
              await new Promise((r) => setTimeout(r, 50));
            }
          };
          try {
            await waitForUser(300);
          } catch (e) {}
        }

        // If socket not yet associated with user, try resolving server session from handshake cookies synchronously
        if (!socket.userId && socket.handshake?.headers?.cookie) {
          try {
            const cookieStr = socket.handshake.headers.cookie || "";
            const cookies = Object.fromEntries(
              cookieStr.split(";").map((c) => {
                const idx = c.indexOf("=");
                const name = idx >= 0 ? c.slice(0, idx).trim() : c.trim();
                const val =
                  idx >= 0 ? decodeURIComponent(c.slice(idx + 1).trim()) : "";
                return [name, val];
              }),
            );
            const sessionId = cookies.session_id || cookies.sessionId || null;
            if (sessionId) {
              const SessionsRepository = (
                await import("../infra/drizzle/repositories/SessionsRepository.js")
              ).default;
              const session = await SessionsRepository.findById(sessionId);
              if (session && session.user_id) {
                const AuthUsersRepository = (
                  await import("../infra/drizzle/repositories/AuthUsersRepository.js")
                ).default;
                const user = await AuthUsersRepository.findById(
                  session.user_id,
                );
                if (user) {
                  socket.user = user;
                  socket.userId = user.id || null;
                  socket.userEmail = user.email || null;
                  socket.userName = user.name || user.email || null;
                  socket.isAuthenticated = true;
                  try {
                    if (socket.userId) socket.join(`user:${socket.userId}`);
                  } catch (e) {}
                  console.log(
                    `[meetingHandlers] resolved session for join-room: userId=${socket.userId}`,
                  );
                }
              }
            }
          } catch (e) {
            console.warn(
              "meetingHandlers: session resolve in join-room failed:",
              e?.message || e,
            );
          }
        }
        const roomId = payload.roomId;
        const peerId = payload.peerId || null;
        let guestSessionId = payload.guestSessionId || null;
        let displayName = payload.displayName || socket.userName || "guest";

        if (!roomId) {
          socket.emit("meeting:error", { message: "roomId required" });
          return;
        }

        socket.roomId = roomId;
        socket.peerId = peerId;
        // ensure guestSessionId exists for guests so we can persist them
        if (!socket.userId && !guestSessionId) {
          // generate a UUID v4 to use as guest_session_id (DB column is uuid)
          try {
            const { randomUUID } = await import("crypto");
            guestSessionId = randomUUID();
          } catch (e) {
            // fallback to simple uuid-like string
            guestSessionId =
              "00000000-0000-4000-8000-" +
              Math.random().toString(16).slice(2, 14);
          }
        }
        socket.guestSessionId = guestSessionId;
        // If this socket is authenticated, DO NOT trust client-provided displayName.
        // Prefer canonical profile/full_name from DB and sanitize obvious guest placeholders.
        if (socket.userId) {
          try {
            let canonical = null;
            try {
              const profile = await UserProfileRepository.findByUserId(
                socket.userId,
              );
              if (profile && (profile.full_name || profile.display_name))
                canonical = profile.full_name || profile.display_name;
            } catch (e) {}

            if (!canonical) {
              try {
                const AuthUsersRepository = (
                  await import("../infra/drizzle/repositories/AuthUsersRepository.js")
                ).default;
                const authUser = await AuthUsersRepository.findById(
                  socket.userId,
                );
                if (authUser && (authUser.name || authUser.email))
                  canonical = authUser.name || authUser.email;
              } catch (e) {}
            }

            const looksLikeGuestName =
              typeof displayName === "string" &&
              (displayName.includes("Personal Room") ||
                displayName.startsWith("Guest_"));

            if (canonical) socket.userName = canonical;
            else if (looksLikeGuestName) socket.userName = null;
            else socket.userName = displayName;
          } catch (e) {
            socket.userName = displayName;
          }
        } else {
          socket.userName = displayName;
        }
        // initialize translation preferences on socket
        socket.translationEnabled = false;
        socket.translationOutputLang = null;
        socket.ttsEnabled = false;

        // join socket.io room
        socket.join(roomId);

        // ensure socket knows if summary enabled for this room
        try {
          socket.isSummaryEnabled = !!(roomSummaryFlags.get(roomId) === true);
        } catch (e) {}

        // upsert connection row
        try {
          await RoomConnectionsRepository.upsert({
            room_id: roomId,
            socket_id: socket.id,
            peer_id: peerId,
            user_id: socket.userId || null,
            connection_status: "connected",
            joined_at: new Date(),
            updated_at: new Date(),
          });
        } catch (e) {
          console.warn(
            "[meetingHandlers] RoomConnections upsert failed:",
            e?.message || e,
          );
        }

        // ensure participant exists in participants table (authenticated or guest)
        try {
          if (socket.userId) {
            // For registered users, never trust client-supplied displayName.
            let canonicalDisplay = socket.userName || displayName || null;
            try {
              const profile = await UserProfileRepository.findByUserId(
                socket.userId,
              );
              if (profile && (profile.full_name || profile.display_name))
                canonicalDisplay = profile.full_name || profile.display_name;
              else {
                try {
                  const AuthUsersRepository = (
                    await import("../infra/drizzle/repositories/AuthUsersRepository.js")
                  ).default;
                  const u = await AuthUsersRepository.findById(socket.userId);
                  if (u && (u.name || u.email))
                    canonicalDisplay = u.name || u.email;
                } catch (e) {}
              }
            } catch (e) {}

            // sanitize obvious guest placeholders
            if (
              typeof displayName === "string" &&
              (displayName.includes("Personal Room") ||
                displayName.startsWith("Guest_"))
            ) {
              if (canonicalDisplay) {
                // use canonical from DB
              } else {
                // fall back to null to avoid persisting guest-looking name for registered user
                canonicalDisplay = null;
              }
            }

            await RoomParticipantsRepository.upsertByRoomAndUser({
              room_id: roomId,
              user_id: socket.userId,
              display_name: canonicalDisplay,
              user_type: "registered",
              last_media_state: { peerId },
              is_active: true,
              updated_at: new Date(),
            });
          } else if (guestSessionId) {
            // mark or add guest participant row
            try {
              const existing =
                await RoomParticipantsRepository.findByRoomAndGuestSession(
                  roomId,
                  guestSessionId,
                );
              if (existing) {
                await RoomParticipantsRepository.updateByParticipantId(
                  existing.participant_id,
                  {
                    last_media_state: { peerId },
                    is_active: true,
                    updated_at: new Date(),
                  },
                );
              } else {
                await RoomParticipantsRepository.add({
                  room_id: roomId,
                  guest_session_id: guestSessionId,
                  display_name: displayName,
                  is_active: true,
                  last_media_state: { peerId },
                });
              }
            } catch (e) {
              console.warn(
                "[meetingHandlers] Guest participant upsert failed:",
                e?.message || e,
              );
            }
          }
        } catch (e) {
          console.warn(
            "[meetingHandlers] participant ensure failed:",
            e?.message || e,
          );
        }

        // Create an attendance row for this join (records join_time and identity)
        try {
          const attendanceRecord = await AttendanceRepository.create({
            room_id: roomId,
            user_id: socket.userId || null,
            user_name: displayName,
            join_time: new Date(),
            created_at: new Date(),
          });
          // store attendance id on socket for later leave-time update
          if (attendanceRecord && attendanceRecord.attendance_id) {
            socket.attendanceId = attendanceRecord.attendance_id;
          }
        } catch (e) {
          // fail silently - do not prevent join; higher level services may correct
        }

        // Determine current media state if available and notify room about new participant
        let audioEnabled = false;
        let videoEnabled = false;
        try {
          const canonical = await RoomStateService.getRoomMediaState(roomId);
          if (canonical && canonical.participants) {
            const match = canonical.participants.find(
              (p) =>
                p.userId === socket.userId ||
                p.guestSessionId === guestSessionId ||
                (p.last_media_state && p.last_media_state.peerId === peerId),
            );
            if (match) {
              audioEnabled =
                !!match.last_media_state?.audio && !match.mic_locked_by_host;
              videoEnabled =
                !!match.last_media_state?.video && !match.camera_locked_by_host;
            }
          }
        } catch (e) {}

        io.to(roomId).emit("participant:joined", {
          peerId,
          userName: displayName,
          userId: socket.userId || null,
          socketId: socket.id,
          joinedAt: Date.now(),
          audioEnabled,
          videoEnabled,
        });

        // send current whiteboard state to the newly joined socket (if any)
        try {
          const wb = roomWhiteboards.get(roomId) || {
            owner: null,
            enabled: false,
            ops: [],
          };
          socket.emit("whiteboard:state", {
            enabled: !!wb.enabled,
            ops: wb.ops || [],
            owner: wb.owner || null,
          });
        } catch (e) {}

        // Broadcast updated participants list
        await broadcastParticipants(roomId, "join");
      } catch (e) {
        console.error("[meetingHandlers] join-room error:", e?.message || e);
        try {
          socket.emit("meeting:error", { message: "Failed to join room" });
        } catch (e) {}
      }
    });

    // Simple WebRTC signaling relay: relay offers/answers/ice candidates to specific socket or room
    socket.on("webrtc:signal", async (data = {}) => {
      try {
        const to = data.to || null; // target socket id
        const roomId = data.roomId || socket.roomId || null;
        if (to) {
          // direct relay to specific socket
          io.to(to).emit("webrtc:signal", { ...data, from: socket.id });
        } else if (roomId) {
          // broadcast to room (exclude sender)
          socket.to(roomId).emit("webrtc:signal", { ...data, from: socket.id });
        }
      } catch (e) {
        console.warn("webrtc:signal relay failed:", e?.message || e);
      }
    });

    // Allow a participant to enable a post-meeting summary for the room (single-use)
    socket.on("enable:room:summary", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        roomSummaryFlags.set(roomId, true);
        socket.isSummaryEnabled = true;
        // attempt to persist flag on room if schema supports it (best-effort)
        try {
          await RoomsRepository.update(roomId, { is_summary_enabled: true });
        } catch (e) {
          // ignore if DB column doesn't exist
        }
        // ack back to requester
        try {
          socket.emit("summary:enabled", { success: true });
        } catch (e) {}
      } catch (e) {
        console.warn("enable:room:summary failed:", e && e.message);
      }
    });

    // Backward-compatible alias: accept 'summary:enabled' from clients
    socket.on("summary:enabled", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        roomSummaryFlags.set(roomId, true);
        socket.isSummaryEnabled = true;
        try {
          await RoomsRepository.update(roomId, { is_summary_enabled: true });
        } catch (e) {}
        try {
          socket.emit("summary:enabled:ack", { success: true });
        } catch (e) {}
      } catch (e) {
        console.warn("summary:enabled handler failed:", e && e.message);
      }
    });

    // Store participant preferences such as translationEnabled and output language
    socket.on("participant:preferences", async (prefs = {}) => {
      try {
        console.log(
          `[meetingHandlers] participant:preferences from ${socket.id}:`,
          JSON.stringify(prefs),
        );
        socket.translationEnabled = !!prefs.translationEnabled;
        socket.translationOutputLang = prefs.outputLang || null;
        socket.ttsEnabled = !!prefs.ttsEnabled;

        // Persist translation preferences to room_participants.last_media_state where possible
        try {
          const roomId = socket.roomId || null;
          if (!roomId) return;
          let participant = null;
          if (socket.userId) {
            participant = await RoomParticipantsRepository.findByRoomAndUser(
              roomId,
              socket.userId,
            );
          }
          if (!participant && socket.guestSessionId) {
            participant =
              await RoomParticipantsRepository.findByRoomAndGuestSession(
                roomId,
                socket.guestSessionId,
              );
          }
          if (!participant && socket.peerId) {
            participant = await RoomParticipantsRepository.findByPeerId(
              roomId,
              socket.peerId,
            );
          }

          const lastMedia = (participant && participant.last_media_state) || {};
          lastMedia.translationEnabled = !!prefs.translationEnabled;
          lastMedia.translationOutputLang = prefs.outputLang || null;

          if (participant && participant.participant_id) {
            await RoomParticipantsRepository.updateByParticipantId(
              participant.participant_id,
              {
                last_media_state: lastMedia,
                updated_at: new Date(),
              },
            );
          } else {
            // If no persistent participant row exists and we have user/guest id, attempt upsert
            if (socket.userId) {
              // Ensure authoritative display name for registered users
              let display = socket.userName || null;
              try {
                const profile = await UserProfileRepository.findByUserId(
                  socket.userId,
                );
                if (profile && (profile.full_name || profile.display_name))
                  display = profile.full_name || profile.display_name;
                else {
                  try {
                    const AuthUsersRepository = (
                      await import("../infra/drizzle/repositories/AuthUsersRepository.js")
                    ).default;
                    const u = await AuthUsersRepository.findById(socket.userId);
                    if (u && (u.name || u.email)) display = u.name || u.email;
                  } catch (e) {}
                }
              } catch (e) {}

              // sanitize guest-like client names
              if (
                typeof socket.userName === "string" &&
                (socket.userName.includes("Personal Room") ||
                  socket.userName.startsWith("Guest_"))
              ) {
                if (!display) display = null;
              }

              await RoomParticipantsRepository.upsertByRoomAndUser({
                room_id: roomId,
                user_id: socket.userId,
                display_name: display,
                last_media_state: lastMedia,
                is_active: true,
                updated_at: new Date(),
              });
            } else if (socket.guestSessionId) {
              // add guest participant if missing
              await RoomParticipantsRepository.add({
                room_id: roomId,
                guest_session_id: socket.guestSessionId,
                display_name: socket.userName || null,
                is_active: true,
                last_media_state: lastMedia,
              }).catch(() => null);
            }
          }
        } catch (e) {
          // ignore persistence errors - preferences remain in-memory
        }
        // ack back to requester so clients can sync UI
        try {
          socket.emit("participant:preferences:ack", {
            translationEnabled: socket.translationEnabled,
            outputLang: socket.translationOutputLang,
            ttsEnabled: socket.ttsEnabled,
          });
        } catch (e) {}
      } catch (e) {
        // ignore
      }
    });

    socket.on("leave-room", async (payload = {}) => {
      try {
        let roomId = payload.roomId || socket.roomId;
        // fallback: try to recover roomId from connections table if missing
        if (!roomId) {
          try {
            const conn = await RoomConnectionsRepository.findBySocketId(
              socket.id,
            );
            if (conn && conn.room_id) roomId = conn.room_id;
            if (!socket.userId && conn && conn.user_id)
              socket.userId = conn.user_id;
          } catch (e) {}
        }
        if (!roomId) return;

        // mark connection disconnected
        try {
          await RoomConnectionsRepository.updateBySocketId(roomId, socket.id, {
            connection_status: "disconnected",
            disconnected_at: new Date(),
            updated_at: new Date(),
          });
        } catch (e) {
          console.warn(
            "[meetingHandlers] updateBySocketId failed on leave:",
            e?.message || e,
          );
        }

        // mark participant inactive if exists. Try several fallbacks to locate participant.
        try {
          if (socket.userId) {
            await RoomParticipantsRepository.updateByRoomAndUser(
              roomId,
              socket.userId,
              {
                is_active: false,
                leave_time: new Date(),
                updated_at: new Date(),
              },
            );
          } else if (socket.guestSessionId) {
            await RoomParticipantsRepository.updateByRoomAndGuestSession(
              roomId,
              socket.guestSessionId,
              {
                is_active: false,
                leave_time: new Date(),
                updated_at: new Date(),
              },
            );
          } else if (socket.peerId) {
            // try to find participant by peerId and update by participant_id
            const p = await RoomParticipantsRepository.findByPeerId(
              roomId,
              socket.peerId,
            );
            if (p && p.participant_id) {
              await RoomParticipantsRepository.updateByParticipantId(
                p.participant_id,
                {
                  is_active: false,
                  leave_time: new Date(),
                  updated_at: new Date(),
                },
              );
            }
          }
        } catch (e) {
          console.warn(
            "[meetingHandlers] mark participant inactive failed:",
            e?.message || e,
          );
        }

        // Update attendance leave_time when participant leaves
        try {
          if (socket.attendanceId) {
            await AttendanceRepository.updateLeaveTime(
              socket.attendanceId,
              new Date(),
            );
            socket.attendanceId = null;
          }
        } catch (e) {
          // ignore
        }

        socket.leave(roomId);

        io.to(roomId).emit("participant:left", {
          peerId: socket.peerId || null,
          socketId: socket.id,
        });

        // If this socket owned the whiteboard, release it and broadcast hide
        try {
          const wb = roomWhiteboards.get(roomId);
          if (wb && wb.owner === socket.id) {
            wb.enabled = false;
            wb.owner = null;
            wb.ops = [];
            roomWhiteboards.set(roomId, wb);
            io.to(roomId).emit("whiteboard:toggle", { enabled: false });
          }
        } catch (e) {}

        await broadcastParticipants(roomId, "leave");

        // If room is now empty, and AI features (transcription) enabled for the room, finalize meeting
        try {
          const roomSockets = io.sockets.adapter.rooms.get(roomId);
          const count = roomSockets ? roomSockets.size : 0;
          if (!count) {
            try {
              const room = await RoomsRepository.findById(roomId);
              const shouldSummary = !!roomSummaryFlags.get(roomId);
              if (room && room.enable_ai_features && shouldSummary) {
                // run finalize in background but do not block the socket handler
                (async () => {
                  try {
                    await summarizerService.finalizeMeeting(roomId, {
                      sendEmail: true,
                    });
                  } catch (e) {
                    console.warn(
                      "Error finalizing meeting after leave (background):",
                      e?.message || e,
                    );
                  }
                })();
              }
            } catch (e) {
              console.warn(
                "Error scheduling finalize meeting:",
                e?.message || e,
              );
            }
          }
        } catch (e) {}
      } catch (e) {
        console.warn("[meetingHandlers] leave-room failed:", e?.message || e);
      }
    });

    socket.on("disconnect", async (reason) => {
      try {
        let roomId = socket.roomId;
        // if roomId missing (unexpected), try to recover from connections table
        let conn = null;
        if (!roomId) {
          try {
            conn = await RoomConnectionsRepository.findBySocketId(socket.id);
            if (conn && conn.room_id) {
              roomId = conn.room_id;
            }
            if (!socket.userId && conn && conn.user_id)
              socket.userId = conn.user_id;
          } catch (e) {}
        }
        if (roomId) {
          try {
            await RoomConnectionsRepository.markDisconnectedBySocket(socket.id);
          } catch (e) {}

          try {
            if (socket.userId) {
              await RoomParticipantsRepository.updateByRoomAndUser(
                roomId,
                socket.userId,
                {
                  is_active: false,
                  leave_time: new Date(),
                  updated_at: new Date(),
                },
              );
            } else if (socket.guestSessionId) {
              await RoomParticipantsRepository.updateByRoomAndGuestSession(
                roomId,
                socket.guestSessionId,
                {
                  is_active: false,
                  leave_time: new Date(),
                  updated_at: new Date(),
                },
              );
            } else if (socket.peerId) {
              // fallback: try find participant by peerId
              const p = await RoomParticipantsRepository.findByPeerId(
                roomId,
                socket.peerId,
              );
              if (p && p.participant_id) {
                await RoomParticipantsRepository.updateByParticipantId(
                  p.participant_id,
                  {
                    is_active: false,
                    leave_time: new Date(),
                    updated_at: new Date(),
                  },
                );
              }
            } else if (conn && conn.user_id) {
              // final fallback: update by user from connection row
              await RoomParticipantsRepository.updateByRoomAndUser(
                conn.room_id,
                conn.user_id,
                {
                  is_active: false,
                  leave_time: new Date(),
                  updated_at: new Date(),
                },
              );
            }
          } catch (e) {}

          // Update attendance leave_time on disconnect
          try {
            if (socket.attendanceId) {
              await AttendanceRepository.updateLeaveTime(
                socket.attendanceId,
                new Date(),
              );
              socket.attendanceId = null;
            }
          } catch (e) {}

          // emit left event and broadcast snapshot
          io.to(roomId).emit("participant:left", {
            peerId: socket.peerId || null,
            socketId: socket.id,
            reason,
          });

          // If this socket owned a whiteboard, release it
          try {
            const wb = roomWhiteboards.get(roomId);
            if (wb && wb.owner === socket.id) {
              wb.enabled = false;
              wb.owner = null;
              wb.ops = [];
              roomWhiteboards.set(roomId, wb);
              io.to(roomId).emit("whiteboard:toggle", { enabled: false });
            }
          } catch (e) {}

          await broadcastParticipants(roomId, "disconnect");

          // If the room is now empty, trigger finalization if AI features are enabled
          try {
            const roomSockets = io.sockets.adapter.rooms.get(roomId);
            const count = roomSockets ? roomSockets.size : 0;
            if (!count) {
              try {
                const room = await RoomsRepository.findById(roomId);
                const shouldSummary = !!roomSummaryFlags.get(roomId);
                if (room && room.enable_ai_features && shouldSummary) {
                  // run in background to avoid blocking disconnect
                  (async () => {
                    try {
                      await summarizerService.finalizeMeeting(roomId, {
                        sendEmail: true,
                      });
                    } catch (ee) {
                      console.warn(
                        "Error finalizing meeting after disconnect (background):",
                        ee?.message || ee,
                      );
                    }
                  })();
                }
              } catch (ee) {
                console.warn(
                  "Error finalizing meeting after disconnect:",
                  ee?.message || ee,
                );
              }
            }
          } catch (e) {}
        }
      } catch (e) {
        console.warn(
          "[meetingHandlers] disconnect handler failed:",
          e?.message || e,
        );
      }
    });

    // Client can request that transcription/AI features be enabled for the room
    socket.on("meeting:enable-transcription", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        const enable = data.enable !== false;
        if (!roomId) return;

        await RoomsRepository.update(roomId, { enable_ai_features: enable });
        socket.emit("meeting:transcription:enabled", { enabled: enable });
        io.to(roomId).emit("meeting:transcription:changed", {
          enabled: enable,
        });
      } catch (e) {
        console.warn("meeting:enable-transcription failed:", e?.message || e);
      }
    });

    // Allow clients to request an immediate participants snapshot
    socket.on("request-participants", async () => {
      try {
        const roomId = socket.roomId;
        if (roomId) await broadcastParticipants(roomId, "manual-request");
      } catch (e) {}
    });

    // Accept an explicit identity binding from client-side to associate a socket with a registered user
    socket.on("participant:identity", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        const identity = data.identity || null;
        if (!roomId || !identity) return;

        // Allow a small window for any async per-connection auth (workspaceHandlers) to finish
        if (!socket.userId) {
          const waitForUser = async (timeoutMs = 300) => {
            const start = Date.now();
            while (!socket.userId && Date.now() - start < timeoutMs) {
              // eslint-disable-next-line no-await-in-loop
              await new Promise((r) => setTimeout(r, 50));
            }
          };
          try {
            await waitForUser(300);
          } catch (e) {}
        }

        // If socket still not associated with user, try resolving server session from handshake cookies synchronously
        if (!socket.userId && socket.handshake?.headers?.cookie) {
          try {
            const cookieStr = socket.handshake.headers.cookie || "";
            const cookies = Object.fromEntries(
              cookieStr.split(";").map((c) => {
                const idx = c.indexOf("=");
                const name = idx >= 0 ? c.slice(0, idx).trim() : c.trim();
                const val =
                  idx >= 0 ? decodeURIComponent(c.slice(idx + 1).trim()) : "";
                return [name, val];
              }),
            );
            const sessionId = cookies.session_id || cookies.sessionId || null;
            if (sessionId) {
              const SessionsRepository = (
                await import("../infra/drizzle/repositories/SessionsRepository.js")
              ).default;
              const session = await SessionsRepository.findById(sessionId);
              if (session && session.user_id) {
                const AuthUsersRepository = (
                  await import("../infra/drizzle/repositories/AuthUsersRepository.js")
                ).default;
                const user = await AuthUsersRepository.findById(
                  session.user_id,
                );
                if (user) {
                  socket.user = user;
                  socket.userId = user.id || null;
                  socket.userEmail = user.email || null;
                  socket.userName = user.name || user.email || null;
                  socket.isAuthenticated = true;
                  try {
                    if (socket.userId) socket.join(`user:${socket.userId}`);
                  } catch (e) {}
                  console.log(
                    `[meetingHandlers] resolved session for participant:identity: userId=${socket.userId} socket=${socket.id}`,
                  );
                }
              }
            }
          } catch (e) {
            console.warn(
              "meetingHandlers: session resolve in participant:identity failed:",
              e?.message || e,
            );
          }
        }

        console.log(
          `[meetingHandlers] participant:identity received for socket ${socket.id} userId=${socket.userId} roomId=${roomId}`,
          { identity },
        );

        // If the socket was already resolved to an authenticated user via session cookie,
        // prefer that server-side identity over any client-provided guest id.
        if (socket.userId) {
          // force registered handling and override client-provided id
          identity.id = socket.userId;
          identity.user_type = "registered";
        }

        // Decide routing based on declared user_type (recompute after any override)
        let userType = socket.userId
          ? "registered"
          : identity.user_type ||
            identity.userType ||
            (identity.role === "guest" ? "guest" : "registered");
        function isUuid(v) {
          return (
            typeof v === "string" &&
            /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(
              v,
            )
          );
        }

        if (userType === "registered" && identity.id && isUuid(identity.id)) {
          // Treat identity.id as a true user_id (UUID). Do NOT accept session ids here.
          socket.userId = identity.id;
          socket.avatar = identity.avatar || socket.avatar || null;
          socket.userType = "registered";

          // For registered users, override any client-supplied name with canonical DB value.
          try {
            let canonical = null;
            try {
              const profile = await UserProfileRepository.findByUserId(
                socket.userId,
              );
              if (profile && (profile.full_name || profile.display_name))
                canonical = profile.full_name || profile.display_name;
            } catch (e) {}
            if (!canonical) {
              try {
                const AuthUsersRepository = (
                  await import("../infra/drizzle/repositories/AuthUsersRepository.js")
                ).default;
                const authUser = await AuthUsersRepository.findById(
                  socket.userId,
                );
                if (authUser && (authUser.name || authUser.email))
                  canonical = authUser.name || authUser.email;
              } catch (e) {}
            }

            const looksLikeGuestName =
              typeof identity.name === "string" &&
              (identity.name.includes("Personal Room") ||
                identity.name.startsWith("Guest_"));

            if (canonical) {
              socket.userName = canonical;
            } else if (looksLikeGuestName) {
              // do not accept guest-like client name for registered user
              socket.userName = null;
            } else {
              socket.userName = identity.name || socket.userName || null;
            }
          } catch (e) {
            socket.userName = identity.name || socket.userName || null;
          }

          try {
            // Migrate any existing guest row (by guestSessionId) to this user row
            if (socket.guestSessionId) {
              const existing =
                await RoomParticipantsRepository.findByRoomAndGuestSession(
                  roomId,
                  socket.guestSessionId,
                );
              if (existing && existing.participant_id) {
                // prefer canonical profile name when available
                let display = socket.userName || existing.display_name || null;
                try {
                  const profile = await UserProfileRepository.findByUserId(
                    socket.userId,
                  );
                  if (profile && (profile.full_name || profile.display_name))
                    display = profile.full_name || profile.display_name;
                  else {
                    try {
                      const AuthUsersRepository = (
                        await import("../infra/drizzle/repositories/AuthUsersRepository.js")
                      ).default;
                      const u = await AuthUsersRepository.findById(
                        socket.userId,
                      );
                      if (u && (u.name || u.email)) display = u.name || u.email;
                    } catch (e) {}
                  }
                } catch (e) {}

                // If the (client) display looked like a guest placeholder, prefer canonical
                if (
                  typeof identity.name === "string" &&
                  (identity.name.includes("Personal Room") ||
                    identity.name.startsWith("Guest_"))
                ) {
                  // ensure display uses canonical if available, otherwise null
                  if (!display) display = null;
                }

                await RoomParticipantsRepository.updateByParticipantId(
                  existing.participant_id,
                  {
                    user_id: socket.userId,
                    guest_session_id: null,
                    display_name: display,
                    user_type: "registered",
                    updated_at: new Date(),
                  },
                );
              }
            }

            // Ensure a participant row exists for the authenticated user; prefer profile display name
            let displayName = socket.userName || identity.name || null;
            try {
              const profile = await UserProfileRepository.findByUserId(
                socket.userId,
              );
              if (profile && (profile.full_name || profile.display_name))
                displayName = profile.full_name || profile.display_name;
              else {
                try {
                  const AuthUsersRepository = (
                    await import("../infra/drizzle/repositories/AuthUsersRepository.js")
                  ).default;
                  const u = await AuthUsersRepository.findById(socket.userId);
                  if (u && (u.name || u.email)) displayName = u.name || u.email;
                } catch (e) {}
              }
            } catch (e) {}

            // sanitize guest-like client names
            if (
              typeof identity.name === "string" &&
              (identity.name.includes("Personal Room") ||
                identity.name.startsWith("Guest_"))
            ) {
              // prefer DB-derived displayName; if none, null to avoid persisting guest placeholders
              if (!displayName) displayName = null;
            }

            await RoomParticipantsRepository.upsertByRoomAndUser({
              room_id: roomId,
              user_id: socket.userId,
              display_name: displayName,
              user_type: "registered",
              last_media_state: { peerId: socket.peerId },
              is_active: true,
              updated_at: new Date(),
            });
          } catch (e) {
            console.warn(
              "[meetingHandlers] participant:identity persistence failed:",
              e?.message || e,
            );
          }

          // log verified identity and broadcast snapshot
          try {
            let roomTitle = roomId;
            try {
              const r = await RoomsRepository.findById(roomId);
              if (r && r.title) roomTitle = r.title;
            } catch (e) {}
            const roleLabel = identity.role || socket.userType || "registered";
            console.log(
              `[Identity Verified]: ${String(roleLabel).charAt(0).toUpperCase() + String(roleLabel).slice(1)} ${socket.userName} is correctly synced as [${roleLabel}] with UUID [${socket.userId}] in Room ${roomTitle}.`,
            );
          } catch (e) {}

          try {
            await broadcastParticipants(roomId, "identity-bound");
          } catch (e) {}
        } else if (userType === "guest" && identity.id && !socket.userId) {
          // Treat identity.id as a guest session id
          // If the client explicitly claims 'registered' but we couldn't resolve a user,
          // do not allow creation of a guest row — higher trust required.
          if (identity.user_type === "registered") {
            console.warn(
              `[meetingHandlers] participant:identity rejected: client claimed registered but no server-side user resolved for socket ${socket.id}`,
            );
            return;
          }
          console.log(
            `[meetingHandlers] handling guest identity for socket ${socket.id}: guestId=${identity.id} socket.userId=${socket.userId}`,
          );
          socket.guestSessionId = identity.id;
          socket.userName = identity.name || socket.userName || null;
          socket.userType = "guest";

          try {
            const existing =
              await RoomParticipantsRepository.findByRoomAndGuestSession(
                roomId,
                socket.guestSessionId,
              );
            if (existing) {
              await RoomParticipantsRepository.updateByParticipantId(
                existing.participant_id,
                {
                  last_media_state: { peerId: socket.peerId },
                  is_active: true,
                  display_name: socket.userName || existing.display_name,
                  updated_at: new Date(),
                },
              );
            } else {
              await RoomParticipantsRepository.add({
                room_id: roomId,
                guest_session_id: socket.guestSessionId,
                display_name: socket.userName || null,
                is_active: true,
                last_media_state: { peerId: socket.peerId },
              });
            }
          } catch (e) {
            console.warn(
              "[meetingHandlers] participant:identity (guest) persistence failed:",
              e?.message || e,
            );
          }

          try {
            let roomTitle = roomId;
            try {
              const r = await RoomsRepository.findById(roomId);
              if (r && r.title) roomTitle = r.title;
            } catch (e) {}
            console.log(
              `[Identity Verified]: Guest ${socket.userName || socket.guestSessionId} is synced as [guest] in Room ${roomTitle}.`,
            );
          } catch (e) {}

          try {
            await broadcastParticipants(roomId, "identity-bound");
          } catch (e) {}
        }
      } catch (e) {
        console.warn(
          "[meetingHandlers] participant:identity handler failed:",
          e?.message || e,
        );
      }
    });

    // Allow client to request the server-resolved identity for this socket (useful when session cookie auth applied server-side)
    socket.on("request-user-identity", (data = {}, cb) => {
      try {
        if (typeof cb !== "function") cb = () => {};
        if (socket.userId) {
          cb(null, {
            id: socket.userId,
            name: socket.userName || null,
            user_type: "registered",
          });
        } else if (socket.guestSessionId) {
          cb(null, {
            id: socket.guestSessionId,
            name: socket.userName || null,
            user_type: "guest",
          });
        } else {
          cb(null, null);
        }
      } catch (e) {
        try {
          cb(e?.message || String(e));
        } catch (er) {}
      }
    });

    // Whiteboard toggle and drawing events (persisted to DB)
    const wbModel = new RoomWhiteboard();
    socket.on("whiteboard:toggle", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        const enable = !!data.enabled;
        const wb = roomWhiteboards.get(roomId) || {
          owner: null,
          enabled: false,
          ops: [],
        };

        if (enable) {
          // If already enabled by someone else, deny
          if (wb.enabled && wb.owner && wb.owner !== socket.id) {
            socket.emit("whiteboard:toggle:denied", {
              message: "Whiteboard already enabled by another participant",
            });
            return;
          }
          wb.enabled = true;
          wb.owner = socket.id;
          // persist to DB: create a whiteboard row if none exists
          try {
            if (!wb.dbId) {
              const created = await wbModel.create({
                room_id: roomId,
                whiteboard_data: { ops: [] },
                created_by: socket.userId || null,
                current_color: "#000000",
              });
              let dbId = null;
              if (Array.isArray(created) && created.length)
                dbId = created[0]?.whiteboard_id || null;
              else if (created && created.whiteboard_id)
                dbId = created.whiteboard_id;
              wb.dbId = dbId;
            }
            roomWhiteboards.set(roomId, wb);
            io.to(roomId).emit("whiteboard:toggle", {
              enabled: true,
              owner: socket.id,
              dbId: wb.dbId,
            });
          } catch (e) {
            roomWhiteboards.set(roomId, wb);
            io.to(roomId).emit("whiteboard:toggle", {
              enabled: true,
              owner: socket.id,
            });
          }
        } else {
          // Only owner can disable
          if (wb.owner && wb.owner !== socket.id) {
            socket.emit("whiteboard:toggle:denied", {
              message: "Only the presenter can close the whiteboard",
            });
            return;
          }
          wb.enabled = false;
          wb.owner = null;
          // persist ops and clear
          try {
            if (wb.dbId) {
              await wbModel.update(wb.dbId, {
                whiteboard_data: { ops: wb.ops || [] },
                updated_at: new Date(),
              });
            }
          } catch (e) {}
          wb.ops = [];
          roomWhiteboards.set(roomId, wb);
          io.to(roomId).emit("whiteboard:toggle", { enabled: false });
        }
      } catch (e) {
        console.warn(
          "[meetingHandlers] whiteboard:toggle failed",
          e?.message || e,
        );
      }
    });

    socket.on("whiteboard:draw", async (payload = {}) => {
      try {
        const roomId = payload.roomId || socket.roomId;
        if (!roomId) return;
        const wb = roomWhiteboards.get(roomId) || {
          owner: null,
          enabled: false,
          ops: [],
        };
        if (!wb.enabled) return;

        // Append to ops (simple persistence). Keep cap to avoid memory blowup
        wb.ops = wb.ops || [];
        const op = Object.assign({}, payload, {
          sender: socket.id,
          ts: Date.now(),
        });
        wb.ops.push(op);
        if (wb.ops.length > 5000) wb.ops.shift();
        roomWhiteboards.set(roomId, wb);

        // persist to DB if possible (async)
        try {
          if (wb.dbId) {
            await wbModel.update(wb.dbId, {
              whiteboard_data: { ops: wb.ops },
              updated_at: new Date(),
            });
          }
        } catch (e) {}

        // Broadcast drawing op to everyone in room except sender
        socket
          .to(roomId)
          .emit(
            "whiteboard:draw",
            Object.assign({}, payload, { senderId: socket.id }),
          );
      } catch (e) {
        console.warn(
          "[meetingHandlers] whiteboard:draw failed",
          e?.message || e,
        );
      }
    });

    // Raise hand / lower hand
    socket.on("raise-hand", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        // Update participant record if possible
        if (socket.userId) {
          await RoomParticipantsRepository.updateByRoomAndUser(
            roomId,
            socket.userId,
            {
              is_hand_raised: true,
              updated_at: new Date(),
            },
          );
        } else if (socket.guestSessionId) {
          await RoomParticipantsRepository.updateByRoomAndGuestSession(
            roomId,
            socket.guestSessionId,
            {
              is_hand_raised: true,
              updated_at: new Date(),
            },
          );
        }
        // broadcast to room
        io.to(roomId).emit("participant:hand", {
          peerId: socket.peerId || null,
          socketId: socket.id,
          userId: socket.userId || null,
          raised: true,
        });
        await broadcastParticipants(roomId, "raise-hand");
      } catch (e) {
        console.warn("[meetingHandlers] raise-hand failed:", e?.message || e);
      }
    });

    socket.on("lower-hand", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        if (socket.userId) {
          await RoomParticipantsRepository.updateByRoomAndUser(
            roomId,
            socket.userId,
            {
              is_hand_raised: false,
              updated_at: new Date(),
            },
          );
        } else if (socket.guestSessionId) {
          await RoomParticipantsRepository.updateByRoomAndGuestSession(
            roomId,
            socket.guestSessionId,
            {
              is_hand_raised: false,
              updated_at: new Date(),
            },
          );
        }
        io.to(roomId).emit("participant:hand", {
          peerId: socket.peerId || null,
          socketId: socket.id,
          userId: socket.userId || null,
          raised: false,
        });
        await broadcastParticipants(roomId, "lower-hand");
      } catch (e) {
        console.warn("[meetingHandlers] lower-hand failed:", e?.message || e);
      }
    });

    // Shared notes: create and list
    socket.on("room:note:create", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        const note = await RoomNotesRepository.create({
          room_id: roomId,
          user_id: socket.userId || null,
          note_text: data.content || "",
          is_shared: !!data.isShared,
          created_at: new Date(),
        });
        // attach user profile info when available for display
        let userProfile = null;
        try {
          if (note && note.user_id) {
            userProfile = await UserProfileRepository.findByUserId(
              note.user_id,
            );
          }
        } catch (e) {}

        const payload = Object.assign({}, note, {
          user_name: userProfile?.full_name || socket.userName || null,
          avatar_url: userProfile?.avatar_url || null,
        });

        // broadcast updated notes (simpler: send the created note)
        io.to(roomId).emit("room:notes:created", payload);
      } catch (e) {
        console.warn(
          "[meetingHandlers] room:note:create failed:",
          e?.message || e,
        );
      }
    });

    socket.on("room:notes:list", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        const notes = await RoomNotesRepository.listByRoom(roomId, {
          limit: 200,
        });
        // enrich notes with user profile where possible
        const notesWithProfiles = await Promise.all(
          (notes || []).map(async (n) => {
            try {
              if (n.user_id) {
                const p = await UserProfileRepository.findByUserId(n.user_id);
                return Object.assign({}, n, {
                  user_name: p?.full_name || null,
                  avatar_url: p?.avatar_url || null,
                });
              }
            } catch (e) {}
            return Object.assign({}, n, {
              user_name: null,
              avatar_url: null,
            });
          }),
        );

        socket.emit("room:notes:list:result", notesWithProfiles);
      } catch (e) {
        console.warn(
          "[meetingHandlers] room:notes:list failed:",
          e?.message || e,
        );
      }
    });

    // Layout change
    if (!io._roomLayouts) io._roomLayouts = new Map();
    socket.on("layout:change", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        const layout = data.layout || "grid";
        io._roomLayouts.set(roomId, layout);
        io.to(roomId).emit("layout:changed", { layout });
        // persist preferred layout on room if available
        try {
          await RoomsRepository.update(roomId, { layout_mode: layout });
        } catch (e) {
          // ignore persistence errors
        }
      } catch (e) {
        console.warn(
          "[meetingHandlers] layout:change failed:",
          e?.message || e,
        );
      }
    });

    // Receive sign language landmarks from clients and classify them into text
    socket.on("sign:landmarks", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        const landmarks = Array.isArray(data.landmarks) ? data.landmarks : [];
        if (!landmarks.length) return;

        const aiSvc = new AIService();
        const result = await aiSvc.classifySign(landmarks, {
          roomId,
          userId: socket.userId || null,
        });

        const signToArabic = {
          open_hand: "مرحبا",
          closed_fist: "حسنا",
        };

        const detected = result && result.word ? result.word : null;
        const text = detected
          ? signToArabic[detected] || detected.replace(/_/g, " ")
          : null;
        if (!text) return;

        const transcript = await transcriptionService.processTranscript({
          text,
          speaker: socket.userName || "مستخدم",
          userId: socket.userId || socket.id,
          isFinal: true,
          language: "ar",
        });

        if (!transcript) return;

        const publicTranscript = Object.assign({}, transcript);
        delete publicTranscript.translated_text;
        delete publicTranscript.output_language;

        io.to(roomId).emit("transcript:created", publicTranscript);
      } catch (e) {
        // swallow errors to avoid breaking the socket
      }
    });

    // Receive final transcripts from clients (client-side captures audio and emits final transcript)
    socket.on("transcript:final", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        const text = (data.text || "").toString();
        if (!text || !text.trim()) return;
        let speaker = data.speaker || socket.userName || "مستخدم";
        // If client emitted a placeholder like 'You', prefer server canonical name when available
        try {
          if (
            (typeof speaker === "string" &&
              speaker.trim().toLowerCase() === "you") ||
            speaker === "مستخدم"
          ) {
            speaker = socket.userName || speaker;
          }
        } catch (e) {}
        const userId = socket.userId || null;
        const language = data.language || "ar";

        // Ensure transcription service knows the room so saved rows include room_id
        try {
          await transcriptionService.initialize(roomId).catch(() => null);
        } catch (e) {}

        // Process via TranscriptionService (analysis + persistence + optional translation)
        const transcript = await transcriptionService.processTranscript({
          text,
          speaker,
          userId: userId || socket.id,
          isFinal: true,
          language,
        });

        if (!transcript) return;

        // Emit public transcript to the room (without translated_text by default)
        const publicTranscript = Object.assign({}, transcript);
        delete publicTranscript.translated_text;
        delete publicTranscript.output_language;
        io.to(roomId).emit("transcript:created", publicTranscript);

        // Ack back to sender that transcript was processed
        try {
          socket.emit("transcript:processed", {
            transcriptId: transcript.transcript_id,
            status: "ok",
          });
        } catch (e) {}

        // For each connected socket in the room, perform per-socket translation/tts if enabled
        try {
          const roomSockets = io.sockets.adapter.rooms.get(roomId) || new Set();
          const translationSvc = new TranslationService();
          await translationSvc.initialize(roomId).catch(() => null);

          // perform per-socket translation/tts in parallel to reduce latency
          const tasks = [];
          let translationsEmitted = 0;
          for (const sid of roomSockets) {
            const s = io.sockets.sockets.get(sid);
            if (!s) continue;
            tasks.push(
              (async () => {
                // Translation per-socket
                try {
                  if (s.translationEnabled && s.translationOutputLang) {
                    const res = await translationSvc.translate(
                      text,
                      transcript.language || language || "auto",
                      s.translationOutputLang,
                    );
                    if (res) {
                      // normalize translated text to string to avoid sending objects
                      let translatedText = null;
                      if (typeof res === "string") translatedText = res;
                      else if (
                        res.translatedText &&
                        typeof res.translatedText === "string"
                      )
                        translatedText = res.translatedText;
                      else if (
                        res.translated_text &&
                        typeof res.translated_text === "string"
                      )
                        translatedText = res.translated_text;
                      else if (res.translatedText)
                        translatedText = JSON.stringify(res.translatedText);

                      if (translatedText) {
                        try {
                          s.emit("transcript:translated", {
                            transcriptId: transcript.transcript_id,
                            targetLang: s.translationOutputLang,
                            translatedText,
                            provider: res.provider || null,
                          });
                          translationsEmitted++;
                        } catch (e) {}
                      }
                    }
                  }
                } catch (e) {
                  // continue on per-socket translation errors
                }

                // TTS per-socket
                try {
                  if (s.ttsEnabled) {
                    const ttsUrl = await TTSService.synthesizeToUrl(
                      text,
                      transcript.language || language,
                    );
                    if (ttsUrl) {
                      try {
                        s.emit("transcript:tts", {
                          transcriptId: transcript.transcript_id,
                          url: ttsUrl,
                        });
                      } catch (e) {}
                    }
                  }
                } catch (e) {}
              })(),
            );
          }

          // wait for all per-socket tasks to complete but don't let failures bubble up
          try {
            await Promise.allSettled(tasks);
          } catch (e) {}

          // If no per-socket translations were emitted, attempt a room-level translation
          try {
            if (!translationsEmitted) {
              // Log socket translation preferences for debugging
              try {
                const socketPrefs = Array.from(roomSockets).map((sId) => {
                  const s = io.sockets.sockets.get(sId);
                  return {
                    id: s?.id,
                    userName: s?.userName,
                    translationEnabled: !!s?.translationEnabled,
                    translationOutputLang: s?.translationOutputLang || null,
                  };
                });
                console.debug(
                  `[meeting] No per-socket translations emitted for transcript ${transcript.transcript_id}. Socket prefs:`,
                  socketPrefs,
                );
              } catch (err) {
                console.debug(
                  `[meeting] Failed to enumerate socket prefs for room ${roomId}: ${err?.message || err}`,
                );
              }

              const defaultTarget =
                translationSvc && translationSvc.settings
                  ? translationSvc.settings.default_target_lang
                  : null;
              console.debug(
                `[meeting] Translation service default_target_lang=${defaultTarget} for room=${roomId}`,
              );
              const toLang =
                defaultTarget && defaultTarget !== "auto"
                  ? defaultTarget
                  : null;
              if (!toLang) {
                console.debug(
                  `[meeting] No room default target language configured or it's 'auto'; skipping fallback translation for transcript ${transcript.transcript_id}`,
                );
              } else if (
                String(toLang).toLowerCase() ===
                String(transcript.language || language || "").toLowerCase()
              ) {
                console.debug(
                  `[meeting] Room default target (${toLang}) equals transcript language (${transcript.language}); skipping no-op fallback translation for transcript ${transcript.transcript_id}`,
                );
              } else {
                const fres = await translationSvc.translate(
                  text,
                  transcript.language || language || "auto",
                  toLang,
                );
                const translatedText =
                  fres &&
                  (fres.translatedText ||
                    fres.translated_text ||
                    (typeof fres === "string" ? fres : null));
                if (translatedText) {
                  // persist into legacy meeting_translations table for analytics
                  try {
                    const saveUserId = (function () {
                      try {
                        const uuidRegex =
                          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
                        return uuidRegex.test(String(transcript.user_id))
                          ? transcript.user_id
                          : null;
                      } catch (e) {
                        return null;
                      }
                    })();
                    await MeetingTranslationsRepository.create({
                      room_id: roomId,
                      transcript_id: transcript.transcript_id,
                      user_id: saveUserId,
                      original_text: text,
                      translated_text: translatedText,
                      source_language: transcript.language || language,
                      target_language: toLang,
                      translation_provider: fres && (fres.provider || null),
                    });
                    console.debug(
                      `[meeting] Persisted fallback translation for transcript ${transcript.transcript_id} -> ${toLang}`,
                    );
                  } catch (e) {
                    console.warn(
                      "meetingHandlers: failed to persist fallback translation:",
                      e && e.message,
                    );
                  }
                } else {
                  console.debug(
                    `[meeting] Fallback translation for transcript ${transcript.transcript_id} returned no useful translation; provider=${fres?.provider}`,
                  );
                }
              }
            }
          } catch (e) {
            // ignore fallback translation errors
          }
        } catch (e) {
          // ignore per-socket translation errors
        }
      } catch (e) {
        console.warn("transcript:final handler failed:", e?.message || e);
      }
    });

    // On-demand translation request from client: translate a stored transcript and return only to requester
    socket.on("request:translate", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId || null;
        const transcriptId = data.transcriptId || data.id || null;
        const targetLang = data.targetLang || data.lang || null;
        if (!roomId || !transcriptId || !targetLang) return;

        // ensure services initialized
        const transcriptionSvc = transcriptionService;
        await transcriptionSvc.initialize(roomId).catch(() => null);
        const translationSvc = new TranslationService();
        await translationSvc.initialize(roomId).catch(() => null);

        // fetch transcript from DB if necessary
        let transcriptRow = null;
        try {
          transcriptRow = await (async () => {
            try {
              const repo = (
                await import("../infra/drizzle/repositories/MeetingTranscriptsRepository.js")
              ).default;
              const r = await repo.findById(transcriptId);
              return r || null;
            } catch (e) {
              return null;
            }
          })();
        } catch (e) {
          transcriptRow = null;
        }

        const text = (transcriptRow && transcriptRow.text) || data.text || null;
        const sourceLang =
          (transcriptRow && transcriptRow.language) ||
          data.sourceLang ||
          data.language ||
          "auto";
        if (!text) return;

        const tres = await translationSvc.translate(
          text,
          sourceLang,
          targetLang,
        );
        const translated =
          tres &&
          (tres.translatedText ||
            tres.translated_text ||
            (typeof tres === "string" ? tres : null));
        const provider = tres && tres.provider ? tres.provider : null;

        // emit translation only to requester
        try {
          socket.emit("transcript:translated", {
            transcriptId,
            targetLang,
            translatedText: translated,
            translated_text: translated,
            original_text: text,
            source_language: sourceLang,
            target_language: targetLang,
            provider,
          });
        } catch (e) {}
      } catch (e) {
        console.warn("request:translate handler failed:", e && e.message);
      }
    });

    // Meeting details request
    socket.on("request-meeting-details", async () => {
      try {
        const roomId = socket.roomId;
        if (!roomId) return;
        const room = await RoomsRepository.findById(roomId);
        const details = {
          roomId,
          title: room?.title || null,
          requirePasscode: !!room?.require_passcode,
          link: `${socket.handshake?.headers?.origin || ""}/meeting/${roomId}`,
        };
        socket.emit("meeting:details", details);
      } catch (e) {
        console.warn(
          "[meetingHandlers] request-meeting-details failed:",
          e?.message || e,
        );
      }
    });

    // Reactions
    socket.on("reaction", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        const reaction = data.reaction || null;
        // update participant last reaction for UI
        if (socket.userId) {
          await RoomParticipantsRepository.updateByRoomAndUser(
            roomId,
            socket.userId,
            {
              reaction_sent: reaction,
              updated_at: new Date(),
            },
          );
        }
        io.to(roomId).emit("reaction", {
          peerId: socket.peerId || null,
          socketId: socket.id,
          userId: socket.userId || null,
          reaction,
        });
      } catch (e) {
        console.warn("[meetingHandlers] reaction failed:", e?.message || e);
      }
    });

    // Room chat: persist and broadcast messages in real-time
    socket.on("room:chat:message", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        const text = (data.message_text || "").toString();
        if (!roomId || !text.trim()) return;

        // Ensure room exists and has a chat_id (create chat if needed)
        const room = await RoomsRepository.findById(roomId);
        if (!room) return;
        let chatId = room.chat_id;
        if (!chatId) {
          // create a chat for this room
          const created = await ChatsRepository.create({
            chat_type: "room",
            name: room.title || `Room ${roomId}`,
            created_by: socket.userId || null,
            chat_identifier: roomId,
            created_at: new Date(),
          });
          if (Array.isArray(created) && created.length)
            chatId = created[0]?.chat_id || null;
          else if (created && created.chat_id) chatId = created.chat_id;
          if (chatId) await RoomsRepository.update(roomId, { chat_id: chatId });
        }

        if (!chatId) return;

        const msg = await MessagesRepository.create({
          chat_id: chatId,
          sender_id: socket.userId || null,
          message_text: text,
          created_at: new Date(),
        });

        // enrich with user profile for display
        try {
          let profile = null;
          if (msg && msg.sender_id) {
            profile = await UserProfileRepository.findByUserId(msg.sender_id);
          }
          const inserted = Object.assign({}, msg, {
            user_name: profile?.full_name || socket.userName || null,
            avatar_url: profile?.avatar_url || null,
          });
          // broadcast to everyone in the room
          io.to(roomId).emit("room:chat:message", inserted);
        } catch (e) {
          // fallback: emit raw message
          io.to(roomId).emit("room:chat:message", msg);
        }
      } catch (e) {
        // ignore errors here to avoid breaking socket
      }
    });

    socket.on("room:chat:history", async (data = {}) => {
      try {
        const roomId = data.roomId || socket.roomId;
        if (!roomId) return;
        const room = await RoomsRepository.findById(roomId);
        if (!room || !room.chat_id) {
          socket.emit("room:chat:history", []);
          return;
        }
        const msgs = await MessagesRepository.findMany({
          where: { chat_id: room.chat_id, is_deleted: false },
          limit: 200,
          orderBy: { created_at: "desc" },
        });
        const messages = Array.isArray(msgs) ? msgs.reverse() : [];
        // enrich messages with user profile info
        try {
          const messagesWithProfiles = await Promise.all(
            (messages || []).map(async (m) => {
              try {
                if (m.sender_id) {
                  const p = await UserProfileRepository.findByUserId(
                    m.sender_id,
                  );
                  return Object.assign({}, m, {
                    user_name: p?.full_name || null,
                    avatar_url: p?.avatar_url || null,
                  });
                }
              } catch (e) {}
              return Object.assign({}, m, {
                user_name: null,
                avatar_url: null,
              });
            }),
          );
          socket.emit("room:chat:history", messagesWithProfiles);
        } catch (e) {
          socket.emit("room:chat:history", messages);
        }
      } catch (e) {
        socket.emit("room:chat:history", []);
      }
    });
  });
};

export default meetingHandlers;
