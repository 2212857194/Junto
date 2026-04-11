// Bulk import for chatbot_knowledge from CSV or JSONL
// Usage:
//  node server/scripts/import_chatbot_kb.js path/to/file.csv --apply
//  node server/scripts/import_chatbot_kb.js path/to/file.jsonl --apply
// CSV expected header: question,answer,language,category,is_active,keywords

try {
  var dotenv = require("dotenv");
  dotenv.config({ path: "./server/.env" });
} catch (e) {}

import fs from "fs";
import path from "path";
import { pgPool } from "../src/infra/drizzle/index.js";
import embeddingService from "../src/services/ai/EmbeddingService.js";

function normalizeArabic(t) {
  if (!t) return t;
  let s = String(t).toLowerCase().trim();
  s = s.normalize("NFKC");
  s = s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "");
  s = s.replace(/\u0640/g, "");
  s = s.replace(/[\u0622\u0623\u0625]/g, "ا");
  s = s.replace(/\u0629/g, "ه");
  s = s.replace(/[\u0649\u064A]/g, "ي");
  s = s.replace(/(.)\1{2,}/g, "$1$1");
  s = s.replace(/[.,!?;:()"'«»\[\]{}<>\/\\]/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

function parseCSV(content) {
  const lines = content.split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const header = lines[0].split(",").map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    const obj = {};
    for (let j = 0; j < header.length; j++) {
      obj[header[j]] = (cols[j] || "").trim();
    }
    rows.push(obj);
  }
  return rows;
}

async function processFile(filePath, APPLY) {
  const ext = path.extname(filePath).toLowerCase();
  if (!fs.existsSync(filePath)) throw new Error("File not found: " + filePath);
  const content = fs.readFileSync(filePath, "utf8");
  let entries = [];
  if (ext === ".csv") {
    entries = parseCSV(content);
  } else if (ext === ".jsonl") {
    entries = content
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  } else if (ext === ".json") {
    entries = JSON.parse(content);
  } else {
    throw new Error("Unsupported file type: " + ext);
  }

  console.log("[import_kb] Parsed", entries.length, "entries");

  let inserted = 0;
  for (const e of entries) {
    const question = e.question || e.q || "";
    const answer = e.answer || e.a || "";
    const language = e.language || e.lang || "ar";
    const category = e.category || e.topic || null;
    const is_active = "is_active" in e ? String(e.is_active) === "true" : true;
    const keywords = e.keywords || null;
    const question_normalized = normalizeArabic(question);

    console.log("[import_kb] Candidate:", { question: question.slice(0, 60) });

    if (!APPLY) continue;

    try {
      // Insert row
      const res = await pgPool.query(
        `INSERT INTO chatbot_knowledge (question, answer, language, category, is_active, keywords, question_normalized, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6, $7, now(), now()) RETURNING id`,
        [
          question,
          answer,
          language,
          category,
          is_active,
          keywords ? keywords.split("|") : null,
          question_normalized,
        ],
      );
      const id = res.rows[0] && res.rows[0].id;
      inserted++;

      // Optionally generate embedding if available
      try {
        if (typeof embeddingService?.generate === "function") {
          const emb = await embeddingService.generate(question);
          if (Array.isArray(emb) && emb.length) {
            // store embedding in a separate table if you have one, or call match_knowledge RPC later
            await pgPool
              .query(
                `INSERT INTO chatbot_embeddings (knowledge_id, embedding, created_at) VALUES ($1, $2, now())`,
                [id, JSON.stringify(emb)],
              )
              .catch(() => {});
          }
        }
      } catch (embErr) {
        console.warn(
          "[import_kb] embedding generation failed for id",
          id,
          embErr?.message || embErr,
        );
      }
    } catch (dbErr) {
      console.warn(
        "[import_kb] Insert failed for question:",
        question.slice(0, 40),
        dbErr?.message || dbErr,
      );
    }
  }

  console.log("[import_kb] Done. Inserted:", inserted, " (APPLY=", APPLY, ")");
}

(async function () {
  try {
    const args = process.argv.slice(2);
    if (!args[0]) {
      console.error(
        "Usage: node server/scripts/import_chatbot_kb.js path/to/file.csv --apply",
      );
      process.exit(1);
    }
    const filePath = args[0];
    const APPLY = args.includes("--apply");
    await processFile(filePath, APPLY);
    process.exit(0);
  } catch (err) {
    console.error("[import_kb] Error:", err?.message || err);
    process.exit(1);
  }
})();
