import express from "express";
import chatbotController from "../controllers/chatbotController.js";
import requireAuth from "../middleware/auth/requireAuth.js";

const router = express.Router();

// كل المستخدمين يمكنهم استخدام chatbot
router.post("/chat", chatbotController.handleMessage);

// المستخدمون المسجلون فقط يمكنهم رؤية السجل
router.get("/history", requireAuth, chatbotController.getConversationHistory);
router.delete("/history", requireAuth, chatbotController.clearHistory);

// معلومات عن chatbot
router.get("/info", (req, res) => {
  res.json({
    name: "Junto AI Assistant",
    version: "1.0.0",
    features: [
      "الرد على أسئلة النظام",
      "المساعدة في حل المشاكل",
      "توفير معلومات عن الميزات",
      "دعم اللغتين العربية والإنجليزية",
    ],
    capabilities: "محدودة وآمنة - لا يمكن الوصول إلى معلومات حساسة",
  });
});

export default router;
