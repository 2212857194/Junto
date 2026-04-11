import { AIOrchestratorService } from "../../services/ai/AIOrchestratorService.js";
import { TranslationService } from "../../services/ai/TranslationService.js";
import { TranscriptionService } from "../../services/ai/TranscriptionService.js";
import { CopilotService } from "../../services/ai/CopilotService.js";
import RoomAiSettingsRepository from "../../infra/drizzle/repositories/RoomAiSettingsRepository.js";
import summarizerService from "../../services/ai/summarizerService.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";
import AiTranslationsRepository from "../../infra/drizzle/repositories/AiTranslationsRepository.js";
import MeetingTranscriptsRepository from "../../infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import MeetingActionItemsRepository from "../../infra/drizzle/repositories/MeetingActionItemsRepository.js";
import MeetingCopilotLogsRepository from "../../infra/drizzle/repositories/MeetingCopilotLogsRepository.js";
import UserAiPreferencesRepository from "../../infra/drizzle/repositories/UserAiPreferencesRepository.js";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import RoomParticipantsRepository from "../../infra/drizzle/repositories/RoomParticipantsRepository.js";
import AiSummariesRepository from "../../infra/drizzle/repositories/AiSummariesRepository.js";

export class AIController {
  constructor() {
    this.aiOrchestrator = new AIOrchestratorService();
    this.translationService = new TranslationService();
    this.transcriptionService = new TranscriptionService();
    this.copilotService = new CopilotService();
  }

  // تفعيل ميزات الذكاء الاصطناعي للغرفة
  async enableAIRoom(req, res) {
    try {
      const { roomId, userId, features } = req.body;

      if (!roomId || !userId) {
        return res.status(400).json({
          error: "معرف الغرفة والمستخدم مطلوب",
        });
      }

      // التحقق من صلاحيات المستخدم
      const room = await RoomsRepository.findById(roomId);

      if (!room) {
        return res.status(404).json({ error: "الغرفة غير موجودة" });
      }

      if (!room.enable_ai_features) {
        return res.status(403).json({
          error: "ميزات الذكاء الاصطناعي معطلة في هذه الغرفة",
        });
      }

      // حفظ إعدادات الذكاء الاصطناعي
      const aiSettings = await RoomAiSettingsRepository.upsertByRoom(roomId, {
        enabled_features: features || [
          "translation",
          "transcription",
          "copilot",
        ],
        auto_transcribe: true,
        translation_enabled: true,
        summary_enabled: true,
        updated_at: new Date().toISOString(),
      });

      if (!aiSettings) {
        console.error("❌ خطأ في حفظ إعدادات الذكاء");
      }

      // تسجيل النشاط
      await AuditLogsRepository.create({
        user_id: userId,
        action_type: "ai_features_enabled",
        resource_type: "room",
        resource_id: roomId,
        action_details: { features },
        ip_address: req.ip,
        user_agent: req.get("user-agent"),
      });

      res.json({
        success: true,
        message: "تم تفعيل ميزات الذكاء الاصطناعي",
        features: features || ["translation", "transcription", "copilot"],
      });
    } catch (error) {
      console.error("❌ خطأ في تفعيل الذكاء الاصطناعي:", error);
      res.status(500).json({ error: "خطأ في الخادم" });
    }
  }

