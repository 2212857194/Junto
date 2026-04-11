import express from "express";
import jwt from "jsonwebtoken";
import localTranscriber from "../../services/transcription/localTranscriber.js";
import { TranscriptionService } from "../../services/ai/TranscriptionService.js";
import MeetingTranscriptsRepository from "../../infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import AiTranslationsRepository from "../../infra/drizzle/repositories/AiTranslationsRepository.js";
import MeetingTranslationsRepository from "../../infra/drizzle/repositories/MeetingTranslationsRepository.js";
import SessionsRepository from "../../infra/drizzle/repositories/SessionsRepository.js";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import { getIo } from "../../sockets/index.js";

const router = express.Router();

// New endpoint: accept final text from client (client performs local speech recognition)
router.post("/transcribe-text", express.json(), async (req, res) => {
  try {
    console.log(
      "[/api/transcribe-text] Request received:",
      JSON.stringify(req.body),
    );
    const {
      text,
      lang = "ar",
      outputLang = null,
      roomId = null,
      speaker = null,
      userId = null,
      isFinal = true,
    } = req.body || {};

    // Resolve userId from authenticated session if client did not provide one
    let resolvedUserId = userId || null;
    try {
      if (!resolvedUserId) {
        const token =
          req.cookies["sb-access-token"] ||
          req.cookies["auth_token"] ||
          (req.headers["authorization"] || "").replace(/^Bearer\s+/, "") ||
          null;
        if (token) {
          try {
            const decoded = jwt.verify(
              token,
              process.env.JWT_SECRET || "secret",
            );
            const id = decoded.userId || decoded.id || null;
            if (id) {
              const user = await AuthUsersRepository.findById(id).catch(
                () => null,
              );
              if (user && user.id) resolvedUserId = user.id;
            }
          } catch (e) {
            // token invalid - ignore and try session cookie
          }
        }
      }

      if (!resolvedUserId) {
        const sessionId = req.cookies?.session_id;
        if (sessionId) {
          const sess = await SessionsRepository.findById(sessionId).catch(
            () => null,
          );
          if (sess && sess.user_id) resolvedUserId = sess.user_id;
        }
      }
    } catch (e) {
      // ignore resolution errors and continue with whatever we have
    }

    if (!text || !roomId) {
      return res
        .status(400)
        .json({ success: false, error: "missing_text_or_roomId" });
    }

    try {
      // Normalize outputLang values (client may send "null" or typo)
      // If this is an interim (isFinal=false) we skip server-side processing to avoid
      // persisting or broadcasting incomplete transcripts and reduce server load.
      if (!isFinal) {
        console.log(
          `[/api/transcribe-text] Skipping interim transcript (room=${roomId})`,
        );
        return res.status(204).end();
      }
      let normalizedOutputLang = null;
      if (outputLang && typeof outputLang === "string") {
        if (outputLang === "null") normalizedOutputLang = null;
        else if (outputLang === "nuull") normalizedOutputLang = "en";
        else normalizedOutputLang = outputLang;
      }

      const svc = new TranscriptionService();
      await svc.initialize(roomId);
      // IMPORTANT: do not ask the transcription service to translate based on the speaker's local
      // outputLanguage. Per architecture, the server decides which listeners need translations.
      const transcript = await svc.processTranscript({
        text,
        speaker: speaker || userId || "Unknown",
        userId: resolvedUserId || userId || null,
        isFinal,
        confidence: 0.8,
        language: lang,
        outputLanguage: null, // force no speaker-driven translation
      });

      // Ensure DB persistence: if transcript is final, ensure a DB row exists
      try {
        if (transcript && transcript.is_final) {
          const existing = await MeetingTranscriptsRepository.findById(
            transcript.transcript_id,
          ).catch(() => null);
          if (!existing) {
            // prepare DB row shape expected by repository (omit transcript_id to let DB generate)
            const toCreate = {
              room_id: transcript.room_id,
              user_id: transcript.user_id || null,
              speaker_name:
                transcript.speaker_name || transcript.speaker || null,
              text: transcript.text,
              language: transcript.language || lang,
              is_final: true,
              confidence: transcript.confidence || 0.8,
              created_at: transcript.created_at || new Date(),
            };
            try {
              const created =
                await MeetingTranscriptsRepository.create(toCreate);
              if (created && created.transcript_id) {
                // attach DB returned values if any
                transcript._db_row = created;
              }
            } catch (e) {
              console.warn("Failed to create transcript DB row (fallback):", e);
            }
          }
        }
      } catch (e) {
        // ignore persistence fallback errors
      }

      // Ensure translation row persisted if translation produced and not already saved
      try {
        if (
          transcript &&
          transcript.translated_text &&
          !transcript.translation_id
        ) {
          const tr = await MeetingTranslationsRepository.create({
            room_id: transcript.room_id,
            transcript_id: transcript.transcript_id,
            user_id: transcript.user_id || null,
            original_text: transcript.text,
            translated_text: transcript.translated_text,
            source_language: transcript.language || lang,
            target_language: transcript.output_language || normalizedOutputLang,
            translation_provider:
              transcript.translation_provider ||
              process.env.TRANSLATION_PROVIDER ||
              "unknown",
            created_at: new Date(),
          }).catch(() => null);
          if (tr && tr.translation_id)
            transcript.translation_id = tr.translation_id;
        }
      } catch (e) {
        console.warn(
          "Failed to persist translation row (fallback):",
          e && e.message ? e.message : e,
        );
      }

      // Broadcast or privately emit original transcript based on `private` flag
      try {
        const io = getIo();
        if (io && roomId) {
          const socketId =
            req.body.socketId || req.body.socket || userId || null;
          const isPrivate =
            req.body.private === true || req.body.private === "true";

          // Always broadcast final transcript to the room; clients decide how to display/speak
          try {
            const audioUrlOriginal = `/api/tts?text=${encodeURIComponent(transcript.text)}&lang=${encodeURIComponent(transcript.language || lang || "ar")}&roomId=${encodeURIComponent(roomId)}`;
            const payload = {
              transcript_id: transcript.transcript_id,
              room_id: transcript.room_id,
              user_id: transcript.user_id || null,
              origin_socket: socketId || null,
              text: transcript.text,
              language: transcript.language || lang || "ar",
              speaker_name:
                transcript.speaker_name || transcript.speaker || null,
              created_at: transcript.created_at,
              audio_url_original: audioUrlOriginal,
              is_private: isPrivate === true || isPrivate === "true",
            };

            io.to(roomId).emit("transcript:final", payload);

            // Now perform per-listener translations: group sockets by requested target language
            try {
              const roomSockets =
                io.sockets.adapter.rooms.get(roomId) || new Set();
              const socketByPeer = new Map();
              const socketByUser = new Map();
              for (const sid of roomSockets) {
                try {
                  const s = io.sockets.sockets.get(sid);
                  if (!s) continue;
                  if (s.peerId) socketByPeer.set(s.peerId, sid);
                  if (s.userId) socketByUser.set(s.userId, sid);
                } catch (e) {}
              }

              const langMap = new Map(); // targetLang -> [socketId]
              try {
                // debug: log socket list size and collect participants' translation prefs
                try {
                  console.log(
                    `[/api/transcribe-text] roomSockets count=${
                      (roomSockets && roomSockets.size) || 0
                    } for room ${roomId}`,
                  );
                } catch (ee) {}

                const participants =
                  await RoomParticipantsRepository.findByRoomId(roomId, {
                    limit: 1000,
                  });
                for (const p of participants || []) {
                  try {
                    const lm = p.last_media_state || {};
                    const want = !!lm.translationEnabled;
                    const target = lm.translationOutputLang || null;
                    if (!want || !target) continue;

                    let sid = null;
                    if (p.peer_id && socketByPeer.has(p.peer_id))
                      sid = socketByPeer.get(p.peer_id);
                    if (!sid && p.user_id && socketByUser.has(p.user_id))
                      sid = socketByUser.get(p.user_id);
                    if (!sid) continue;

                    const tKey = String(target || "");
                    if (!langMap.has(tKey)) langMap.set(tKey, []);
                    langMap.get(tKey).push(sid);
                  } catch (e) {}
                }
              } catch (e) {
                // ignore repository errors; fall back to previous per-socket behavior
                for (const sid of roomSockets) {
                  try {
                    const s = io.sockets.sockets.get(sid);
                    if (!s) continue;
                    const want =
                      s.translationEnabled === true ||
                      s.translationEnabled === "true";
                    const target = s.translationOutputLang || null;
                    if (want && target) {
                      const tKey = String(target || "");
                      if (!langMap.has(tKey)) langMap.set(tKey, []);
                      langMap.get(tKey).push(sid);
                    }
                  } catch (e) {}
                }
              }

              // For each unique target language, perform a single translation and emit to all sockets wanting it
              for (const [targetLang, socketIds] of langMap.entries()) {
                if (!targetLang || !socketIds || !socketIds.length) continue;
                try {
                  console.log(
                    `[/api/transcribe-text] Preparing translation for target=${targetLang} -> sockets=${JSON.stringify(
                      socketIds,
                    )}`,
                  );
                  // use the transcription service's translateText helper (which includes its own
                  // in-memory caching, dedupe/in-flight promise handling, and cooldowns for 429s).
                  let tresult = null;
                  try {
                    tresult = await svc.translateText(
                      transcript.text,
                      transcript.language || lang,
                      targetLang,
                    );
                  } catch (translateErr) {
                    try {
                      io.to(roomId).emit("transcript:final", {
                        transcript_id: transcript.transcript_id,
                        room_id: transcript.room_id,
                        user_id: transcript.user_id || null,
                        origin_socket: socketId || null,
                        text: transcript.text,
                        language: transcript.language || lang || "ar",
                        speaker_name:
                          transcript.speaker_name || transcript.speaker || null,
                        created_at: transcript.created_at,
                        audio_url_original: `/api/tts?text=${encodeURIComponent(transcript.text)}&lang=${encodeURIComponent(transcript.language || lang || "ar")}&roomId=${encodeURIComponent(roomId)}`,
                        translation: "(Translation busy...)",
                      });
                    } catch (emitErr) {}
                    continue;
                  }

                  const translatedText =
                    (tresult && (tresult.translatedText || tresult)) || null;
                  if (!translatedText) continue;

                  // persist translation row (legacy + ai) where possible
                  try {
                    await MeetingTranslationsRepository.create({
                      room_id: transcript.room_id,
                      transcript_id: transcript.transcript_id,
                      user_id: transcript.user_id || null,
                      original_text: transcript.text,
                      translated_text: translatedText,
                      source_language: transcript.language || lang,
                      target_language: targetLang,
                      translation_provider:
                        (tresult && tresult.provider) ||
                        process.env.TRANSLATION_PROVIDER ||
                        "google",
                      created_at: new Date(),
                    }).catch(() => null);
                  } catch (e) {}

                  const audioUrlTranslated = `/api/tts?text=${encodeURIComponent(translatedText)}&lang=${encodeURIComponent(targetLang || "en")}&roomId=${encodeURIComponent(roomId)}`;
                  // emit translated transcript only to sockets that requested it
                  for (const sid of socketIds) {
                    try {
                      console.log(
                        `[/api/transcribe-text] Emitting translated transcript to socket ${sid} for room ${roomId}`,
                      );
                      io.to(sid).emit("transcript:translated", {
                        transcript_id: transcript.transcript_id,
                        room_id: transcript.room_id,
                        user_id: transcript.user_id || null,
                        origin_socket: socketId || null,
                        // include both snake_case and camelCase variants for compatibility
                        translated_text: translatedText,
                        translatedText: translatedText,
                        target_language: targetLang,
                        original_text: transcript.text,
                        speaker_name: transcript.speaker_name,
                        created_at: transcript.created_at,
                        audio_url: audioUrlTranslated,
                      });
                    } catch (emitErr) {
                      // ignore per-socket emit errors
                    }
                  }
                } catch (e) {
                  // ignore per-target errors
                }
              }
            } catch (e) {
              // translation grouping/emit failure should not block
            }
          } catch (emitErr) {
            console.warn("Failed to emit final transcript to room:", emitErr);
          }
        }
      } catch (e) {
        // ignore broadcast failure - persistence already done by TranscriptionService
      }

      console.log(
        "[/api/transcribe-text] Transcript processed:",
        transcript && transcript.transcript_id,
      );
      console.log(
        "[/api/transcribe-text] Broadcasted transcript to room via socket",
      );
      // Do NOT send the translation back to the requester in the HTTP response.
      // The client should receive transcripts via Socket.IO events. Respond only with success.
      return res.json({ success: true });
    } catch (err) {
      console.error("/api/transcribe-text error", err);
      return res
        .status(500)
        .json({ success: false, error: err.message || "transcription_failed" });
    }
  } catch (err) {
    console.error("/api/transcribe-text error", err);
    return res.status(500).json({ success: false, error: "server_error" });
  }
});

