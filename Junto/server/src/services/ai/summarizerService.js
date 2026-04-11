import fetch from "node-fetch";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import MeetingTranscriptsRepository from "../../infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import AiSummariesRepository from "../../infra/drizzle/repositories/AiSummariesRepository.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import RoomParticipantsRepository from "../../infra/drizzle/repositories/RoomParticipantsRepository.js";
import googleAIService from "./GoogleAIService.js";
import emailService from "../emailService.js";
import { isValidEmail } from "../../utils/helpers.js";
import { extractActionItemsFromText } from "../../utils/helpers.js";

class SummarizerService {
  constructor() {
    this.hfModel = process.env.SUMMARIZER_MODEL || "facebook/bart-large-cnn";
    const __filename = fileURLToPath(import.meta.url);
    this.__dirname = path.dirname(__filename);
  }

  async generateSummary(roomId, options = {}) {
    try {
      // Fetch transcripts for the room via repository
      const transcripts = await MeetingTranscriptsRepository.findByRoom(
        roomId,
        {
          page: 1,
          limit: 1000,
          where: { is_final: true },
        },
      );

      const longText = (transcripts || [])
        .map((t) => `${t.speaker_name}: ${t.text}`)
        .join("\n");

      if (!longText || longText.trim().length === 0) {
        return { success: false, message: "No transcripts to summarize" };
      }

      // For production, dispatch to background job runner; here we do a single-run model call
      const prompt =
        (options.prompt ||
          `أنت مساعد ذكي للاجتماعات. قم بإنشاء ملخص تنفيذي للاجتماع التالي، مع قائمة بالقرارات المتخذة، والمهام المطلوبة من كل شخص، وبمستوى تفصيلي: ${
            options.detail_level || "medium"
          }:\n\n`) + longText;
      const summary = await this.callGoogleSummarizer(prompt, {
        max_length: 800,
      });

      // Extract decisions / action items using simple heuristics (server-side NLP is pluggable)
      const actionItems = this.extractActionItems(longText);

      // Persist into ai_summaries via repository
      await AiSummariesRepository.create({
        room_id: roomId,
        summary_text: summary || "",
        detail_level: options.detail_level || "medium",
        summary_type: "auto",
        decisions_made: actionItems.decisions || null,
        action_items: actionItems.tasks || null,
        created_at: new Date(),
      });

      return { success: true, summary, actionItems };
    } catch (err) {
      console.error("Summarizer error:", err);
      return { success: false, error: err.message };
    }
  }

  async callHfSummarizer(text, opts = {}) {
    // Removed HuggingFace usage per project requirements. Use GoogleAIService instead.
    return this.callGoogleSummarizer(text, opts);
  }

  async callGoogleSummarizer(prompt, opts = {}) {
    try {
      if (!googleAIService || !googleAIService.ready) {
        console.error("GoogleAIService not available for summarization");
        return null;
      }

      // pass prompt to Gemini via GoogleAIService
      const txt = await googleAIService.generateText(prompt);
      return txt || null;
    } catch (err) {
      console.error("callGoogleSummarizer error:", err?.message || err);
      return null;
    }
  }

