#!/usr/bin/env node
import dotenv from "dotenv";
dotenv.config();

// Standalone send_summaries script that uses nodemailer directly to ensure
// the batch sender works even if higher-level app email helpers behave
// differently when invoked from within the running server process.

import fs from "fs";
import path from "path";
import nodemailer from "nodemailer";

import { db } from "../src/infra/drizzle/index.js";
import { ai_summaries } from "../src/infra/drizzle/schema/ai_summaries.js";
import { desc } from "drizzle-orm";
import RoomParticipantsRepository from "../src/infra/drizzle/repositories/RoomParticipantsRepository.js";
import AuthUsersRepository from "../src/infra/drizzle/repositories/AuthUsersRepository.js";
import RoomsRepository from "../src/infra/drizzle/repositories/RoomsRepository.js";
import summarizerService from "../src/services/ai/summarizerService.js";

const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
const SMTP_PORT = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587;
const SMTP_SECURE = process.env.SMTP_SECURE === "true" || false;
const EMAIL_USER = process.env.EMAIL_USER || null;
const EMAIL_PASS = process.env.EMAIL_PASS
  ? String(process.env.EMAIL_PASS).replace(/\s+/g, "")
  : null;
const SENDER_EMAIL =
  process.env.SENDER_EMAIL || EMAIL_USER || "no-reply@localhost";
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY || null;

const failed = [];

const createSmtpTransporter = () => {
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth:
      EMAIL_USER && EMAIL_PASS
        ? { user: EMAIL_USER, pass: EMAIL_PASS }
        : undefined,
  });
};

const createSendGridTransporter = (apiKey) => {
  return nodemailer.createTransport({
    host: process.env.SENDGRID_SMTP_HOST || "smtp.sendgrid.net",
    port: process.env.SENDGRID_SMTP_PORT
      ? Number(process.env.SENDGRID_SMTP_PORT)
      : 587,
    secure: process.env.SENDGRID_SMTP_SECURE === "true" || false,
    auth: { user: "apikey", pass: apiKey },
  });
};