/**
 * دالة اختيارية في حال أردت معالجة رابط ملف مخزن مسبقاً (Legacy Support)
 */
router.post("/transcribe-url", async (req, res) => {
  const { url, lang = "ar", roomId, peerId } = req.body;
  if (!url) return res.status(400).json({ error: "No URL provided" });

  try {
    const resp = await fetch(url);
    if (!resp.ok)
      return res
        .status(resp.status)
        .json({ success: false, error: "failed_to_fetch_audio" });

    const arrayBuffer = await resp.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!localTranscriber.isAvailable()) {
      return res
        .status(503)
        .json({ success: false, error: "local_stt_not_available" });
    }

    const text = await localTranscriber.transcribe(buffer, { lang });

    if (text && roomId) {
      const svc = new TranscriptionService();
      await svc.initialize(roomId);
      await svc.processTranscript({
        text,
        speaker: peerId || null,
        userId: peerId || null,
        isFinal: true,
        language: lang,
      });
    }

    return res.json({ success: true, text });
  } catch (err) {
    console.error("URL transcription failed", err);
    return res.status(500).json({ success: false, error: "stt_failed" });
  }
});

// GET /api/transcripts?roomId=<>&since=<ISO timestamp>
router.get("/transcripts", async (req, res) => {
  try {
    const { roomId, since = null } = req.query || {};
    if (!roomId) {
      return res.status(400).json({ success: false, error: "missing_roomId" });
    }

    try {
      const rows = await MeetingTranscriptsRepository.findByRoomSince(
        roomId,
        since,
        { limit: 1000 },
      );
      return res.json({ success: true, transcripts: rows });
    } catch (err) {
      console.error("/api/transcripts error", err);
      return res.status(500).json({ success: false, error: "db_error" });
    }
  } catch (err) {
    console.error("/api/transcripts error", err);
    return res.status(500).json({ success: false, error: "server_error" });
  }
});

export default router;
