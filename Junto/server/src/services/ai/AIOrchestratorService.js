// خدمة تنسيق ميزات الذكاء الاصطناعي في الخادم
import { TranslationService } from "./TranslationService.js";
import { TranscriptionService } from "./TranscriptionService.js";
import { CopilotService } from "./CopilotService.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import UserAiPreferencesRepository from "../../infra/drizzle/repositories/UserAiPreferencesRepository.js";
import AiTranslationsRepository from "../../infra/drizzle/repositories/AiTranslationsRepository.js";
import MeetingTranscriptsRepository from "../../infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import MeetingActionItemsRepository from "../../infra/drizzle/repositories/MeetingActionItemsRepository.js";
import MeetingCopilotLogsRepository from "../../infra/drizzle/repositories/MeetingCopilotLogsRepository.js";
import RoomParticipantsRepository from "../../infra/drizzle/repositories/RoomParticipantsRepository.js";

export class AIOrchestratorService {
  constructor() {
    this.translationService = new TranslationService();
    this.transcriptionService = new TranscriptionService();
    this.copilotService = new CopilotService();
    this.activeRooms = new Map(); // تتبع الغرف النشطة
  }

  async enableRoom(roomId, userId, features = []) {
    try {
      // التحقق من إعدادات الغرفة
      const room = await RoomsRepository.findById(roomId);

      if (!room || !room.enable_ai_features) {
        throw new Error("ميزات الذكاء الاصطناعي معطلة في هذه الغرفة");
      }

      // حفظ إعدادات المستخدم عبر المستودع
      await UserAiPreferencesRepository.upsertByUserAndRoom(userId, roomId, {
        enabled_features: features,
        language_preference: "ar",
        auto_detect: true,
        created_at: new Date().toISOString(),
      });

      // تسجيل تفعيل الغرفة
      this.activeRooms.set(roomId, {
        enabledFeatures: features,
        participants: new Set([userId]),
        startTime: Date.now(),
      });

      // إعداد خدمات الذكاء الاصطناعي
      await this.setupAIServices(roomId, features);

      console.log(`✅ تم تفعيل الذكاء الاصطناعي في الغرفة ${roomId}`);
      return true;
    } catch (error) {
      console.error(`❌ فشل تفعيل الذكاء الاصطناعي للغرفة ${roomId}:`, error);
      throw error;
    }
  }

  async disableRoom(roomId) {
    try {
      // إيقاف جميع الخدمات
      await this.cleanupAIServices(roomId);

      // تحديث قاعدة البيانات عبر المستودع
      await RoomsRepository.update(roomId, {
        current_ai_status: "disabled",
        ai_disabled_at: new Date().toISOString(),
      });

      // إزالة من الذاكرة النشطة
      this.activeRooms.delete(roomId);

      console.log(`✅ تم إيقاف الذكاء الاصطناعي في الغرفة ${roomId}`);
      return true;
    } catch (error) {
      console.error(`❌ فشل إيقاف الذكاء الاصطناعي للغرفة ${roomId}:`, error);
      throw error;
    }
  }

  async setupAIServices(roomId, features) {
    const services = [];

    if (features.includes("translation")) {
      services.push(this.translationService.initialize(roomId));
    }

    if (features.includes("transcription")) {
      services.push(this.transcriptionService.initialize(roomId));
    }

    if (features.includes("copilot")) {
      services.push(this.copilotService.initialize(roomId));
    }

    await Promise.all(services);
  }

  async cleanupAIServices(roomId) {
    await this.translationService.cleanup(roomId);
    await this.transcriptionService.cleanup(roomId);
    await this.copilotService.cleanup(roomId);
  }

  async handleTranslationRequest(data) {
    const { roomId, text, sourceLang, targetLang, userId } = data;

    try {
      // التحقق من أن الغرفة نشطة
      if (!this.activeRooms.has(roomId)) {
        throw new Error("الغرفة غير نشطة");
      }

      // الترجمة
      const translatedText = await this.translationService.translate(
        text,
        sourceLang,
        targetLang
      );

      // حفظ في قاعدة البيانات عبر المستودع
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

      return {
        success: true,
        originalText: text,
        translatedText,
        sourceLang,
        targetLang,
        timestamp: Date.now(),
      };
    } catch (error) {
      console.error("❌ خطأ في معالجة الترجمة:", error);
      return {
        success: false,
        error: error.message,
        translatedText: text, // إرجاع النص الأصلي
      };
    }
  }

  async handleTranscription(data) {
    const { roomId, text, speaker, userId, isFinal } = data;

    try {
      // حفظ النص عبر المستودع
      const transcript = await MeetingTranscriptsRepository.create({
        room_id: roomId,
        user_id: userId,
        speaker_name: speaker,
        text: text,
        language: "ar",
        is_final: isFinal,
        confidence: 0.9,
        created_at: new Date().toISOString(),
      });

      // إذا كان النص نهائي، تحليله
      if (isFinal) {
        await this.analyzeTranscript(text, roomId, userId, speaker);
      }

      return {
        success: true,
        transcriptId: transcript.transcript_id,
        text,
        speaker,
        isFinal,
        timestamp: Date.now(),
      };
    } catch (error) {
      console.error("❌ خطأ في معالجة النص:", error);
      return { success: false, error: error.message };
    }
  }