  // الترجمة
  async translate(req, res) {
    try {
      const { text, sourceLang, targetLang, roomId, userId } = req.body;

      if (!text || !sourceLang || !targetLang) {
        return res.status(400).json({
          error: "النص ولغتي المصدر والهدف مطلوبة",
        });
      }

      // استخدام خدمة الترجمة المجانية
      let translatedText = await this.translationService.translate(
        text,
        sourceLang,
        targetLang,
      );
      // normalize: translationService may return an object { translatedText }
      if (translatedText && typeof translatedText === "object") {
        translatedText =
          translatedText.translatedText ||
          translatedText.translated_text ||
          JSON.stringify(translatedText);
      }

      // حفظ الترجمة في قاعدة البيانات
      const translation = await AiTranslationsRepository.create({
        room_id: roomId,
        user_id: userId,
        source_lang: sourceLang,
        target_lang: targetLang,
        original_text: text,
        translated_text: translatedText,
        is_auto_generated: true,
        translation_quality: 0.8,
      });

      if (!translation) {
        console.error("❌ خطأ في حفظ الترجمة");
      }

      res.json({
        success: true,
        translatedText,
        sourceLang,
        targetLang,
      });
    } catch (error) {
      console.error("❌ خطأ في الترجمة:", error);
      res.status(500).json({
        success: false,
        error: "فشل الترجمة",
        translatedText: text, // إرجاع النص الأصلي في حالة الخطأ
      });
    }
  }

  // تفعيل الترجمة
  async enableTranslation(req, res) {
    try {
      const { roomId, userId, settings } = req.body;

      if (!roomId || !userId) {
        return res.status(400).json({
          error: "معرف الغرفة والمستخدم مطلوبان",
        });
      }

      const result = await UserAiPreferencesRepository.upsertByUserAndRoom(
        userId,
        roomId,
        {
          translation_settings: settings,
          updated_at: new Date().toISOString(),
        },
      );

      if (!result) throw new Error("Failed to upsert user AI preferences");

      res.json({
        success: true,
        message: "تم تفعيل الترجمة",
        settings,
      });
    } catch (error) {
      console.error("❌ خطأ في تفعيل الترجمة:", error);
      res.status(500).json({ error: "خطأ في الخادم" });
    }
  }

  // إيقاف الترجمة
  async disableTranslation(req, res) {
    try {
      const { roomId, userId } = req.body;

      if (!roomId || !userId) {
        return res.status(400).json({
          error: "معرف الغرفة والمستخدم مطلوبان",
        });
      }

      const res = await UserAiPreferencesRepository.upsertByUserAndRoom(
        userId,
        roomId,
        {
          translation_settings: null,
          updated_at: new Date().toISOString(),
        },
      );

      if (!res) throw new Error("Failed to disable translation");

      res.json({
        success: true,
        message: "تم إيقاف الترجمة",
      });
    } catch (error) {
      console.error("❌ خطأ في إيقاف الترجمة:", error);
      res.status(500).json({ error: "خطأ في الخادم" });
    }
  }

