// Clean single implementation of TranscriptionService
import natural from "natural";
import { randomUUID } from "crypto";
import googleAIService from "./GoogleAIService.js";
import MeetingTranscriptsRepository from "../../infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import MeetingTranslationsRepository from "../../infra/drizzle/repositories/MeetingTranslationsRepository.js";
import AiTranslationsRepository from "../../infra/drizzle/repositories/AiTranslationsRepository.js";
import MeetingActionItemsRepository from "../../infra/drizzle/repositories/MeetingActionItemsRepository.js";
import { extractActionItemsFromText } from "../../utils/helpers.js";

export class TranscriptionService {
  constructor() {
    this.tokenizer = new natural.WordTokenizer();
    this.sentenceTokenizer = new natural.SentenceTokenizer();
    this.transcripts = new Map();
    this.highlightKeywords = ["هام", "مهم", "ملاحظة", "سؤال", "ضروري"];
    this.roomId = null;
    // In-memory caches and controls to protect Gemini quota and prevent duplicate work.
    // translationCache: key -> { translatedText, provider, ts }
    this.translationCache = new Map();
    // translationInFlight: key -> Promise (so concurrent identical requests dedupe)
    this.translationInFlight = new Map();
    // translationCooldowns: key -> expiryTimestamp (ms) used when providers return 429/Retry-After
    this.translationCooldowns = new Map();
    // lastTranslatedPerRoom: roomId::to -> last original text translated (avoid repeating same text twice)
    this.lastTranslatedPerRoom = new Map();
  }

  isValidUUID(value) {
    if (!value) return false;
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(String(value));
  }

  async initialize(roomId) {
    this.roomId = roomId;
    await this.loadTranscriptsFromDB();
    return true;
  }

  async loadTranscriptsFromDB() {
    try {
      const rows = await MeetingTranscriptsRepository.findByRoom(this.roomId, {
        page: 1,
        limit: 1000,
        where: {},
      });
      if (rows && rows.length) {
        const ordered = rows.sort(
          (a, b) => new Date(a.created_at) - new Date(b.created_at),
        );
        this.transcripts.set(this.roomId, ordered);
      }
    } catch (err) {
      console.warn(
        "TranscriptionService.loadTranscriptsFromDB error:",
        err && err.message ? err.message : err,
      );
    }
  }