  async analyzeTranscript(text, roomId, userId, speaker) {
    try {
      // تحليل النص لاكتشاف المهام
      const analysis = await this.copilotService.analyzeText(text);

      if (analysis.actionItems.length > 0) {
        // حفظ المهام
        for (const item of analysis.actionItems) {
          await MeetingActionItemsRepository.create({
            room_id: roomId,
            task_text: item.task,
            assigned_to: userId,
            assigned_by: userId,
            status: "pending",
            priority: "medium",
            created_at: new Date().toISOString(),
          });
        }
      }

      // اكتشاف الأسئلة
      if (text.includes("؟") || text.includes("?")) {
        await MeetingCopilotLogsRepository.create({
          room_id: roomId,
          user_id: userId,
          query_type: "question_detected",
          user_query: text,
          ai_response: null,
          context: { speaker, type: "transcript" },
          created_at: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error("❌ خطأ في تحليل النص:", error);
    }
  }

  async handleCopilotQuery(data) {
    const { roomId, userId, query, context } = data;

    try {
      // جلب سياق الاجتماع
      const meetingContext = await this.getMeetingContext(roomId);

      // توليد الرد
      const response = await this.copilotService.generateResponse(query, {
        ...context,
        meetingContext,
      });

      // حفظ التفاعل عبر المستودع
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

      return {
        success: true,
        response,
        timestamp: Date.now(),
      };
    } catch (error) {
      console.error("❌ خطأ في معالجة استعلام المساعد:", error);
      return {
        success: false,
        error: error.message,
        response: "عذراً، حدث خطأ في المعالجة.",
      };
    }
  }

  async getMeetingContext(roomId) {
    try {
      // جلب معلومات الغرفة
      const room = await RoomsRepository.findById(roomId);

      // جلب المشاركين
      const participants = await RoomParticipantsRepository.findByRoomId(
        roomId,
        {
          where: { is_active: true },
          limit: 100,
        }
      );

      // جلب النصوص الحديثة
      const recentTranscripts = await MeetingTranscriptsRepository.findByRoom(
        roomId,
        {
          limit: 5,
          page: 1,
          where: {},
        }
      );

      // جلب المهام
      const actionItems = await MeetingActionItemsRepository.findByRoom(
        roomId,
        {
          where: { status: "pending" },
          limit: 50,
        }
      );

      return {
        roomTitle: room?.title || "اجتماع",
        participants: participants?.map((p) => p.display_name) || [],
        recentTranscripts: recentTranscripts || [],
        actionItems: actionItems || [],
      };
    } catch (error) {
      console.error("❌ خطأ في جلب سياق الاجتماع:", error);
      return {};
    }
  }

  async addParticipant(roomId, userId) {
    const room = this.activeRooms.get(roomId);
    if (room) {
      room.participants.add(userId);
    }
  }

  async removeParticipant(roomId, userId) {
    const room = this.activeRooms.get(roomId);
    if (room) {
      room.participants.delete(userId);

      // إذا لم يعد هناك مشاركين، إيقاف الخدمات
      if (room.participants.size === 0) {
        setTimeout(() => this.disableRoom(roomId), 300000); // 5 دقائق
      }
    }
  }

  async getRoomStatus(roomId) {
    const room = this.activeRooms.get(roomId);
    if (!room) {
      return { active: false };
    }

    return {
      active: true,
      enabledFeatures: Array.from(room.enabledFeatures),
      participantCount: room.participants.size,
      duration: Date.now() - room.startTime,
    };
  }

  async handlePrivateTranscription(data) {
    const { roomId, userId, text, speaker, isFinal } = data;

    try {
      // التحقق من أن الغرفة نشطة
      if (!this.activeRooms.has(roomId)) {
        throw new Error("الغرفة غير نشطة");
      }

      // حفظ في قاعدة البيانات كمحاولة خاصة عبر المستودع
      const transcript = await MeetingTranscriptsRepository.create({
        room_id: roomId,
        user_id: userId,
        speaker_name: speaker,
        text: text,
        language: "ar",
        is_final: isFinal,
        is_private: true, // إضافة عمود جديد
        confidence: 0.9,
        created_at: new Date().toISOString(),
      });

      // إرجاع البيانات فقط للمستخدم نفسه
      return {
        success: true,
        transcriptId: transcript.transcript_id,
        isPrivate: true,
        timestamp: Date.now(),
      };
    } catch (error) {
      console.error("❌ خطأ في معالجة النص الخاص:", error);
      return { success: false, error: error.message };
    }
  }
}
