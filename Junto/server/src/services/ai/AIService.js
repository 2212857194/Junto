/*
  USER-FACING KNOWLEDGE (EN / AR)

  This file contains implementation code but also includes the following
  end-user guidance for the in-app assistant and meeting-related interactions.
  The content below is written for users (support-focused), in both English
  and Arabic, and intentionally contains no technical details or secrets.

  ENGLISH SUMMARY (user help):
  - Chat and AI features are accessible from the meeting dashboard and the
    floating chat icon. Open the chat to ask questions about meetings.
  - Common UI elements:
    * Floating chat button: opens/closes the chat window.
    * Message input: type your question, press Enter to send, Shift+Enter for newline.
    * Send button: sends the typed message.
    * Status indicator: shows whether AI assistance is currently "Online" or "Offline".
    * History/Clear: when logged in you can view or clear your chat history from chat settings.
  - Helpful steps:
    * To ask about meeting participants: open chat and ask "Who is attending?" or similar.
    * To get meeting timeline: ask "When did the meeting start?" or "How much time left?".
  - If you encounter issues:
    * Refresh the page and re-open the chat widget.
    * Rephrase your question with simple and specific terms.
    * If a button is unresponsive, try logging out/in or contact your workspace admin.

  العربية (مساعدة المستخدم):
  - الوصول: يمكن الوصول لميزات المحادثة والذكاء من لوحة الاجتماع أو أيقونة الدردشة العائمة.
  - العناصر الأساسية:
    * زر الدردشة العائم: يفتح أو يغلق نافذة المحادثة.
    * مربع الإدخال: اكتب سؤالك واضغط Enter للإرسال، Shift+Enter لسطر جديد.
    * زر الإرسال: يرسل الرسالة.
    * حالة الاتصال: تعرض "متصل" أو "غير متصل".
    * السجل/المحو: عند تسجيل الدخول يمكنك عرض أو مسح سجل المحادثات من الإعدادات.
  - خطوات مساعدة:
    * لسؤال عن الحاضرين: افتح الدردشة واسأل "من الحاضرين؟".
    * لسؤال عن الجدول الزمني: اسأل "متى بدأ الاجتماع؟" أو "كم تبقى من الوقت؟".
  - عند مواجهة مشكلات:
    * حدّث الصفحة وأعد فتح عنصر الدردشة.
    * أعد صياغة سؤالك بطريقة بسيطة ومحددة.
    * إن لم يعمل زر، جرّب تسجيل الخروج ثم تسجيل الدخول أو تواصل مع مسؤول المساحة.

  Note: This comment is only for user guidance and contains no code-level or secret information.
*/

// server/src/services/ai/AIService.js
import RoomAiSettingsRepository from "../../infra/drizzle/repositories/RoomAiSettingsRepository.js";
import { USER_RESPONSE_TEMPLATES } from "../../utils/chatbotKnowledge.js";
import MeetingTranscriptsRepository from "../../infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import RealtimeTranslationsRepository from "../../infra/drizzle/repositories/RealtimeTranslationsRepository.js";
import MeetingActionItemsRepository from "../../infra/drizzle/repositories/MeetingActionItemsRepository.js";
import MeetingCopilotLogsRepository from "../../infra/drizzle/repositories/MeetingCopilotLogsRepository.js";
import AiTranslationsRepository from "../../infra/drizzle/repositories/AiTranslationsRepository.js";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import AiSignsRepository from "../../infra/drizzle/repositories/AiSignsRepository.js";
import { extractActionItemsFromText } from "../../utils/helpers.js";
import googleAIService from "./GoogleAIService.js";
import SignClassifierService from "./SignClassifierService.js";
import TTSService from "./TTSService.js";
import translate from "@vitalets/google-translate-api";
import { validate as isUuid } from "uuid";

export class AIService {
  constructor() {
    this.cache = new Map();
    this.activeSessions = new Map();
  }