  async processTranscript({
    text,
    speaker,
    userId,
    isFinal = true,
    confidence = 0.8,
    language = "ar",
    outputLanguage = null,
  }) {
    if (!text || !text.trim()) return null;
    console.info(
      `[TranscriptionService] processTranscript called (final=${isFinal}) for room=${this.roomId} speaker=${speaker}`,
    );

    // normalize outputLanguage
    let normalizedOutputLanguage = null;
    if (typeof outputLanguage === "string") {
      const cleaned = outputLanguage.trim();
      if (cleaned === "null" || cleaned === "") normalizedOutputLanguage = null;
      else if (cleaned === "nuull") normalizedOutputLanguage = "en";
      else normalizedOutputLanguage = cleaned;
    } else {
      normalizedOutputLanguage = outputLanguage || null;
    }

    // Do NOT translate interim transcripts. Interims are frequent and would waste Gemini quota.
    // The client will display interim text locally; only final transcripts are translated server-side.
    if (!isFinal) {
      return {
        success: true,
        transcriptId: null,
        text,
        isFinal: false,
        speaker: speaker || "مستخدم",
      };
    }

    const transcript = {
      transcript_id: randomUUID(),
      room_id: this.roomId,
      user_id: userId,
      speaker_name: speaker || "Unknown",
      text: text.trim(),
      language,
      is_final: isFinal,
      confidence,
      created_at: new Date(),
    };

    // analysis
    const analysis = this.analyzeText(text);
    transcript.highlights = analysis.highlights;
    transcript.entities = analysis.entities;
    transcript.sentiment = analysis.sentiment;

    // translation if requested and different language
    let providerUsed = null;
    if (normalizedOutputLanguage && normalizedOutputLanguage !== language) {
      try {
        const tresult = await this.translateText(
          text,
          language,
          normalizedOutputLanguage,
        );
        transcript.translated_text =
          (tresult && tresult.translatedText) || tresult;
        transcript.output_language = normalizedOutputLanguage;
        providerUsed = (tresult && tresult.provider) || null;
      } catch (err) {
        console.warn(
          "Translation failed:",
          err && err.message ? err.message : err,
        );
      }
    }

    // save in-memory and to DB
    this.saveToMemory(transcript);
    let dbRow = null;
    try {
      dbRow = await this.saveTranscriptToDB(transcript);
      console.info(
        `[TranscriptionService] saved transcript ${dbRow && dbRow.transcript_id ? dbRow.transcript_id : transcript.transcript_id} room=${this.roomId}`,
      );
    } catch (e) {
      // already logged
    }

    // persist translation rows to both meeting_translations (legacy) and ai_translations
    if (transcript.translated_text) {
      try {
        // Use user_id only if it's a valid UUID; otherwise store null for DB foreign keys
        const saveUserId = this.isValidUUID(transcript.user_id)
          ? transcript.user_id
          : null;

        // legacy meeting translations table (best-effort)
        try {
          const mt = await MeetingTranslationsRepository.create({
            room_id: this.roomId,
            transcript_id: dbRow?.transcript_id || null,
            user_id: saveUserId,
            original_text: transcript.text,
            translated_text: transcript.translated_text,
            source_language: transcript.language || language,
            target_language:
              transcript.output_language || normalizedOutputLanguage,
            translation_provider:
              providerUsed ||
              process.env.TRANSLATION_PROVIDER ||
              "libretranslate",
          });
          if (mt && mt.translation_id) {
            transcript.translation_id = mt.translation_id;
            console.info(
              `[TranscriptionService] saved meeting_translations id=${mt.translation_id} room=${this.roomId}`,
            );
          }
        } catch (e) {
          console.warn(
            "Failed to save meeting translation row:",
            e && e.message ? e.message : e,
          );
        }

        // ai_translations table (preferred)
        try {
          const aiTr = await AiTranslationsRepository.create({
            room_id: this.roomId,
            user_id: saveUserId,
            original_text: transcript.text,
            translated_text: transcript.translated_text,
            source_lang: transcript.language || language,
            target_lang: transcript.output_language || normalizedOutputLanguage,
            is_realtime: true,
            translation_quality: 0.8,
            created_at: new Date(),
          });
          if (aiTr && aiTr.translation_id) {
            transcript.ai_translation_id = aiTr.translation_id;
            console.info(
              `[TranscriptionService] saved ai_translations id=${aiTr.translation_id} room=${this.roomId}`,
            );
          }
        } catch (e) {
          console.warn(
            "Failed to save ai_translations row:",
            e && e.message ? e.message : e,
          );
        }
      } catch (e) {
        console.warn(
          "Translation persistence error:",
          e && e.message ? e.message : e,
        );
      }
    }

    // action items
    const actionItems = this.extractActionItems(text, speaker);
    if (actionItems && actionItems.length)
      await this.saveActionItems(actionItems);

    return transcript;
  }

  analyzeText(text) {
    const analysis = { highlights: [], entities: {}, sentiment: "neutral" };
    this.highlightKeywords.forEach((keyword) => {
      if (text.includes(keyword))
        analysis.highlights.push({
          keyword,
          context: text.substring(
            Math.max(0, text.indexOf(keyword) - 50),
            Math.min(text.length, text.indexOf(keyword) + 50),
          ),
        });
    });
    analysis.entities = this.extractEntities(text);
    analysis.sentiment = this.analyzeSentiment(text);
    return analysis;
  }