(async () => {
  try {
    console.log("send_summaries: fetching summaries...");
    const summaries = await db
      .select()
      .from(ai_summaries)
      .orderBy(desc(ai_summaries.created_at))
      .limit(1000);

    console.log(`send_summaries: found ${summaries.length} summaries`);

    let totalSent = 0;

    // create primary transporter
    let transporter = createSmtpTransporter();
    try {
      const ok = await transporter.verify();
      console.log("SMTP verify ok", ok);
    } catch (err) {
      console.warn("SMTP verify failed", err && err.message);
      // if SendGrid key present, attempt SendGrid immediately
      if (SENDGRID_API_KEY) {
        console.warn(
          "Attempting SendGrid transporter because SMTP verify failed",
        );
        transporter = createSendGridTransporter(SENDGRID_API_KEY);
        try {
          await transporter.verify();
          console.log("SendGrid verify ok");
        } catch (sgErr) {
          console.error("SendGrid verify failed", sgErr && sgErr.message);
        }
      }
    }

    for (const s of summaries) {
      try {
        const roomId = s.room_id;
        if (!roomId) continue;

        const parts = await RoomParticipantsRepository.findByRoomId(roomId, {
          limit: 1000,
        });
        const emails = new Set();
        for (const p of parts || []) {
          try {
            if (p.user_id) {
              const u = await AuthUsersRepository.findById(p.user_id);
              if (u && u.email) emails.add(u.email);
            } else if (p.email) {
              emails.add(p.email);
            }
          } catch (e) {}
        }

        if (emails.size === 0) {
          try {
            const room = await RoomsRepository.findById(roomId);
            if (room && room.created_by) {
              const u = await AuthUsersRepository.findById(room.created_by);
              if (u && u.email) emails.add(u.email);
            }
          } catch (e) {}
        }

        if (!emails.size) {
          console.log(
            `send_summaries: no emails found for summary ${s.summary_id} room ${roomId}`,
          );
          continue;
        }

        const room = await RoomsRepository.findById(roomId).catch(() => null);
        const html = summarizerService.renderSummaryTemplate(
          s.summary_text || "",
          { room: room || null, recordingLink: null },
        );
        const subject = `ملخص الاجتماع - ${room && room.title ? room.title : String(roomId).slice(0, 8)}`;

        for (const email of Array.from(emails)) {
          if (!email) continue;
          const mailOptions = {
            from: SENDER_EMAIL,
            to: email,
            subject: subject,
            html: html,
            text: String(html)
              .replace(/<[^>]+>/g, "")
              .replace(/\s{2,}/g, " ")
              .trim(),
            envelope: { from: SENDER_EMAIL, to: [email] },
          };

          try {
            const res = await transporter.sendMail(mailOptions);
            console.log(
              `send_summaries: summary ${s.summary_id} -> ${email} : sent`,
              res && res.messageId ? res.messageId : "(no messageId)",
            );
            totalSent++;
          } catch (err) {
            console.warn(
              `send_summaries: failed sending summary ${s.summary_id} to ${email}`,
              err && (err.message || err),
            );
            // if auth error and SENDGRID_API_KEY available, try SendGrid
            const msg = String(err && (err.message || "")).toLowerCase();
            const resp =
              err && err.response && String(err.response || "").toLowerCase();
            const isAuthError =
              msg.includes("authentication required") ||
              resp.includes("authentication required") ||
              msg.includes("530") ||
              msg.includes("auth");
            if (isAuthError && SENDGRID_API_KEY) {
              try {
                console.warn(
                  "send_summaries: attempting SendGrid fallback for",
                  email,
                );
                const sg = createSendGridTransporter(SENDGRID_API_KEY);
                await sg.verify();
                const sgRes = await sg.sendMail(mailOptions);
                console.log(
                  `send_summaries: summary ${s.summary_id} -> ${email} : sent-via-sendgrid`,
                  sgRes && sgRes.messageId ? sgRes.messageId : "(no messageId)",
                );
                totalSent++;
                continue;
              } catch (sgErr) {
                console.error(
                  "send_summaries: SendGrid fallback failed",
                  sgErr && sgErr.message,
                );
              }
            }

            // persist failure artifacts
            failed.push({
              summary_id: s.summary_id,
              email,
              subject,
              error: err && (err.message || String(err)),
            });
            try {
              const outDir = path.join(
                process.cwd(),
                "tmp",
                "failed_summaries",
              );
              fs.mkdirSync(outDir, { recursive: true });
              const fname = path.join(
                outDir,
                `${s.summary_id}_${email.replace(/[@.]/g, "_")}.html`,
              );
              fs.writeFileSync(fname, html, "utf8");
            } catch (writeErr) {}
          }
        }
      } catch (e) {
        console.warn("send_summaries: per-summary error", e && e.message);
      }
    }

    // write failed CSV
    try {
      if (failed && failed.length) {
        const out =
          ["summary_id,email,subject,error"].join("\n") +
          "\n" +
          failed
            .map(
              (f) =>
                `${f.summary_id},${f.email},${(f.subject || "").replace(/,/g, " ")},${(f.error || "").replace(/,/g, " ")}`,
            )
            .join("\n");
        const outDir = path.join(process.cwd(), "tmp");
        fs.mkdirSync(outDir, { recursive: true });
        const csvPath = path.join(outDir, `failed_summaries_${Date.now()}.csv`);
        fs.writeFileSync(csvPath, out, "utf8");
        console.log(`send_summaries: wrote failures to ${csvPath}`);
      }
    } catch (e) {
      console.warn("send_summaries: failed to write failures", e && e.message);
    }

    console.log(`send_summaries: finished. totalSent=${totalSent}`);
    process.exit(0);
  } catch (err) {
    console.error("send_summaries error:", err && err.message);
    process.exit(1);
  }
})();