  async initializeRoomAI(roomId, userId, features = []) {
    try {
      // التحقق من إعدادات الغرفة
      const settings = await RoomAiSettingsRepository.findByRoom(roomId);

      if (!settings) {
        // إنشاء إعدادات افتراضية
        await this.createDefaultSettings(roomId);
      }

      // تسجيل جلسة AI نشطة
      this.activeSessions.set(`${roomId}-${userId}`, {
        userId,
        roomId,
        features,
        joinedAt: new Date(),
      });

      return { success: true, message: "AI initialized" };
    } catch (error) {
      console.error("Error initializing room AI:", error);
      return { success: false, error: error.message };
    }
  }

  async createDefaultSettings(roomId) {
    const defaultSettings = {
      enabled_features: ["transcription", "translation", "copilot"],
      default_source_lang: "ar",
      default_target_lang: "en",
      auto_transcribe: true,
      auto_translate: false,
      copilot_enabled: true,
      sign_language_enabled: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await RoomAiSettingsRepository.upsertByRoom(roomId, defaultSettings);
  }

  async processTranscription(data) {
    const { roomId, userId, text, isFinal, language } = data;

    try {
      // If not final, do not persist; return partial transcript for UI only
      let transcript = null;
      if (!isFinal) {
        return {
          success: true,
          transcriptId: null,
          text,
          isFinal: false,
          speaker: await this.getSpeakerName(userId),
        };
      }

      // For final transcripts: only persist if userId is a valid UUID. If userId
      // is a socket id / guest identifier, skip DB persistence but still return the transcript object.
      if (userId && isUuid(userId)) {
        transcript = await MeetingTranscriptsRepository.create({
          room_id: roomId,
          user_id: userId,
          text: text,
          language: language,
          is_final: isFinal,
          created_at: new Date().toISOString(),
        });

        if (!transcript) throw new Error("Failed to create transcript");
      } else {
        console.log("ℹ️ Skipping DB transcript persist for non-UUID userId", {
          userId,
        });
      }

      // التحقق من الترجمات التلقائية
      const settings = await RoomAiSettingsRepository.findByRoom(roomId);

      if (settings?.auto_translate && isFinal) {
        await this.translateText({
          roomId,
          originalText: text,
          sourceLang: language,
          targetLang: settings.default_target_lang || "en",
          userId,
        });
      }

      // التحقق من استخراج المهام
      await this.extractActionItems(roomId, text, userId);

      return {
        success: true,
        transcriptId: transcript?.transcript_id || null,
        text,
        speaker: await this.getSpeakerName(userId),
      };
    } catch (error) {
      console.error("Error processing transcription:", error);
      return { success: false, error: error.message };
    }
  }

  async translateText(data) {
    const { roomId, originalText, sourceLang, targetLang, userId } = data;

    try {
      // Skip if source and target are identical
      if (
        sourceLang &&
        targetLang &&
        sourceLang.split("-")[0].toLowerCase() ===
          targetLang.split("-")[0].toLowerCase()
      ) {
        return {
          success: true,
          translationId: null,
          original: originalText,
          translated: originalText,
          sourceLang,
          targetLang,
          audioUrl: null,
        };
      }
      // normalize targetLang typos
      let target = targetLang;
      if (target === "nuull") target = "en";

      // Use @vitalets/google-translate-api for translation (reliable free option)
      let finalTranslated = null;
      try {
        const fromCode = (sourceLang || "").split("-")[0] || "auto";
        const toCode = (target || "").split("-")[0] || "en";
        const res = await translate(originalText, {
          from: fromCode || "auto",
          to: toCode,
        });
        if (res && res.text) finalTranslated = res.text;
      } catch (err) {
        console.error(
          "@vitalets/google-translate-api error:",
          err && err.message ? err.message : err,
        );
      }

      if (!finalTranslated) finalTranslated = originalText;

      // Persist translation only if userId is a UUID (authenticated user)
      let translation = null;
      if (isUuid(userId)) {
        translation = await RealtimeTranslationsRepository.create({
          room_id: roomId,
          original_text: originalText,
          translated_text: finalTranslated,
          source_lang: sourceLang,
          target_lang: targetLang,
          speaker_id: userId,
          timestamp: new Date().toISOString(),
          created_at: new Date().toISOString(),
        });
      } else {
        console.log(
          "ℹ️ Skipping realtime translation DB save for non-UUID user",
          { userId },
        );
      }

      // Optional: generate TTS audio URL (left as-is)
      const audioUrl = await this.synthesizeSpeech(finalTranslated, targetLang);

      return {
        success: true,
        translationId: translation?.translation_id || null,
        original: originalText,
        translated: finalTranslated,
        sourceLang,
        targetLang,
        audioUrl,
      };
    } catch (error) {
      console.error("Error translating text:", error);
      return { success: false, error: error.message };
    }
  }

  async callTranslationAPI(text, sourceLang, targetLang) {
    // استخدام خدمة LibreTranslate المجانية
    const response = await fetch("https://libretranslate.com/translate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        q: text,
        source: sourceLang,
        target: targetLang,
        format: "text",
      }),
    });

    if (!response.ok) {
      throw new Error(`Translation failed: ${response.status}`);
    }

    const data = await response.json();
    return data.translatedText;
  }

  async synthesizeSpeech(text, lang) {
    try {
      const url = await TTSService.synthesizeToUrl(text, lang);
      return url;
    } catch (err) {
      console.error("AIService.synthesizeSpeech error:", err?.message || err);
      return null;
    }
  }

  async extractActionItems(roomId, text, detectedBy) {
    // استخدام نماذج NLP لاكتشاف المهام
    const items = extractActionItemsFromText(text || "");

    if (items.length > 0) {
      for (const it of items) {
        await MeetingActionItemsRepository.create({
          room_id: roomId,
          ...it,
          assigned_by: detectedBy,
          created_at: new Date().toISOString(),
        });
      }

      return items;
    }

    return [];
  }

  // Uses SignClassifierService (transformers model if configured or KNN fallback)
  async classifySign(landmarks = [], { roomId = null, userId = null } = {}) {
    try {
      const res = await SignClassifierService.classify(landmarks, {
        roomId,
        userId,
      });
      return {
        word: res.word,
        confidence: res.confidence || 0,
        meta: res.meta || null,
      };
    } catch (err) {
      console.error("AIService.classifySign error:", err?.message || err);
      return { word: null, confidence: 0 };
    }
  }

  extractDueDate(text) {
    // تحليل التواريخ العربية/الإنجليزية
    const datePatterns = [
      /(الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد)/,
      /(\d{1,2})\/(\d{1,2})\/(\d{4})/,
      /(يوم) (\d{1,2})/,
    ];

    // تنفيذ بسيط - يمكن تحسينه
    return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // أسبوع من الآن
  }

  detectPriority(text) {
    if (/عاجل|مهم|فوري/.test(text)) return "high";
    if (/قريب|خلال/.test(text)) return "medium";
    return "low";
  }

  async getSpeakerName(userId) {
    const user = await AuthUsersRepository.findById(userId);
    return user?.full_name || user?.fullName || "مستخدم";
  }

  async processCopilotQuery(data) {
    const { roomId, userId, question, context } = data;

    try {
      // استخدام Hugging Face أو نموذج محلي
      const response = await this.queryAI(question, context);

      // تخزين المحادثة
      await MeetingCopilotLogsRepository.create({
        room_id: roomId,
        user_id: userId,
        query_type: this.detectQueryType(question),
        user_query: question,
        ai_response: response,
        context: context || {},
        created_at: new Date().toISOString(),
      });

      return {
        success: true,
        response,
        actionItems: await this.extractActionItems(roomId, response, userId),
      };
    } catch (error) {
      console.error("Error processing copilot query:", error);
      return {
        success: false,
        error: error.message,
        fallbackResponse: this.getFallbackResponse(question),
      };
    }
  }

  async queryAI(question, context) {
    // استخدام Hugging Face Inference API
    const apiUrl =
      "https://api-inference.huggingface.co/models/mistralai/Mistral-7B-Instruct-v0.1";

    const prompt = `
        You are a helpful meeting assistant. 
        Context: ${JSON.stringify(context)}
        Question: ${question}
        
        Provide a concise, helpful answer in Arabic.
        Answer:`;

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.HUGGING_FACE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputs: prompt,
        parameters: {
          max_new_tokens: 200,
          temperature: 0.7,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`AI API error: ${response.status}`);
    }

    const data = await response.json();
    return data[0]?.generated_text || "لم أتمكن من الإجابة على سؤالك.";
  }

  async processTranslationRequest(data) {
    const { roomId, userId, text, sourceLang, targetLang } = data;

    try {
      // استخدام خدمة الترجمة المجانية
      const translatedText = await this.translateText(
        text,
        sourceLang,
        targetLang,
      );

      // حفظ في قاعدة البيانات عبر المستودع
      const translation = await AiTranslationsRepository.create({
        room_id: roomId,
        user_id: userId,
        source_lang: sourceLang,
        target_lang: targetLang,
        original_text: text,
        translated_text: translatedText,
        is_realtime: true,
        translation_quality: 0.8,
        created_at: new Date().toISOString(),
      });

      if (!translation) throw new Error("Failed to create translation");

      return {
        success: true,
        translationId: translation.translation_id,
        originalText: text,
        translatedText,
        sourceLang,
        targetLang,
        timestamp: new Date(),
      };
    } catch (error) {
      console.error("Error processing translation:", error);
      return {
        success: false,
        error: error.message,
        translatedText: text,
      };
    }
  }

  async translateText(text, sourceLang, targetLang) {
    if (sourceLang === targetLang) return text;

    try {
      // استخدام LibreTranslate API المجاني
      const response = await fetch("https://libretranslate.com/translate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          q: text,
          source: sourceLang,
          target: targetLang,
          format: "text",
        }),
      });

      if (response.ok) {
        const data = await response.json();
        return data.translatedText;
      } else {
        throw new Error("LibreTranslate failed");
      }
    } catch (error) {
      console.warn("LibreTranslate failed, trying Google Translate:", error);

      // استخدام Google Translate API المجاني
      try {
        const googleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(
          text,
        )}`;
        const response = await fetch(googleUrl);

        if (response.ok) {
          const data = await response.json();
          return data[0].map((item) => item[0]).join("");
        } else {
          throw new Error("Google Translate failed");
        }
      } catch (googleError) {
        console.error("All translation services failed:", googleError);
        return text; // إرجاع النص الأصلي
      }
    }
  }

  detectQueryType(question) {
    const normalized = question.toLowerCase();

    if (/وقت|زمن|كم/.test(normalized)) return "time";
    if (/مشارك|من/.test(normalized)) return "participants";
    if (/جدول|أعمال/.test(normalized)) return "agenda";
    if (/متى|موعد/.test(normalized)) return "schedule";
    if (/مهمة|عمل/.test(normalized)) return "task";

    return "general";
  }

  getFallbackResponse(question) {
    return "أنا هنا لمساعدتك. يمكنك سؤالي عن وقت الاجتماع، المشاركين، جدول الأعمال، أو أي شيء آخر.";
  }

  async cleanupRoomAI(roomId) {
    // تنظيف الجلسات النشطة
    for (const [key, session] of this.activeSessions.entries()) {
      if (session.roomId === roomId) {
        this.activeSessions.delete(key);
      }
    }

    // تحديث الإحصائيات
    await this.updateAIStats(roomId);
  }

  async updateAIStats(roomId) {
    // تحديث إحصائيات استخدام AI
    const transcripts = await MeetingTranscriptsRepository.findByRoom(roomId, {
      page: 1,
      limit: 1000,
    });
    const translations = await RealtimeTranslationsRepository.findByRoom(
      roomId,
      { page: 1, limit: 1000 },
    );
    const copilotLogs = await MeetingCopilotLogsRepository.findByRoom(roomId, {
      page: 1,
      limit: 1000,
    });

    // يمكن حفظ الإحصائيات في جدول منفصل
    console.log(`AI Stats for room ${roomId}:`, {
      transcripts: transcripts?.length || 0,
      translations: translations?.length || 0,
      copilotQueries: copilotLogs?.length || 0,
    });
  }
}