  async translateText(text, from = null, to = null) {
    // NEVER skip translation based on length here - caller enforces isFinal & outputLang
    // Global toggle to disable external translation providers
    if (process.env.ENABLE_TRANSLATION === "false") {
      console.info("Translation disabled via ENABLE_TRANSLATION=false");
      return { translatedText: text, provider: "disabled" };
    }

    if (!to) {
      console.debug(
        "translateText: no target language specified, skipping translation",
      );
      return { translatedText: text, provider: "none" };
    }
    const toCode = (to || "").split("-")[0];
    const fromCode = from ? (from + "").split("-")[0] : "auto";
    if (fromCode && toCode && fromCode.toLowerCase() === toCode.toLowerCase()) {
      console.debug(
        `translateText: source (${fromCode}) and target (${toCode}) languages match; skipping translation`,
      );
      return { translatedText: text, provider: "same" };
    }

    // Build a normalized cache key for de-duplication and cooldown purposes.
    const normalized = String(text || "").trim();
    const key = `${normalized}::${toCode}`;

    // If a cooldown is active for this key (e.g., previous 429), do not attempt translation now.
    const cooldownExpiry = this.translationCooldowns.get(key) || 0;
    if (cooldownExpiry && Date.now() < cooldownExpiry) {
      // Respect cooldown: return original text so system continues functioning.
      console.debug(
        `translateText: cooldown active for key ${key}, skipping translation until ${new Date(cooldownExpiry).toISOString()}`,
      );
      return { translatedText: normalized, provider: "quota_cooldown" };
    }

    // If we already translated this exact text->lang combination recently, return cached result.
    const cached = this.translationCache.get(key);
    if (cached && cached.translatedText) {
      console.debug(
        `translateText: cache hit for key ${key} provider=${cached.provider}`,
      );
      return {
        translatedText: cached.translatedText,
        provider: cached.provider,
      };
    }

    // Avoid translating the same final text twice in a row for this room+target.
    try {
      const roomKey = `${this.roomId || "global"}::${toCode}`;
      const lastOriginal = this.lastTranslatedPerRoom.get(roomKey);
      if (lastOriginal && lastOriginal === normalized) {
        // Use cache if present, otherwise return original to avoid duplicate calls.
        console.debug(
          `translateText: lastTranslatedPerRoom match for roomKey ${roomKey}; skipping duplicate translation`,
        );
        if (cached && cached.translatedText) {
          return {
            translatedText: cached.translatedText,
            provider: cached.provider,
          };
        }
        return { translatedText: normalized, provider: "dedupe_skip" };
      }
    } catch (e) {}

    // If there's an in-flight identical request, reuse its promise to dedupe.
    if (this.translationInFlight.has(key)) {
      try {
        return await this.translationInFlight.get(key);
      } catch (e) {
        // fall through to attempt translation again if prior in-flight failed
      }
    }

    // Prepare the translation request promise and save it to in-flight map to dedupe concurrent callers.
    const promise = (async () => {
      // Determine configured provider. If set to 'google' or 'gemini', force Google.
      const providerEnv = process.env.TRANSLATION_PROVIDER;
      const provider = providerEnv ? String(providerEnv).toLowerCase() : "auto";

      // Try local TranslationService first unless explicitly configured to use Google.
      if (provider !== "google" && provider !== "gemini") {
        try {
          const mod = await import("./TranslationService.js");
          const TranslationService =
            mod && mod.TranslationService
              ? mod.TranslationService
              : mod.default || null;
          if (TranslationService) {
            const tsvc = new TranslationService();
            try {
              await tsvc.initialize(this.roomId);
            } catch (e) {
              // initialization failures are non-fatal; fall through to attempt translation
            }
            try {
              const tres = await tsvc.translate(normalized, fromCode, toCode);
              const translated = tres && (tres.translatedText || tres);
              if (translated && typeof translated === "string") {
                this.translationCache.set(key, {
                  translatedText: translated,
                  provider: (tres && tres.provider) || "python",
                  ts: Date.now(),
                });
                try {
                  const roomKey = `${this.roomId || "global"}::${toCode}`;
                  this.lastTranslatedPerRoom.set(roomKey, normalized);
                } catch (e) {}
                return {
                  translatedText: translated,
                  provider: (tres && tres.provider) || "python",
                };
              }
            } catch (e) {
              // local translator failed; fall through to Google fallback
            }
          }
        } catch (e) {
          // dynamic import failed; fall through to Google fallback
        }
      }

      // Build a minimal translation prompt - keep it short to reduce token usage and cost.
      const prompt = `Translate from ${fromCode || "auto"} to ${toCode}. Output only the translated text.\n\n${normalized}`;

      try {
        const gresp = await googleAIService.generateText(prompt);

        // generateText may return null or an empty string on errors; treat that as failure.
        if (gresp && typeof gresp === "string" && gresp.trim()) {
          const translated = String(gresp).trim();
          // cache success with a TTL (e.g., 24h) to avoid re-calling for identical text.
          this.translationCache.set(key, {
            translatedText: translated,
            provider: "google",
            ts: Date.now(),
          });
          // record last translated for this room to avoid duplicate consecutive translations
          try {
            const roomKey = `${this.roomId || "global"}::${toCode}`;
            this.lastTranslatedPerRoom.set(roomKey, normalized);
          } catch (e) {}
          return { translatedText: translated, provider: "google" };
        }

        // If generateText returned falsy, do not retry here — fallback to original text
        console.warn("translateText: googleAIService returned no result");
        // Cache a short-lived negative result to avoid immediate retries
        this.translationCooldowns.set(key, Date.now() + 5 * 1000);
        return { translatedText: normalized, provider: "google_no_result" };
      } catch (err) {
        // Handle quota errors (429) and respect Retry-After / retryDelay when available.
        const emsg =
          (err && (err.message || err.toString ? err.toString() : "")) || "";
        const is429 =
          (err && (err.status === 429 || err.code === 429)) || /429/.test(emsg);
        const retryAfter =
          err && (err.retryAfter || err.retryDelay || err.retry_in || null);
        if (is429) {
          // Determine cooldown duration (ms). Prefer provided retryAfter (seconds), otherwise default 60s.
          let cooldownMs = 60 * 1000;
          try {
            if (typeof retryAfter === "number")
              cooldownMs = Math.max(1000, retryAfter * 1000);
            else if (typeof retryAfter === "string")
              cooldownMs = Math.max(
                1000,
                parseInt(retryAfter, 10) * 1000 || cooldownMs,
              );
          } catch (e) {}
          this.translationCooldowns.set(key, Date.now() + cooldownMs);
          console.warn(
            "translateText: received 429 from provider, entering cooldown for key",
            key,
          );
          // Do not retry immediately; return original text so UX remains responsive.
          // Cache the fallback so subsequent requests during cooldown return original quickly.
          this.translationCache.set(key, {
            translatedText: normalized,
            provider: "quota_fallback",
            ts: Date.now(),
          });
          return { translatedText: normalized, provider: "quota_fallback" };
        }

        // Other errors: log and fallback to original text to keep pipeline running.
        console.warn(
          "translateText: provider error, falling back to original text:",
          err && (err.message || err),
        );
        this.translationCache.set(key, {
          translatedText: normalized,
          provider: "error_fallback",
          ts: Date.now(),
        });
        return { translatedText: normalized, provider: "error_fallback" };
      }
    })();

    this.translationInFlight.set(key, promise);
    try {
      const res = await promise;
      return res;
    } finally {
      // ensure we clear in-flight entry after completion so future distinct requests can proceed
      this.translationInFlight.delete(key);
    }
  }

