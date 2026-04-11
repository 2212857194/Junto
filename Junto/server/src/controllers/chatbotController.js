import chatbotService from "../services/chatbotService.js";
import ChatbotConversationsRepository from "../infra/drizzle/repositories/ChatbotConversationsRepository.js";

class ChatbotController {
  constructor() {
    this.handleMessage = this.handleMessage.bind(this);
    this.getConversationHistory = this.getConversationHistory.bind(this);
    this.clearHistory = this.clearHistory.bind(this);
    this.logConversation = this.logConversation.bind(this);
  }

  async handleMessage(req, res) {
    try {
      const { message, conversationId } = req.body;
      const userId = req.user?.id;

      // تحسين كشف اللغة
      const acceptLanguage = req.headers["accept-language"] || "";
      const userMessage = message || "";

      // اكتشاف اللغة من الرسالة نفسها
      let language = "ar";
      if (
        acceptLanguage.includes("en") ||
        /^[a-zA-Z\s]+$/.test(userMessage) ||
        (!/[\u0600-\u06FF]/.test(userMessage) && userMessage.length > 0)
      ) {
        language = "en";
      }

      console.log("Message received:", message);
      console.log("Language detected:", language);

      if (!message || message.trim().length === 0) {
        console.warn("Empty message received");
        return res.status(400).json({
          success: false,
          error: "الرسالة مطلوبة",
        });
      }

      // عملية المعالجة عبر الخدمة
      const response = await chatbotService.processMessage(
        userMessage,
        userId,
        language,
      );

      // تسجيل المحادثة باستخدام Repository
      if (userId) {
        console.log("Logging conversation for user:", userId);
        await this.logConversation(userId, message, response);
      } else {
        console.log("No user ID, skipping conversation logging");
      }

      res.json({
        success: true,
        data: response,
        timestamp: new Date().toISOString(),
      });

      console.log("Response sent successfully");
    } catch (error) {
      console.error("Chatbot Controller Error:", error);
      console.error("Error stack:", error.stack);
      res.status(500).json({
        success: false,
        error: "حدث خطأ في معالجة الرسالة",
        details:
          process.env.NODE_ENV === "development" ? error.message : undefined,
      });
    }
  }

  async logConversation(userId, userMessage, botResponse) {
    try {
      const conversationData = {
        user_id: userId,
        user_message: userMessage.substring(0, 500),
        bot_response: botResponse.response?.substring(0, 1000) || "",
        // Map various internal source values to the DB enum values
        source: (function (src) {
          if (!src) return "ai_model";
          const s = String(src).toLowerCase();
          if (s === "ai_model") return "ai_model";
          // treat template/vector_db/knowledge_base as knowledge_base in DB
          if (s === "template" || s === "vector_db" || s === "knowledge_base")
            return "knowledge_base";
          return "ai_model";
        })(botResponse.source),
        topic: botResponse.topic,
        created_at: new Date(),
        updated_at: new Date(),
      };

      const result =
        await ChatbotConversationsRepository.create(conversationData);

      console.log("Conversation logged successfully");
    } catch (error) {
      console.error("Failed to log conversation:", error);
      console.error("Repository error details:", error.message);
    }
  }

  async getConversationHistory(req, res) {
    try {
      const userId = req.user?.id;
      const { limit = 20 } = req.query;

      if (!userId) {
        console.warn("Unauthorized access to history");
        return res.status(401).json({
          success: false,
          error: "يجب تسجيل الدخول",
        });
      }

      console.log("Fetching history for user:", userId);
      const data = await ChatbotConversationsRepository.findByUserId(
        userId,
        parseInt(limit),
      );

      console.log("History records found:", data?.length || 0);

      res.json({
        success: true,
        data: data || [],
      });
    } catch (error) {
      console.error("Get History Error:", error);
      console.error("Error stack:", error.stack);
      res.status(500).json({
        success: false,
        error: "فشل في جلب سجل المحادثات",
      });
    }
  }

  async clearHistory(req, res) {
    console.log("=== Chatbot Controller - clearHistory ===");
    console.log("User ID:", req.user?.id);

    try {
      const userId = req.user?.id;

      if (!userId) {
        console.warn("Unauthorized clear history attempt");
        return res.status(401).json({
          success: false,
          error: "يجب تسجيل الدخول",
        });
      }

      console.log("Clearing history for user:", userId);
      const result =
        await ChatbotConversationsRepository.deleteByUserId(userId);

      // مسح من الذاكرة المؤقتة
      chatbotService.conversationHistory.delete(userId);
      console.log("History cleared from memory cache");

      res.json({
        success: true,
        message: "تم مسح سجل المحادثات",
      });
    } catch (error) {
      console.error("Clear History Error:", error);
      console.error("Error stack:", error.stack);
      res.status(500).json({
        success: false,
        error: "فشل في مسح السجل",
      });
    }
  }
}

export default new ChatbotController();
