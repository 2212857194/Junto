import express from "express";
import { AIController } from "../../controllers/ai/aiController.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import RoomAiSettingsRepository from "../../infra/drizzle/repositories/RoomAiSettingsRepository.js";
import UserAiPreferencesRepository from "../../infra/drizzle/repositories/UserAiPreferencesRepository.js";
import AiTranslationsRepository from "../../infra/drizzle/repositories/AiTranslationsRepository.js";
import RoomRecordingsRepository from "../../infra/drizzle/repositories/RoomRecordingsRepository.js";

const router = express.Router();
const aiController = new AIController();

// Signs management endpoints (admin)
router.get("/signs/:roomId?", async (req, res) => {
  try {
    const { roomId } = req.params;
    const limit = Number(req.query.limit || 200);
    const examples = await (
      await import("../../infra/drizzle/repositories/AiSignsRepository.js")
    ).default.findByRoom(roomId, { limit });
    res.json({ success: true, signs: examples || [] });
  } catch (error) {
    console.error("Error fetching signs:", error);
    res.status(500).json({ success: false, error: "server_error" });
  }
});

router.post("/signs", async (req, res) => {
  try {
    const payload = req.body || {};
    // expected: { room_id, sign_label, dialect, landmarks }
    const AiSignsRepository = (
      await import("../../infra/drizzle/repositories/AiSignsRepository.js")
    ).default;
    const created = await AiSignsRepository.create({
      room_id: payload.room_id || null,
      sign_label: payload.sign_label || null,
      dialect: payload.dialect || null,
      landmarks: payload.landmarks ? JSON.stringify(payload.landmarks) : null,
      landmarks_flattened: payload.landmarks_flattened || null,
      created_at: new Date().toISOString(),
    });
    res.json({ success: true, sign: created });
  } catch (error) {
    console.error("Error creating sign mapping:", error);
    res.status(500).json({ success: false, error: "server_error" });
  }
});

router.delete("/signs/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const AiSignsRepository = (
      await import("../../infra/drizzle/repositories/AiSignsRepository.js")
    ).default;
    await AiSignsRepository.deleteById(id);
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting sign mapping:", error);
    res.status(500).json({ success: false, error: "server_error" });
  }
});

// تفعيل/إيقاف ميزات الذكاء الاصطناعي
router.post("/enable", (req, res) => aiController.enableAIRoom(req, res));
router.post("/disable", (req, res) => aiController.disableRoom(req, res));

// الترجمة
router.post("/translate", (req, res) => aiController.translate(req, res));

// النصوص المفرغة
router.post("/transcript", (req, res) => aiController.saveTranscript(req, res));

// المساعد الشخصي
router.post("/copilot/query", (req, res) =>
  aiController.queryCopilot(req, res)
);
router.post("/copilot/summary", (req, res) =>
  aiController.generateSummary(req, res)
);

// الإحصائيات
router.get("/stats/:roomId", (req, res) => aiController.getAIStats(req, res));

// الحالة
router.get("/status/:roomId", async (req, res) => {
  try {
    const { roomId } = req.params;

    const room = await RoomsRepository.findById(roomId);
    const settings = await RoomAiSettingsRepository.findByRoom(roomId);

    res.json({
      success: true,
      aiEnabled: room?.enable_ai_features || false,
      currentStatus: room?.current_ai_status || "disabled",
      enabledFeatures: settings?.enabled_features || [],
    });
  } catch (error) {
    console.error("❌ خطأ في جلب حالة الذكاء:", error);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// حالة الترجمة
router.get("/translation/status/:roomId/:userId", async (req, res) => {
  try {
    const { roomId, userId } = req.params;

    const preferences = await UserAiPreferencesRepository.findSettings(
      userId,
      roomId
    );

    const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const recentCount = await AiTranslationsRepository.countRecentByRoomAndUser(
      roomId,
      userId,
      sinceIso
    );

    res.json({
      success: true,
      translationEnabled: !!preferences?.translation_settings,
      settings: preferences?.translation_settings || null,
      recentTranslations: Number(recentCount) || 0,
    });
  } catch (error) {
    console.error("❌ خطأ في جلب حالة الترجمة:", error);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// جلب سجل الترجمة
router.get("/translation/history/:roomId/:userId", async (req, res) => {
  try {
    const { roomId, userId } = req.params;
    const { limit = 50, offset = 0 } = req.query;

    const translations = await AiTranslationsRepository.findByRoomAndUser(
      roomId,
      userId,
      { limit: Number(limit), offset: Number(offset) }
    );

    res.json({
      success: true,
      translations: translations || [],
      total: translations?.length || 0,
    });
  } catch (error) {
    console.error("❌ خطأ في جلب سجل الترجمة:", error);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// إعدادات الترجمة
router.post("/translation/settings", (req, res) =>
  aiController.saveTranslationSettings(req, res)
);
router.get("/translation/settings/:roomId/:userId", (req, res) =>
  aiController.getTranslationSettings(req, res)
);

// رفع تسجيلات الاجتماع (Host only) - يستخدم multer للملفات في الذاكرة
import upload from "../../middleware/upload.js";
import tebiStorageService from "../../services/tebiStorageService.js";

router.post(
  "/recordings/upload",
  upload.single("recording"),
  async (req, res) => {
    try {
      const { roomId, userId, timestamp } = req.body;
      const file = req.file;
      if (!file)
        return res
          .status(400)
          .json({ success: false, error: "No file uploaded" });

      const url = await tebiStorageService.uploadFileFromData({
        buffer: file.buffer,
        name: file.originalname,
        type: file.mimetype,
        folder: "recordings",
      });

      // Log to recordings table using repository
      try {
        await RoomRecordingsRepository.create({
          room_id: roomId,
          file_url: url,
          size_bytes: file.size,
          processing_status: "completed",
        });
      } catch (dbErr) {
        console.warn("Failed to write recording metadata to DB:", dbErr);
      }

      res.json({ success: true, url });
    } catch (error) {
      console.error("Error uploading recording:", error);
      res.status(500).json({ success: false, error: "upload_failed" });
    }
  }
);

export default router;