  extractEntities(text) {
    const entities = { people: [], dates: [], topics: [] };
    const arabicNamePattern = /[آأإا-ي]{3,}\s+[آأإا-ي]{3,}/g;
    const englishNamePattern = /[A-Z][a-z]+\s+[A-Z][a-z]+/g;
    entities.people = [
      ...(text.match(arabicNamePattern) || []),
      ...(text.match(englishNamePattern) || []),
    ];
    const datePatterns = [
      /\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/g,
      /\d{4}[\/\-]\d{1,2}[\/\-]\d{1,1}/g,
      /(يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)\s+\d{1,2}/g,
    ];
    datePatterns.forEach((p) => {
      const dates = text.match(p) || [];
      entities.dates.push(...dates);
    });
    const words = this.tokenizer.tokenize(text);
    const stopWords = ["و", "في", "على", "من", "إلى", "أن", "هذا", "هذه"];
    entities.topics = words
      .filter((w) => w.length > 3 && !stopWords.includes(w))
      .slice(0, 5);
    return entities;
  }

  analyzeSentiment(text) {
    const positive = ["جيد", "ممتاز", "رائع", "جميل", "شكراً", "ناجح"];
    const negative = ["سيء", "مشكلة", "خطأ", "فشل", "معتذر", "صعب"];
    const words = this.tokenizer.tokenize((text || "").toLowerCase());
    let score = 0;
    words.forEach((w) => {
      if (positive.includes(w)) score++;
      if (negative.includes(w)) score--;
    });
    if (score > 1) return "positive";
    if (score < -1) return "negative";
    return "neutral";
  }

  extractActionItems(text, speaker) {
    const items = extractActionItemsFromText(text || "");
    return (items || []).map((it) => ({
      task: it.task_text,
      assignedTo: speaker,
      detectedFrom: text,
    }));
  }

  saveToMemory(transcript) {
    if (!this.transcripts.has(this.roomId))
      this.transcripts.set(this.roomId, []);
    const roomTranscripts = this.transcripts.get(this.roomId);
    roomTranscripts.push(transcript);
    if (roomTranscripts.length > 500) roomTranscripts.shift();
  }

  async saveTranscriptToDB(transcript) {
    try {
      const { transcript_id, ...dbTranscript } = transcript;
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (
        dbTranscript.user_id &&
        !uuidRegex.test(String(dbTranscript.user_id))
      ) {
        console.warn(
          `Invalid UUID user_id received; stripping before DB insert (user_id=${dbTranscript.user_id})`,
        );
        delete dbTranscript.user_id;
      }
      const data = await MeetingTranscriptsRepository.create(dbTranscript);
      // If DB returned a generated transcript_id, keep memory in sync
      if (data && data.transcript_id) {
        try {
          transcript.transcript_id = data.transcript_id;
        } catch (e) {}
      }
      return data;
    } catch (error) {
      console.error(
        "Failed to save transcript to DB:",
        error && (error.message || error),
      );
      const errCode =
        error && (error.code || (error.cause && error.cause.code));
      if ((errCode === "23503" || errCode === "22P02") && transcript.user_id) {
        console.warn(
          `DB error ${errCode}; retrying save without user_id (original user_id=${transcript.user_id})`,
        );
        try {
          const { transcript_id, user_id, ...fallback } = transcript;
          const data = await MeetingTranscriptsRepository.create(fallback);
          return data;
        } catch (err2) {
          console.error(
            "Failed to save transcript to DB after retry:",
            err2 && (err2.message || err2),
          );
          throw err2;
        }
      }
      throw error;
    }
  }