  /**
   * Finalize a meeting: gather transcripts, generate a summary via Gemini, persist and optionally email host
   */
  async finalizeMeeting(
    roomId,
    { sendEmail = true, detail_level = "medium" } = {},
  ) {
    try {
      if (!roomId) return { success: false, error: "missing_roomId" };

      const transcripts = await MeetingTranscriptsRepository.findByRoom(
        roomId,
        {
          page: 1,
          limit: 5000,
          where: { is_final: true },
        },
      );

      const longText = (transcripts || [])
        .map((t) => `${t.speaker_name || "Unknown"}: ${t.text}`)
        .join("\n");

      if (!longText || !longText.trim()) {
        return { success: false, message: "No transcripts to summarize" };
      }

      const prompt = `أنت مساعد ذكي للاجتماعات. الرجاء قراءة نص الاجتماع التالي ثم قدّم: 1) ملخصًا تنفيذيًا موجزًا، 2) قرارات رئيسية، 3) عناصر عمل/مهام مُسندة لكل شخص (مع الاسم إن وُجد). قدم النتيجة باللغة العربية وبأسلوب مهني.\n\n${longText}`;

      const summaryText = await this.callGoogleSummarizer(prompt, {
        max_length: 800,
      });

      // If AI failed to generate text, do not persist an empty summary
      if (!summaryText || !String(summaryText).trim()) {
        console.warn(
          "summarizerService: AI did not return a summary for room",
          roomId,
        );
        return { success: false, error: "ai_generation_failed" };
      }

      // extract action items heuristically
      const actionItems = this.extractActionItems(longText);

      // persist summary
      const saved = await AiSummariesRepository.create({
        room_id: roomId,
        summary_text: summaryText || "",
        detail_level: detail_level || "medium",
        summary_type: "auto",
        decisions_made: actionItems.decisions || [],
        action_items: actionItems.tasks || [],
        created_at: new Date(),
      });

      if (!saved) {
        console.error(
          "summarizerService: Failed to persist AI summary for room",
          roomId,
        );
        return { success: false, error: "db_persist_failed" };
      }

      // Email participants if requested. Prefer sending to all known participant emails.
      if (sendEmail) {
        try {
          // gather participant emails from participants table
          const participants =
            (await RoomParticipantsRepository.findByRoomId(roomId, {
              limit: 1000,
            })) || [];

          const emails = new Set();
          for (const p of participants) {
            try {
              if (p.user_id) {
                const u = await AuthUsersRepository.findById(p.user_id);
                if (u?.email) emails.add(u.email);
              } else if (p.email) {
                // some guest rows may carry an email column
                emails.add(p.email);
              }
            } catch (e) {
              // ignore per-participant failures
            }
          }

          // fallback to room creator if no participant emails found
          if (emails.size === 0) {
            try {
              const room = await RoomsRepository.findById(roomId);
              if (room && room.created_by) {
                const user = await AuthUsersRepository.findById(
                  room.created_by,
                );
                if (user?.email) emails.add(user.email);
              }
            } catch (e) {}
          }

          if (emails.size) {
            const room = await RoomsRepository.findById(roomId);
            const html = this.renderSummaryTemplate(summaryText, {
              room: room || null,
              recordingLink: null,
            });

            for (const email of emails) {
              try {
                if (!isValidEmail(email)) continue;
                // use non-throwing sendSummary so failures don't block
                if (
                  emailService &&
                  typeof emailService.sendSummary === "function"
                ) {
                  const ok = await emailService.sendSummary(
                    email,
                    "ملخص الاجتماع الذكي",
                    html,
                    [],
                  );
                  if (!ok)
                    console.warn(
                      "summarizerService: emailService.sendSummary returned false for",
                      email,
                    );
                } else if (
                  emailService &&
                  typeof emailService.sendEmail === "function"
                ) {
                  try {
                    await emailService.sendEmail(
                      email,
                      "ملخص الاجتماع الذكي",
                      html,
                      [],
                    );
                  } catch (ee) {
                    console.warn(
                      "summarizerService: emailService.sendEmail failed for",
                      email,
                      ee && ee.message,
                    );
                  }
                } else {
                  // final fallback
                  const sent = await this.emailSummaryTo(
                    email,
                    "ملخص الاجتماع الذكي",
                    summaryText,
                    null,
                  );
                  if (!sent)
                    console.warn(
                      "summarizerService: fallback emailSummaryTo failed for",
                      email,
                    );
                }
              } catch (e) {
                // per-email failure should not abort others
                console.warn(
                  "summarizerService: failed sending to",
                  email,
                  e?.message || e,
                );
              }
            }
          }
        } catch (emailErr) {
          console.warn(
            "summarizerService: Failed to email participants:",
            emailErr?.message || emailErr,
          );
        }
      }

      return { success: true, summary: summaryText, saved };
    } catch (err) {
      console.error("finalizeMeeting error:", err);
      return { success: false, error: err.message || String(err) };
    }
  }
  extractActionItems(longText) {
    const items = extractActionItemsFromText(longText || "");
    return { tasks: items.map((i) => i.task_text).slice(0, 20), decisions: [] };
  }

  async emailSummaryTo(hostEmail, subject, summaryText, recordingLink = null) {
    try {
      // Use centralized emailService where possible and render template
      const html = this.renderSummaryTemplate(summaryText, {
        room: null,
        recordingLink: recordingLink,
      });
      if (emailService && typeof emailService.sendEmail === "function") {
        await emailService.sendEmail(
          hostEmail,
          subject || "Meeting summary",
          html,
          [],
        );
        return true;
      }
      console.warn("No emailService available to send summary");
      return false;
    } catch (err) {
      console.error("Error sending summary email:", err);
      return false;
    }
  }

  renderSummaryTemplate(
    summaryText,
    { room = null, recordingLink = null } = {},
  ) {
    try {
      const tplPath = path.join(
        this.__dirname,
        "../emailTemplates/meeting-summary.html",
      );
      let tpl = fs.readFileSync(tplPath, "utf8");
      const summaryHtml = `<pre style="white-space:pre-wrap; font-family:inherit;">${this.escapeHtml(String(summaryText || ""))}</pre>`;
      tpl = tpl.replace(/%SUMMARY%/g, summaryHtml);
      tpl = tpl.replace(
        /%ROOM_TITLE%/g,
        room && room.title ? this.escapeHtml(room.title) : "",
      );
      tpl = tpl.replace(
        /%ROOM_ID%/g,
        room && room.room_id ? this.escapeHtml(room.room_id) : "",
      );
      if (recordingLink) {
        tpl = tpl.replace(
          /%RECORDING_LINK%/g,
          `<a href="${this.escapeHtml(recordingLink)}">${this.escapeHtml(recordingLink)}</a>`,
        );
      } else {
        tpl = tpl.replace(/%RECORDING_LINK%/g, "");
      }
      // meeting link: prefer recordingLink, then common room link fields
      const meetingLink =
        recordingLink ||
        (room && (room.join_url || room.link || room.url || room.room_url)) ||
        "";
      tpl = tpl.replace(
        /%MEETING_LINK%/g,
        meetingLink
          ? `<a href="${this.escapeHtml(meetingLink)}">${this.escapeHtml(meetingLink)}</a>`
          : "",
      );

      // meeting time: prefer scheduled_at, start_time, created_at
      let meetingTime = "";
      if (room) {
        meetingTime =
          room.scheduled_at || room.start_time || room.created_at || "";
        if (meetingTime) {
          try {
            const d = new Date(meetingTime);
            meetingTime = d.toLocaleString();
          } catch (e) {}
        }
      }
      tpl = tpl.replace(/%MEETING_TIME%/g, meetingTime || "");

      return tpl;
    } catch (e) {
      console.warn(
        "renderSummaryTemplate failed, falling back to plain HTML",
        e && e.message,
      );
      return `<html><body><pre>${String(summaryText || "")}</pre>${recordingLink ? `<p>Recording: <a href="${recordingLink}">${recordingLink}</a></p>` : ""}</body></html>`;
    }
  }

  escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
}

export default new SummarizerService();
