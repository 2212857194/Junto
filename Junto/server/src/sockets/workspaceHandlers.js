// server/src/sockets/workspaceHandlers.js
import * as workspaceService from "../services/workspace/workspaceService.js";
import * as messageDedup from "../services/messageDedupService.js";
import RoomParticipantsRepository from "../infra/drizzle/repositories/RoomParticipantsRepository.js";
import RoomConnectionsRepository from "../infra/drizzle/repositories/RoomConnectionsRepository.js";
import RoomStateService from "../services/meeting/roomStateService.js";
// import { getGlobalPeerRegistry } from "./peerRegistry.js";

export default function workspaceHandlers(io, socket) {
  // Quick session cookie resolution: attempt to resolve a server session_id cookie
  // and attach the authenticated user to the socket synchronously if possible.
  (async () => {
    try {
      const cookieStr = socket.handshake?.headers?.cookie || null;
      if (!cookieStr) return;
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
      console.log(
        `workspaceHandlers: handshake cookies for socket ${socket.id}:`,
        cookies,
      );
      if (!sessionId) return;
      try {
        const SessionsRepository = (
          await import("../infra/drizzle/repositories/SessionsRepository.js")
        ).default;
        const session = await SessionsRepository.findById(sessionId);
        if (session && session.user_id) {
          const AuthUsersRepository = (
            await import("../infra/drizzle/repositories/AuthUsersRepository.js")
          ).default;
          const user = await AuthUsersRepository.findById(session.user_id);
          if (user) {
            socket.user = user;
            socket.userId = user.id || null;
            socket.userEmail = user.email || null;
            socket.userName = user.name || user.email || null;
            socket.isAuthenticated = true;
            console.log(
              `workspaceHandlers: resolved socket session user ${socket.userId} (${socket.userEmail}) for socket ${socket.id}`,
            );
            try {
              if (socket.userId) {
                socket.join(`user:${socket.userId}`);
                console.log(
                  `workspaceHandlers: socket ${socket.id} joined room user:${socket.userId}`,
                );
              }
            } catch (e) {}
          }
        }
      } catch (e) {
        console.warn(
          "workspaceHandlers: session lookup failed:",
          e?.message || e,
        );
      }
    } catch (e) {
      // swallow - must not break socket init
    }
  })();
  // Attempt to resolve authenticated user from socket auth token (if provided)
  (async () => {
    try {
      const token = (() => {
        let t =
          socket.handshake?.auth?.token ||
          (socket.handshake?.headers?.authorization || "").replace(
            "Bearer ",
            "",
          ) ||
          null;
        // If not present, try parsing cookies (some clients put auth in cookie header)
        try {
          if (!t && socket.handshake?.headers?.cookie) {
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
            t =
              cookies.auth_token ||
              cookies["sb-refresh-token"] ||
              cookies["sb-access-token"] ||
              cookies["sb_access_token"] ||
              null;
            if (t)
              console.log(
                "workspaceHandlers: resolved token from cookie for socket",
                socket.id,
              );
          }
        } catch (e) {}
        return t;
      })();
      // sanitize token strings originating from cookies or headers
      try {
        if (typeof token === "string") {
          token = token.trim();
          if (token === "null" || token === "undefined" || token === "")
            token = null;
        }
      } catch (e) {}
      if (token) {
        // quick validation to avoid breaking the socket init on malformed tokens
        const isLikelyJwt =
          typeof token === "string" &&
          token.split(".").length >= 2 &&
          !token.trim().startsWith("{") &&
          !token.trim().startsWith("<");
        if (!isLikelyJwt) {
          console.warn(
            "workspaceHandlers: malformed token in socket handshake - skipping auth lookup",
          );
        } else {
          try {
            const { resolveUserFromToken, safeParseJwt } =
              await import("../services/authService.js");
            const parsed = safeParseJwt(token);
            if (parsed)
              console.log("workspaceHandlers: token payload:", parsed);
            const resolved = await resolveUserFromToken(token);
            if (resolved && resolved.user) {
              const user = resolved.user;
              socket.user = user;
              // Mirror core fields into socket for synchronous consumption by other handlers
              try {
                socket.userId = user.id || null;
                socket.userEmail = user.email || null;
                socket.userName =
                  user.name ||
                  (resolved.profile && resolved.profile.full_name) ||
                  user.email ||
                  null;
                socket.isAuthenticated = true;
                console.log(
                  `workspaceHandlers: resolved socket user ${socket.userId} (${socket.userEmail}) for socket ${socket.id}`,
                );
                // Join a personal user room so server can emit user-specific events
                try {
                  if (socket.userId) {
                    socket.join(`user:${socket.userId}`);
                    console.log(
                      `workspaceHandlers: socket ${socket.id} joined room user:${socket.userId}`,
                    );
                  }
                } catch (e) {
                  console.warn(
                    "workspaceHandlers: failed to join user room:",
                    e?.message || e,
                  );
                }
              } catch (e) {
                console.warn(
                  "workspaceHandlers: error mirroring socket user fields:",
                  e,
                );
              }

              // If this socket has already joined a room as a guest, attempt best-effort reconciliation
              (async () => {
                try {
                  const roomId = socket.roomId;
                  const guestSessionId = socket.guestSessionId;
                  if (roomId && guestSessionId && socket.userId) {
                    try {
                      const existingGuest =
                        await RoomParticipantsRepository.findByRoomAndGuestSession(
                          roomId,
                          guestSessionId,
                        );

                      if (
                        existingGuest &&
                        existingGuest.participant_id &&
                        !existingGuest.user_id
                      ) {
                        // Check for an existing authenticated participant for this user
                        const dupAuth =
                          await RoomParticipantsRepository.findByRoomAndUser(
                            roomId,
                            socket.userId,
                          );

                        if (dupAuth && dupAuth.participant_id) {
                          // Merge guest record into existing authenticated participant
                          try {
                            await RoomParticipantsRepository.updateByParticipantId(
                              dupAuth.participant_id,
                              {
                                last_media_state:
                                  existingGuest.last_media_state ||
                                  dupAuth.last_media_state,
                                updated_at: new Date(),
                              },
                            );

                            await RoomParticipantsRepository.updateByParticipantId(
                              existingGuest.participant_id,
                              {
                                is_active: false,
                                leave_time: new Date(),
                                updated_at: new Date(),
                              },
                            );

                            console.log(
                              `workspaceHandlers: merged guest ${existingGuest.participant_id} into authenticated ${dupAuth.participant_id}`,
                            );
                          } catch (e) {
                            console.warn("workspaceHandlers: merge failed:", e);
                          }
                        } else {
                          // Attach the authenticated user to the existing guest participant row
                          try {
                            // Determine authoritative display name for this authenticated user
                            let display =
                              socket.userName ||
                              existingGuest.display_name ||
                              null;
                            try {
                              const profile = await (
                                await import("../infra/drizzle/repositories/UserProfileRepository.js")
                              ).default.findByUserId(socket.userId);
                              if (
                                profile &&
                                (profile.full_name || profile.display_name)
                              )
                                display =
                                  profile.full_name || profile.display_name;
                              else {
                                try {
                                  const AuthUsersRepository = (
                                    await import("../infra/drizzle/repositories/AuthUsersRepository.js")
                                  ).default;
                                  const u = await AuthUsersRepository.findById(
                                    socket.userId,
                                  );
                                  if (u && (u.name || u.email))
                                    display = u.name || u.email;
                                } catch (e) {}
                              }
                            } catch (e) {}

                            // If the guest name looked like a placeholder, prefer canonical or null
                            const guestLike =
                              typeof socket.userName === "string" &&
                              (socket.userName.includes("Personal Room") ||
                                socket.userName.startsWith("Guest_"));
                            if (guestLike && !display) display = null;

                            await RoomParticipantsRepository.updateByParticipantId(
                              existingGuest.participant_id,
                              {
                                user_id: socket.userId,
                                guest_session_id: null,
                                user_type: "authenticated",
                                display_name: display,
                                updated_at: new Date(),
                              },
                            );

                            console.log(
                              `workspaceHandlers: attached user ${socket.userId} to participant ${existingGuest.participant_id}`,
                            );

                            // Also ensure the room_connections row for this socket is updated to link the user
                            try {
                              if (socket.roomId && socket.id) {
                                await RoomConnectionsRepository.updateBySocketId(
                                  socket.roomId,
                                  socket.id,
                                  {
                                    user_id: socket.userId,
                                    updated_at: new Date(),
                                  },
                                );
                              }
                            } catch (e) {
                              console.warn(
                                "workspaceHandlers: could not update room_connections:",
                                e,
                              );
                            }
                          } catch (e) {
                            console.warn(
                              "workspaceHandlers: attach failed:",
                              e,
                            );
                          }
                        }

                        // Broadcast an updated participants snapshot and a participant:joined event to the room
                        try {
                          const reg = getGlobalPeerRegistry();
                          if (reg && reg.broadcastParticipantsSnapshot) {
                            await reg.broadcastParticipantsSnapshot(
                              roomId,
                              "reconciliation",
                            );
                          } else {
                            const canonical =
                              await RoomStateService.getRoomMediaState(roomId);
                            if (canonical && canonical.participants) {
                              io.to(roomId).emit(
                                "participants-updated",
                                canonical.participants.map((p) => ({
                                  id: p.userId,
                                  audioEnabled:
                                    !!p.last_media_state?.audio &&
                                    !p.mic_locked_by_host,
                                  videoEnabled:
                                    !!p.last_media_state?.video &&
                                    !p.camera_locked_by_host,
                                  micLockedByHost: !!p.mic_locked_by_host,
                                  cameraLockedByHost: !!p.camera_locked_by_host,
                                })),
                              );
                            }

                            try {
                              const roomSockets =
                                io.sockets.adapter.rooms.get(roomId);
                              if (roomSockets) {
                                const participants = Array.from(
                                  roomSockets,
                                ).map((socketId) => {
                                  const s = io.sockets.sockets.get(socketId);
                                  return {
                                    socketId: s.id,
                                    peerId: s.peerId,
                                    userId: s.userId,
                                    userName: s.userName,
                                  };
                                });
                                io.to(roomId).emit(
                                  "room-participants-update",
                                  participants,
                                );
                              }
                            } catch (e) {}

                            io.to(roomId).emit("participant:joined", {
                              peerId: socket.peerId,
                              userName: socket.userName,
                              userId: socket.userId,
                              socketId: socket.id,
                              joinedAt: Date.now(),
                              source: "reconciliation",
                            });
                          }
                        } catch (e) {
                          console.warn(
                            "workspaceHandlers: broadcasting reconciliation events failed:",
                            e,
                          );
                        }
                      }
                    } catch (e) {
                      console.warn(
                        "workspaceHandlers: guest participant reconciliation failed:",
                        e,
                      );
                    }
                  }
                } catch (e) {
                  // swallow errors here - we must not break socket init
                }
              })();
            }
          } catch (e) {}
        }
      }
    } catch (e) {
      // don't block connection on auth errors
      console.warn(
        "workspaceHandlers: socket auth resolution failed:",
        e.message || e,
      );
    }
  })();

  // الانضمام لغرفة مساحة العمل
  socket.on(
    "workspace:join",
    async ({ workspaceId, userId: payloadUserId } = {}) => {
      try {
        // Prefer authenticated socket user, fall back to provided userId in payload (best-effort)
        const userId = socket.userId || payloadUserId || null;
        if (!userId) {
          socket.emit("workspace:error", {
            message: "Authentication required",
          });
          return;
        }

        // If socket wasn't fully authenticated yet, set minimal identity so other handlers can use it
        if (!socket.userId) {
          socket.userId = userId;
          socket.user = { id: userId };
          socket.isAuthenticated = false; // we only have a best-effort identity
        }

        console.log(`👥 User ${userId} joining workspace: ${workspaceId}`);

        const member = await (
          await import("../infra/drizzle/repositories/WorkspaceMembersRepository.js")
        ).default.findActiveMember(workspaceId, userId);

        if (!member) {
          console.error(
            `❌ Access denied for user ${userId} to workspace ${workspaceId}`,
          );
          socket.emit("workspace:error", { message: "Access denied" });
          return;
        }

        // الانضمام للغرفة
        socket.join(`workspace:${workspaceId}`);
        // Also join some alternate room names so messages emitted by other
        // chat handlers (which may target raw workspaceId or chat_id) are
        // received by this socket.
        try {
          // join raw workspaceId room
          socket.join(workspaceId);
          // if workspace has a chat_id, join that too (best-effort)
          try {
            const WorkspacesRepository = (
              await import("../infra/drizzle/repositories/WorkspacesRepository.js")
            ).default;
            const wsInfo = await WorkspacesRepository.findById(workspaceId);
            if (wsInfo && wsInfo.chat_id) {
              socket.join(wsInfo.chat_id);
            }
          } catch (e) {}
        } catch (e) {}

        // تحديث آخر نشاط
        await (
          await import("../infra/drizzle/repositories/WorkspaceMembersRepository.js")
        ).default.updateLastActive(workspaceId, userId, new Date());

        // إخطار الأعضاء الآخرين
        socket.to(`workspace:${workspaceId}`).emit("workspace:member:joined", {
          userId,
          userName: member.user_metadata?.name || "User",
          timestamp: new Date().toISOString(),
        });

        console.log(`✅ User ${userId} joined workspace: ${workspaceId}`);
        socket.emit("workspace:joined", { workspaceId });
      } catch (error) {
        console.error("❌ Error joining workspace:", error);
        socket.emit("workspace:error", {
          message: "Failed to join workspace",
          details: error.message,
        });
      }
    },
  );

  // استقبال رسالة عبر Socket.IO وحفظها في DB ثم بثها (real-time send)
  socket.on("workspace:chat:send", async (payload, callback) => {
    try {
      const user = socket.user || (payload && payload.userId) || null;
      if (!user) {
        const errMsg = "Not authenticated to send messages";
        if (typeof callback === "function")
          callback({ success: false, error: errMsg });
        return;
      }

      const {
        workspaceId,
        message_text,
        attachments = [],
        reply_to_message_id = null,
        mentioned_users = [],
        client_temp_id = null,
      } = payload;

      // quick dedup: if we've already processed this client_temp_id, return the stored message
      if (client_temp_id && messageDedup.hasRecent(client_temp_id)) {
        const existing = messageDedup.getRecent(client_temp_id);
        // If an entry exists and it looks like a saved message, return it
        if (existing && existing.message_id) {
          if (typeof callback === "function")
            callback({ success: true, message: existing });
          return;
        }
        // If an entry exists but it's a processing marker, let client know and stop
        if (existing && existing.processing) {
          console.warn(
            `⚠️ Duplicate message in-progress detected: ${client_temp_id}. Ignoring duplicate send.`,
          );
          if (typeof callback === "function")
            callback({
              success: false,
              error: "Duplicate client ID - in progress",
            });
          return;
        }
      }

      // createdPoll will be generated after workspace lookup (needs chat_id)
      let createdPoll = null;

      // access check
      const hasAccess = await workspaceService.checkWorkspaceAccess(
        workspaceId,
        user.id || user,
      );
      if (!hasAccess) {
        const errMsg = "Access denied to workspace";
        if (typeof callback === "function")
          callback({ success: false, error: errMsg });
        return;
      }

      if (!message_text?.trim() && attachments.length === 0) {
        const errMsg = "Message text or attachment is required";
        if (typeof callback === "function")
          callback({ success: false, error: errMsg });
        return;
      }

      // الحصول على chat_id الخاص بالـ workspace
      const WorkspacesRepository = (
        await import("../infra/drizzle/repositories/WorkspacesRepository.js")
      ).default;
      const workspace = await WorkspacesRepository.findById(workspaceId);

      if (!workspace) {
        const errMsg = "Workspace not found";
        if (typeof callback === "function")
          callback({ success: false, error: errMsg });
        return;
      }

      // Ensure a chat_id exists for this workspace; create one if missing
      if (!workspace.chat_id) {
        const identifier = `WORKSPACE_${workspaceId}`;
        try {
          const ChatsRepository = (
            await import("../infra/drizzle/repositories/ChatsRepository.js")
          ).default;
          let newChat = await ChatsRepository.create({
            chat_type: "workspace",
            name: workspace.name || `Workspace ${workspaceId}`,
            chat_identifier: identifier,
            created_by: workspace.created_by || null,
            created_at: new Date(),
            updated_at: new Date(),
          });

          // drizzle .returning() may return an array
          if (Array.isArray(newChat) && newChat.length > 0)
            newChat = newChat[0];

          if (newChat && newChat.chat_id) {
            await WorkspacesRepository.update(workspaceId, {
              chat_id: newChat.chat_id,
            });
            workspace.chat_id = newChat.chat_id;
            console.log(
              `workspaceHandlers: created chat_id ${newChat.chat_id} for workspace ${workspaceId}`,
            );
            // If this socket is still connected, join the new chat room so it
            // receives messages emitted to the chat_id room name.
            try {
              if (socket && socket.join) socket.join(newChat.chat_id);
            } catch (e) {}
          } else {
            console.warn(
              `workspaceHandlers: failed to create chat for workspace ${workspaceId}`,
            );
          }
        } catch (e) {
          // handle duplicate key (race) where another process created the chat
          const isUniqueViolation =
            (e && e.cause && e.cause.code === "23505") || e?.code === "23505";
          if (isUniqueViolation) {
            try {
              const ChatsRepository = (
                await import("../infra/drizzle/repositories/ChatsRepository.js")
              ).default;
              const chat = await ChatsRepository.findByIdentifier(identifier);
              if (chat && chat.chat_id) {
                await WorkspacesRepository.update(workspaceId, {
                  chat_id: chat.chat_id,
                });
                workspace.chat_id = chat.chat_id;
                console.log(
                  `workspaceHandlers: resolved existing chat_id ${chat.chat_id} for workspace ${workspaceId} after duplicate-key`,
                );
              } else {
                console.warn(
                  `workspaceHandlers: unique constraint hit but could not find existing chat for identifier ${identifier}`,
                );
              }
            } catch (ee) {
              console.error(
                "workspaceHandlers: error resolving existing chat after duplicate key:",
                ee,
              );
            }
          } else {
            console.error(
              "workspaceHandlers: error creating chat_id for workspace:",
              e,
            );
          }
        }
      }

      // If payload contains a poll, create poll record and options now that we have chat_id
      if (payload && payload.poll) {
        try {
          const {
            question,
            options = [],
            is_quiz_mode = false,
            allow_multiple_choice = false,
            is_anonymous = false,
            explanation = null,
          } = payload.poll;

          const PollsRepository = (
            await import("../infra/drizzle/repositories/PollsRepository.js")
          ).default;
          const PollOptionsModule =
            await import("../infra/drizzle/repositories/PollOptionsRepository.js");
          const PollOptionsRepository =
            new PollOptionsModule.PollOptionsRepository();

          const poll = await PollsRepository.create({
            chat_id: workspace.chat_id,
            question,
            created_by: user.id || user,
            is_quiz_mode,
            allow_multiple_choice,
            explanation,
            is_anonymous,
            created_at: new Date(),
          });

          // insert options; support either string or { text, is_correct }
          for (const opt of options) {
            const optionText =
              opt && (opt.text || opt.option_text)
                ? opt.text || opt.option_text
                : opt;
            const isCorrect = !!(
              opt &&
              (opt.is_correct || opt.isCorrect || opt.isCorrect === true)
            );
            await PollOptionsRepository.create({
              poll_id: poll.poll_id,
              option_text: optionText,
              is_correct: isCorrect,
            });
          }

          createdPoll = poll;
        } catch (e) {
          console.error("Failed to create poll:", e?.message || e);
        }
      }

      const messageData = {
        chat_id: workspace.chat_id,
        sender_id: user.id || user,
        message_text: message_text?.trim() || "",
        message_type: attachments.length > 0 ? "file" : "text",
        reply_to_message_id: reply_to_message_id || null,
        has_attachments: attachments.length > 0 || !!createdPoll,
        attachments: attachments || [],
        mentioned_users: mentioned_users,
      };

      if (createdPoll) {
        messageData.attachments = messageData.attachments.concat([
          { type: "poll", poll_id: createdPoll.poll_id },
        ]);
      }

      // mark as processing so concurrent attempts can be detected
      if (payload && payload.client_temp_id) {
        try {
          messageDedup.setRecent(payload.client_temp_id, { processing: true });
        } catch (e) {
          console.warn("Failed to mark dedup processing:", e?.message || e);
        }
      }

      // Persist the message via repository and then enrich with profile / reply info
      const MessagesRepository = (
        await import("../infra/drizzle/repositories/MessagesRepository.js")
      ).default;
      const UserProfileRepository = (
        await import("../infra/drizzle/repositories/UserProfileRepository.js")
      ).default;

      let message = null;
      try {
        const inserted = await MessagesRepository.create(messageData);
        if (!inserted) throw new Error("DB insert failed");

        message = inserted;

        // attach sender profile
        try {
          const profile = await UserProfileRepository.findByUserId(
            message.sender_id,
          );
          message.user_profile = profile || null;
        } catch (e) {
          message.user_profile = null;
        }

        // attach reply_to if present
        if (message.reply_to_message_id) {
          try {
            const reply = await MessagesRepository.findById(
              message.reply_to_message_id,
            );
            if (reply) {
              const replyProfile = await UserProfileRepository.findByUserId(
                reply.sender_id,
              );
              message.reply_to = reply;
              message.reply_to.user_profile = replyProfile || null;
            }
          } catch (e) {
            // ignore
          }
        }
      } catch (error) {
        console.error("workspace:chat:send DB error:", error);
        if (typeof callback === "function")
          callback({
            success: false,
            error: error.message || "DB insert failed",
          });
        return;
      }

      // If message has poll attachment, enrich message with poll details
      try {
        const pollAttach = (message.attachments || []).find(
          (a) => a.type === "poll",
        );
        if (pollAttach && pollAttach.poll_id) {
          const PollsRepository = (
            await import("../infra/drizzle/repositories/PollsRepository.js")
          ).default;
          const PollOptionsModule =
            await import("../infra/drizzle/repositories/PollOptionsRepository.js");
          const PollOptionsRepository =
            new PollOptionsModule.PollOptionsRepository();

          const poll = await PollsRepository.findById(pollAttach.poll_id);
          const options = await PollOptionsRepository.findMany({
            poll_id: pollAttach.poll_id,
          });
          message.poll = { ...(poll || {}), options: options || [] };
        }
      } catch (e) {
        console.warn(
          "Failed to attach poll details to message:",
          e?.message || e,
        );
      }

      // Attach client_temp_id if provided so clients can deduplicate and store in dedup map
      if (payload && payload.client_temp_id) {
        try {
          message.client_temp_id = payload.client_temp_id;
        } catch (e) {
          // ignore if message is immutable
        }
        try {
          // store the final saved message (replaces processing marker)
          messageDedup.setRecent(payload.client_temp_id, message);
        } catch (e) {
          console.warn("Failed to set dedup entry:", e?.message || e);
        }
      }

      // 1) Acknowledge the sender first so they can update UI immediately
      if (typeof callback === "function") callback({ success: true, message });

      // 2) Broadcast to all OTHER members in the workspace (exclude sender to avoid duplication)
      try {
        socket.broadcast
          .to(`workspace:${workspaceId}`)
          .emit("workspace:chat:new_message", message);
      } catch (e) {
        console.warn("Failed to broadcast to others:", e?.message || e);
      }
      // Also emit to alternate rooms (raw workspaceId and chat_id) so
      // any listeners that joined those room names also receive the message.
      try {
        if (workspace && workspace.chat_id) {
          socket.broadcast
            .to(workspace.chat_id)
            .emit("workspace:chat:new_message", message);
        }
      } catch (e) {
        console.warn("Failed to broadcast to chat_id room:", e?.message || e);
      }
      try {
        socket.broadcast
          .to(String(workspaceId))
          .emit("workspace:chat:new_message", message);
      } catch (e) {
        console.warn(
          "Failed to broadcast to raw workspaceId room:",
          e?.message || e,
        );
      }

      // Update participation and log (fire-and-forget) using repositories
      try {
        const WorkspaceActivityLogRepository = (
          await import("../infra/drizzle/repositories/WorkspaceActivityLogRepository.js")
        ).default;

        await WorkspaceActivityLogRepository.insert({
          workspace_id: workspaceId,
          user_id: user.id || user,
          activity_type: "chat_message",
          activity_description: "Sent a chat message",
          entity_type: "chat_message",
          entity_id: message.message_id,
          created_at: new Date(),
        });
      } catch (e) {
        console.warn(
          "workspace:chat:send: auxiliary updates failed:",
          e.message || e,
        );
      }

      if (typeof callback === "function") callback({ success: true, message });
    } catch (err) {
      console.error("Error in workspace:chat:send handler:", err);
      if (typeof callback === "function")
        callback({
          success: false,
          error: err.message || "Internal server error",
        });
    }
  });

  // مغادرة غرفة مساحة العمل
  socket.on("workspace:leave", ({ workspaceId, userId }) => {
    socket.leave(`workspace:${workspaceId}`);
    socket.to(`workspace:${workspaceId}`).emit("workspace:member:left", {
      userId,
      timestamp: new Date().toISOString(),
    });
  });

  // رسالة دردشة جديدة
  socket.on("workspace:chat:message", async (data) => {
    try {
      const { workspaceId, messageId } = data;

      // جلب تفاصيل الرسالة الكاملة من DB via repository and enrich
      try {
        const MessagesRepository = (
          await import("../infra/drizzle/repositories/MessagesRepository.js")
        ).default;
        const UserProfileRepository = (
          await import("../infra/drizzle/repositories/UserProfileRepository.js")
        ).default;

        const message = await MessagesRepository.findById(messageId);
        if (!message) throw new Error("Message not found");

        // attach sender profile
        try {
          const profile = await UserProfileRepository.findByUserId(
            message.sender_id,
          );
          message.user_profile = profile || null;
        } catch (e) {
          message.user_profile = null;
        }

        // attach reply_to if present
        if (message.reply_to_message_id) {
          try {
            const reply = await MessagesRepository.findById(
              message.reply_to_message_id,
            );
            if (reply) {
              const replyProfile = await UserProfileRepository.findByUserId(
                reply.sender_id,
              );
              message.reply_to = reply;
              message.reply_to.user_profile = replyProfile || null;
            }
          } catch (e) {
            // ignore
          }
        }

        // بث الرسالة لجميع الأعضاء
        io.to(`workspace:${workspaceId}`).emit(
          "workspace:chat:new_message",
          message,
        );
        // Also send to alternate room names for compatibility
        try {
          const WorkspacesRepository = (
            await import("../infra/drizzle/repositories/WorkspacesRepository.js")
          ).default;
          const wsInfo = await WorkspacesRepository.findById(workspaceId);
          if (wsInfo && wsInfo.chat_id) {
            io.to(wsInfo.chat_id).emit("workspace:chat:new_message", message);
          }
        } catch (e) {}
        try {
          io.to(String(workspaceId)).emit(
            "workspace:chat:new_message",
            message,
          );
        } catch (e) {}
      } catch (error) {
        console.error("Error broadcasting message:", error);
      }
    } catch (error) {
      console.error("Error broadcasting message:", error);
    }
  });

  // المستخدم يكتب...
  socket.on(
    "workspace:chat:typing",
    ({ workspaceId, userId, userName, isTyping }) => {
      socket.to(`workspace:${workspaceId}`).emit("workspace:chat:typing", {
        userId,
        userName,
        isTyping,
      });
    },
  );

  // تعديل رسالة
  socket.on("workspace:chat:message_edited", ({ workspaceId, message }) => {
    io.to(`workspace:${workspaceId}`).emit(
      "workspace:chat:message_edited",
      message,
    );
  });

  // حذف رسالة
  socket.on("workspace:chat:message_deleted", ({ workspaceId, messageId }) => {
    io.to(`workspace:${workspaceId}`).emit("workspace:chat:message_deleted", {
      messageId,
    });
  });

  // تثبيت رسالة
  socket.on("workspace:chat:message_pinned", ({ workspaceId, message }) => {
    io.to(`workspace:${workspaceId}`).emit(
      "workspace:chat:message_pinned",
      message,
    );
  });

  // إلغاء تثبيت رسالة
  socket.on("workspace:chat:message_unpinned", ({ workspaceId, messageId }) => {
    io.to(`workspace:${workspaceId}`).emit("workspace:chat:message_unpinned", {
      messageId,
    });
  });

  // إضافة رد فعل
  socket.on(
    "workspace:chat:reaction_added",
    ({ workspaceId, messageId, reaction }) => {
      io.to(`workspace:${workspaceId}`).emit("workspace:chat:reaction_added", {
        messageId,
        reaction,
      });
    },
  );

  // إزالة رد فعل
  socket.on(
    "workspace:chat:reaction_removed",
    ({ workspaceId, messageId, reaction }) => {
      io.to(`workspace:${workspaceId}`).emit(
        "workspace:chat:reaction_removed",
        {
          messageId,
          reaction,
        },
      );
    },
  );

  // رفع ملف جديد
  socket.on("workspace:file:uploaded", ({ workspaceId, file }) => {
    io.to(`workspace:${workspaceId}`).emit("workspace:file:new", file);
  });

  // حذف ملف
  socket.on("workspace:file:deleted", ({ workspaceId, fileId }) => {
    io.to(`workspace:${workspaceId}`).emit("workspace:file:deleted", {
      fileId,
    });
  });

  // تحديث نشاط المساحة
  socket.on("workspace:activity:update", ({ workspaceId, activity }) => {
    io.to(`workspace:${workspaceId}`).emit("workspace:activity:new", activity);
  });

  // معالج جديد لحالة الاتصال
  socket.on("workspace:chat:connection_status", () => {
    socket.emit("workspace:chat:connection_status", {
      connected: true,
      timestamp: new Date().toISOString(),
    });
  });
}