  async saveActionItems(actionItems) {
    for (const item of actionItems) {
      try {
        await MeetingActionItemsRepository.create({
          room_id: this.roomId,
          task_text: item.task,
          assigned_to: item.assignedTo,
          assigned_by: "system",
          status: "pending",
          priority: "medium",
          created_at: new Date(),
        });
      } catch (error) {
        console.warn(
          "Failed to save action item:",
          error && error.message ? error.message : error,
        );
      }
    }
  }

  async getTranscripts(options = {}) {
    const { limit = 100, offset = 0, onlyFinal = true } = options;
    const roomTranscripts = this.transcripts.get(this.roomId) || [];
    let filtered = roomTranscripts;
    if (onlyFinal) filtered = filtered.filter((t) => t.is_final);
    return {
      transcripts: filtered.slice(offset, offset + limit),
      total: filtered.length,
      hasMore: offset + limit < filtered.length,
    };
  }

  async getHighlights() {
    const roomTranscripts = this.transcripts.get(this.roomId) || [];
    return roomTranscripts
      .filter((t) => t.highlights && t.highlights.length > 0)
      .flatMap((t) =>
        t.highlights.map((h) => ({
          ...h,
          speaker: t.speaker_name,
          timestamp: t.created_at,
        })),
      );
  }

  async generateSummary(options = {}) {
    const { maxLength = 500, includeHighlights = true } = options;
    const roomTranscripts = this.transcripts.get(this.roomId) || [];
    const finalTranscripts = roomTranscripts.filter((t) => t.is_final);
    if (finalTranscripts.length === 0)
      return { summary: "لا توجد نصوص للتحليل", highlights: [] };
    const allText = finalTranscripts
      .map((t) => `${t.speaker_name}: ${t.text}`)
      .join("\n\n");
    const sentences = this.sentenceTokenizer.tokenize(allText);
    const summaryLength = Math.min(sentences.length, 10);
    const summarySentences = [
      ...sentences.slice(0, Math.ceil(summaryLength / 2)),
      ...sentences.slice(-Math.floor(summaryLength / 2)),
    ];
    const summary = summarySentences.join(" ");
    let highlights = [];
    if (includeHighlights) highlights = await this.getHighlights();
    return {
      summary: summary.substring(0, maxLength),
      highlights: highlights.slice(0, 10),
      totalTranscripts: finalTranscripts.length,
      duration: this.calculateDuration(finalTranscripts),
    };
  }

  calculateDuration(transcripts) {
    if (!transcripts || transcripts.length === 0) return 0;
    const first = new Date(transcripts[0].created_at);
    const last = new Date(transcripts[transcripts.length - 1].created_at);
    return Math.floor((last - first) / 1000);
  }

  async exportTranscripts(format = "txt") {
    const roomTranscripts = this.transcripts.get(this.roomId) || [];
    const finalTranscripts = roomTranscripts.filter((t) => t.is_final);
    if (finalTranscripts.length === 0)
      throw new Error("No transcripts to export");
    let content = "";
    switch (format) {
      case "txt":
        content = finalTranscripts
          .map(
            (t) =>
              `[${new Date(t.created_at).toLocaleTimeString()}] ${
                t.speaker_name
              }: ${t.text}`,
          )
          .join("\n\n");
        break;
      case "json":
        content = JSON.stringify(finalTranscripts, null, 2);
        break;
      case "html":
        content = `<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8"><title>Transcript - Room ${
          this.roomId
        }</title></head><body><h1>Meeting Transcript</h1><div>${finalTranscripts
          .map(
            (t) =>
              `<div><strong>${t.speaker_name}</strong> <em>${new Date(
                t.created_at,
              ).toLocaleString()}</em><p>${t.text}</p></div>`,
          )
          .join("")}</div></body></html>`;
        break;
      default:
        content = finalTranscripts
          .map((t) => `${t.speaker_name}: ${t.text}`)
          .join("\n\n");
    }
    return content;
  }
}

export default new TranscriptionService();