  // ترجمة نص
  async translateText(req, res) {
    try {
      const { text, sourceLang, targetLang, roomId, userId } = req.body;

      if (!text || !sourceLang || !targetLang) {
        return res.status(400).json({
          error: "النص ولغتي المصدر والهدف مطلوبة",
        });
      }

      // استخدام خدمة الترجمة المجانية
      let translatedText;

      if (sourceLang === targetLang) {
        translatedText = text;
      } else {
        // استخدام LibreTranslate
        try {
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
            translatedText = data.translatedText;
          } else {
            throw new Error("LibreTranslate failed");
          }
        } catch (error) {
          console.warn("⚠️ LibreTranslate failed, trying Google Translate");

          // Fallback to Google Translate
          const googleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(
            text,
          )}`;
          const googleResponse = await fetch(googleUrl);

          if (googleResponse.ok) {
            const data = await googleResponse.json();
            translatedText = data[0].map((item) => item[0]).join("");
          } else {
            throw new Error("All translation services failed");
          }
        }
      }

      // حفظ الترجمة في قاعدة البيانات
      if (roomId && userId) {
        await AiTranslationsRepository.create({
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
      }

      res.json({
        success: true,
        translatedText,
        sourceLang,
        targetLang,
        confidence: 0.8,
      });
    } catch (error) {
      console.error("❌ خطأ في الترجمة:", error);
      res.status(500).json({
        success: false,
        error: "فشل الترجمة",
        translatedText: text, // إرجاع النص الأصلي في حالة الخطأ
      });
    }
  }

  // حفظ إعدادات الترجمة للمستخدم
  async saveTranslationSettings(req, res) {
    try {
      const { roomId, userId, settings } = req.body;
      if (!roomId) {
        return res.status(400).json({ error: "معرف الغرفة مطلوب" });
      }

      // If userId provided, save per-user preferences; otherwise save room-level defaults
      if (userId) {
        // التحقق من وجود المستخدم في قاعدة البيانات
        const user = await AuthUsersRepository.findById(userId);
        if (!user) {
          return res.status(404).json({ error: "المستخدم غير موجود" });
        }

        // التحقق من وجود الغرفة
        const room = await RoomsRepository.findById(roomId);
        if (!room) {
          return res.status(404).json({ error: "الغرفة غير موجودة" });
        }

        const dataObj = await UserAiPreferencesRepository.upsertByUserAndRoom(
          userId,
          roomId,
          {
            translation_settings: settings,
            updated_at: new Date().toISOString(),
          },
        );

        if (!dataObj) {
          console.error("❌ خطأ في حفظ إعدادات الترجمة");
          return res.status(500).json({ error: "فشل في حفظ الإعدادات" });
        }

        return res.json({
          success: true,
          message: "تم حفظ إعدادات الترجمة",
          settings: dataObj.translation_settings,
        });
      }

      // No userId: persist as room-level AI settings (fallback)
      try {
        const saved = await RoomAiSettingsRepository.upsertByRoom(roomId, {
          translation_settings: settings,
          updated_at: new Date(),
        });
        return res.json({
          success: true,
          message: "تم حفظ إعدادات الترجمة (غرفة)",
          settings: saved.translation_settings || settings,
        });
      } catch (e) {
        console.error("❌ Failed to save room-level translation settings:", e);
        return res.status(500).json({ error: "فشل في حفظ إعدادات الغرفة" });
      }
    } catch (error) {
      console.error("❌ خطأ في حفظ إعدادات الترجمة:", error);
      res.status(500).json({ error: "خطأ في الخادم" });
    }
  }

  // جلب إعدادات الترجمة للمستخدم
  async getTranslationSettings(req, res) {
    try {
      const { roomId, userId } = req.params;

      if (!roomId || !userId) {
        return res.status(400).json({
          error: "معرف الغرفة والمستخدم مطلوبان",
        });
      }

      // use repository to fetch user AI preferences
      const prefs = await UserAiPreferencesRepository.findSettings(
        userId,
        roomId,
      );
      if (!prefs) {
        // return default settings when none exist
        return res.json({
          success: true,
          settings: {
            sourceLang: "auto",
            targetLang: "ar",
            displayMode: "both",
            outputMode: "personal",
            dualSubtitles: true,
            autoDetect: true,
            volume: 0.8,
            speed: 1.0,
            voice: null,
          },
          exists: false,
        });
      }

      res.json({
        success: true,
        settings: prefs.translation_settings,
        exists: true,
      });
    } catch (error) {
      console.error("❌ خطأ في جلب إعدادات الترجمة:", error);
      res.status(500).json({ error: "خطأ في الخادم" });
    }
  }

  // حفظ النصوص المفرغة
  async saveTranscript(req, res) {
    try {
      const { roomId, userId, text, speaker, isFinal, language } = req.body;

      if (!text || !roomId) {
        return res.status(400).json({
          error: "النص ومعرف الغرفة مطلوبان",
        });
      }

      // persist transcript via repository
      const transcript = await MeetingTranscriptsRepository.create({
        room_id: roomId,
        user_id: userId,
        speaker_name: speaker || "مجهول",
        text: text,
        language: language || "ar",
        is_final: isFinal || false,
        confidence: 0.9,
        created_at: new Date().toISOString(),
      });

      if (!transcript) {
        console.error("❌ خطأ في حفظ النص: repository returned null");
        return res.status(500).json({ error: "فشل في حفظ النص" });
      }

      // إذا كان النص نهائي، تحليله (analysis persists action items/logs via repositories)
      if (isFinal) {
        this.analyzeTranscript(text, roomId, userId, speaker);
      }

      res.json({
        success: true,
        transcriptId: transcript.transcript_id,
        message: "تم حفظ النص بنجاح",
      });
    } catch (error) {
      console.error("❌ خطأ في حفظ النص:", error);
      res.status(500).json({ error: "خطأ في الخادم" });
    }
  }

  // تحليل النص لاكتشاف المهام
  async analyzeTranscript(text, roomId, userId, speaker) {
    try {
      const analysis = await this.copilotService.analyzeText(text);

      if (analysis.actionItems.length > 0) {
        // حفظ المهام المكتشفة عبر المستودع
        for (const item of analysis.actionItems) {
          await MeetingActionItemsRepository.create({
            room_id: roomId,
            task_text: item.task,
            assigned_to: userId, // TODO: map correct assignee if available
            assigned_by: userId,
            status: "pending",
            priority: "medium",
            created_at: new Date().toISOString(),
          });
        }

        // NOTE: Emitting socket events requires access to io; this method currently
        // does not receive req/io. Emission should be handled by caller if needed.
      }

      if (analysis.questions.length > 0) {
        // تتبع الأسئلة
        for (const question of analysis.questions) {
          await MeetingCopilotLogsRepository.create({
            room_id: roomId,
            user_id: userId,
            query_type: "question_detected",
            user_query: question,
            ai_response: null,
            context: { speaker, timestamp: Date.now() },
            created_at: new Date().toISOString(),
          });
        }
      }
    } catch (error) {
      console.error("❌ خطأ في تحليل النص:", error);
    }
  }

  // استعلام المساعد الشخصي
  async queryCopilot(req, res) {
    try {
      const { roomId, userId, query, context } = req.body;

      if (!query || !roomId || !userId) {
        return res.status(400).json({
          error: "الاستعلام ومعرف الغرفة والمستخدم مطلوبة",
        });
      }

      // جلب سياق الاجتماع
      const meetingContext = await this.getMeetingContext(roomId);

      // توليد الرد
      const response = await this.copilotService.generateResponse(query, {
        ...context,
        meetingContext,
      });

      // حفظ التفاعل
      try {
        await MeetingCopilotLogsRepository.create({
          room_id: roomId,
          user_id: userId,
          query_type: "user_query",
          user_query: query,
          ai_response: response,
          context: context,
          is_private: true,
          created_at: new Date().toISOString(),
        });
      } catch (logError) {
        console.error("❌ خطأ في حفظ سجل المساعد:", logError);
      }

      res.json({
        success: true,
        response,
        timestamp: Date.now(),
      });
    } catch (error) {
      console.error("❌ خطأ في المساعد:", error);
      res.status(500).json({
        success: false,
        error: "فشل في معالجة الاستعلام",
        response: "عذراً، حدث خطأ في المعالجة. يرجى المحاولة مرة أخرى.",
      });
    }
  }

  async getMeetingContext(roomId) {
    try {
      // use repositories to assemble meeting context
      const room = await RoomsRepository.findById(roomId);
      const participants =
        await RoomParticipantsRepository.findByRoomId(roomId);
      let recentTranscripts = await MeetingTranscriptsRepository.findByRoom(
        roomId,
        {
          limit: 10,
        },
      );
      // ensure ordering: newest first
      recentTranscripts = (recentTranscripts || []).sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at),
      );
      const actionItems = await MeetingActionItemsRepository.findByRoom(
        roomId,
        { where: { status: "pending" } },
      );

      return {
        room,
        participants: participants || [],
        recentTranscripts: recentTranscripts || [],
        actionItems: actionItems || [],
      };
    } catch (error) {
      console.error("❌ خطأ في جلب سياق الاجتماع:", error);
      return {};
    }
  }

  // توليد ملخص للاجتماع
  async generateSummary(req, res) {
    try {
      const { roomId, userId, detailLevel = "normal" } = req.body;

      if (!roomId) {
        return res.status(400).json({ error: "معرف الغرفة مطلوب" });
      }

      // جمع البيانات للتحليل
      const transcripts = await this.getRoomTranscripts(roomId);
      const actionItems = await this.getActionItems(roomId);
      const participants = await this.getParticipants(roomId);

      if (transcripts.length === 0) {
        return res.status(404).json({
          error: "لا توجد نصوص للتحليل",
        });
      }

      // توليد الملخص عبر SummarizerService (جمّاع النصوص محفوظة في DB)
      const gen = await summarizerService.generateSummary(roomId, {
        detail_level: detailLevel,
      });

      const summaryText =
        gen && (gen.summary || gen.summaryText || gen.summary?.text || null);

      // حفظ الملخص عبر المستودع
      const savedSummary = await AiSummariesRepository.create({
        room_id: roomId,
        summary_text: summaryText || "",
        detail_level: detailLevel,
        summary_type: "meeting_summary",
        decisions_made: gen?.actionItems?.decisions || gen?.decisions || [],
        tasks_assigned: actionItems,
        questions_raised: gen?.actionItems?.questions || [],
        action_items: gen?.actionItems?.tasks || [],
        key_topics: gen?.topics || [],
        participants_summary: participants,
        created_at: new Date(),
      });

      if (!savedSummary) {
        console.error("❌ خطأ في حفظ الملخص: repository returned null");
        return res.status(500).json({ error: "فشل في حفظ الملخص" });
      }

      res.json({
        success: true,
        summary: savedSummary,
        message: "تم توليد الملخص بنجاح",
      });
    } catch (error) {
      console.error("❌ خطأ في توليد الملخص:", error);
      res.status(500).json({ error: "خطأ في توليد الملخص" });
    }
  }

  async getRoomTranscripts(roomId) {
    const data = await MeetingTranscriptsRepository.findByRoom(roomId, {
      limit: 1000,
      where: { is_final: true },
    });
    // ensure ascending order by created_at
    return (data || []).sort(
      (a, b) => new Date(a.created_at) - new Date(b.created_at),
    );
  }

  async getActionItems(roomId) {
    const data = await MeetingActionItemsRepository.findByRoom(roomId, {
      limit: 1000,
    });
    return data || [];
  }

  async getParticipants(roomId) {
    const data = await RoomParticipantsRepository.findByRoomId(roomId, {
      limit: 1000,
    });
    // order by join_time ascending
    return (data || []).sort(
      (a, b) => new Date(a.join_time) - new Date(b.join_time),
    );
  }

  // إحصائيات استخدام الذكاء الاصطناعي
  async getAIStats(req, res) {
    try {
      const { roomId } = req.params;

      if (!roomId) {
        return res.status(400).json({ error: "معرف الغرفة مطلوب" });
      }

      // Use repository methods (Drizzle) for counts
      const translationsCount =
        await AiTranslationsRepository.countByRoom(roomId);

      const transcriptsCount = await MeetingTranscriptsRepository.countByRoom(
        roomId,
        { is_final: true },
      );

      const copilotCount =
        await MeetingCopilotLogsRepository.countByRoom(roomId);

      const actionItemsCount =
        await MeetingActionItemsRepository.countByRoom(roomId);

      res.json({
        success: true,
        stats: {
          translations: translationsCount || 0,
          transcripts: transcriptsCount || 0,
          copilotQueries: copilotCount || 0,
          actionItems: actionItemsCount || 0,
          summaryGenerated: await this.checkSummaryExists(roomId),
        },
      });
    } catch (error) {
      console.error("❌ خطأ في جلب الإحصائيات:", error);
      res.status(500).json({ error: "خطأ في الخادم" });
    }
  }

  async checkSummaryExists(roomId) {
    // Use repository to check for existing ai summary
    return await AiSummariesRepository.existsByRoom(roomId);
  }
}
