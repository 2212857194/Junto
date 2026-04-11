import axios from "axios";
import natural from "natural";
import MeetingCopilotLogsRepository from "../../infra/drizzle/repositories/MeetingCopilotLogsRepository.js";
import MeetingActionItemsRepository from "../../infra/drizzle/repositories/MeetingActionItemsRepository.js";
import MeetingTranscriptsRepository from "../../infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import RoomParticipantsRepository from "../../infra/drizzle/repositories/RoomParticipantsRepository.js";

export class CopilotService {
  constructor() {
    this.tokenizer = new natural.WordTokenizer();
    this.classifier = new natural.BayesClassifier();
    this.conversationMemory = new Map();
    this.actionItemPatterns = [
      { pattern: /سأقوم بـ (.+?)(?:\.|$)/, group: 1 },
      { pattern: /سأعمل على (.+?)(?:\.|$)/, group: 1 },
      { pattern: /سأحضر (.+?)(?:\.|$)/, group: 1 },
      { pattern: /I will (.+?)(?:\.|$)/, group: 1 },
      { pattern: /I'll work on (.+?)(?:\.|$)/, group: 1 },
    ];

    this.trainClassifier();
  }

  async initialize(roomId) {
    console.log(`🤖 Initializing copilot service for room ${roomId}`);
    this.roomId = roomId;

    // Load conversation history
    await this.loadConversationHistory();

    return true;
  }

  async cleanup(roomId) {
    console.log(`🧹 Cleaning up copilot service for room ${roomId}`);
    this.conversationMemory.delete(roomId);
  }

  trainClassifier() {
    // Train classifier for query types
    const trainingData = [
      // Meeting info queries
      { text: "من الحاضرين؟", label: "meeting_info" },
      { text: "كم المدة المتبقية؟", label: "meeting_info" },
      { text: "ما هو عنوان الاجتماع؟", label: "meeting_info" },
      { text: "ما هي نقاط الاجتماع؟", label: "meeting_info" },

      // Content questions
      { text: "ماذا قال أحمد؟", label: "content_question" },
      { text: "ما هي النقطة الثالثة؟", label: "content_question" },
      { text: "أعد ذكر الموعد النهائي", label: "content_question" },
      { text: "ما تعريف X الذي ذكره المحاضر؟", label: "content_question" },

      // Action items
      { text: "ما هي المهام المطلوبة؟", label: "action_item" },
      { text: "ما هي مهامي؟", label: "action_item" },
      { text: "ما المطلوب مني؟", label: "action_item" },

      // Timeline
      { text: "متى بدأ الاجتماع؟", label: "timeline" },
      { text: "كم بقي من الوقت؟", label: "timeline" },

      // General
      { text: "مرحبا", label: "general" },
      { text: "شكرا", label: "general" },
      { text: "كيف الحال؟", label: "general" },
    ];

    trainingData.forEach((item) => {
      this.classifier.addDocument(item.text, item.label);
    });

    this.classifier.train();
  }

  async loadConversationHistory() {
    try {
      const data = await MeetingCopilotLogsRepository.findByRoom(this.roomId, {
        limit: 100,
      });

      if (data && data.length > 0) {
        this.conversationMemory.set(this.roomId, data);
      }
    } catch (error) {
      console.error("❌ Failed to load conversation history:", error);
    }
  }

  async processQuery(queryData) {
    const { query, userId, context = {} } = queryData;

    if (!query || !query.trim()) {
      return {
        success: false,
        response: "الاستعلام فارغ",
        timestamp: Date.now(),
      };
    }

    try {
      // Analyze query type
      const queryType = this.classifyQuery(query);

      // Generate response based on query type
      let response;
      switch (queryType) {
        case "meeting_info":
          response = await this.handleMeetingInfoQuery(query, context);
          break;
        case "content_question":
          response = await this.handleContentQuery(query, context);
          break;
        case "action_item":
          response = await this.handleActionItemQuery(query, context);
          break;
        case "timeline":
          response = await this.handleTimelineQuery(query, context);
          break;
        default:
          response = await this.handleGeneralQuery(query, context);
      }

      // Save to conversation history
      await this.saveConversationToDB(
        query,
        response,
        queryType,
        userId,
        context
      );

      return {
        success: true,
        response: response,
        queryType: queryType,
        timestamp: Date.now(),
      };
    } catch (error) {
      console.error("❌ Error processing query:", error);
      return {
        success: false,
        response: "عذراً، حدث خطأ في معالجة استعلامك",
        error: error.message,
        timestamp: Date.now(),
      };
    }
  }

  classifyQuery(query) {
    try {
      return this.classifier.classify(query);
    } catch (error) {
      // Fallback to simple pattern matching
      if (
        query.includes("؟") ||
        query.includes("ما") ||
        query.includes("متى") ||
        query.includes("كيف")
      ) {
        return "content_question";
      }
      if (
        query.includes("مهمة") ||
        query.includes("مهام") ||
        query.includes("عمل")
      ) {
        return "action_item";
      }
      return "general";
    }
  }

  async handleMeetingInfoQuery(query, context) {
    const meetingInfo = await this.getMeetingInfo();

    if (query.includes("الحاضرين") || query.includes("المشاركين")) {
      return `المشاركون الحاليون: ${meetingInfo.participants.join(", ")}`;
    }

    if (query.includes("المدة") || query.includes("الوقت")) {
      return `مدة الاجتماع: ${meetingInfo.duration} دقيقة`;
    }

    if (query.includes("عنوان") || query.includes("موضوع")) {
      return `عنوان الاجتماع: ${meetingInfo.title}`;
    }

    return `معلومات الاجتماع:
- العنوان: ${meetingInfo.title}
- المدة: ${meetingInfo.duration} دقيقة
- المشاركون: ${meetingInfo.participants.length} شخص`;
  }

  async handleContentQuery(query, context) {
    // Search in transcripts
    const transcripts = await this.searchTranscripts(query);

    if (transcripts.length > 0) {
      const relevant = transcripts[0];
      return `وجدت في النقاشات:
"${relevant.text}"
- ${relevant.speaker_name} (${new Date(
        relevant.created_at
      ).toLocaleTimeString()})`;
    }

    // If not found in transcripts, use external AI
    return await this.queryExternalAI(query, context);
  }

  async handleActionItemQuery(query, context) {
    const actionItems = await this.getActionItems();

    if (query.includes("مهامي") || query.includes("مطلوب مني")) {
      const userTasks = actionItems.filter(
        (item) => item.assigned_to === context.userName
      );
      if (userTasks.length > 0) {
        const tasksList = userTasks
          .map((item) => `• ${item.task_text}`)
          .join("\n");
        return `مهامك:\n${tasksList}`;
      }
      return "لا توجد مهام مسندة إليك حالياً.";
    }

    const pendingTasks = actionItems.filter(
      (item) => item.status === "pending"
    );
    if (pendingTasks.length > 0) {
      const tasksList = pendingTasks
        .map((item) => `• ${item.task_text} (${item.assigned_to})`)
        .join("\n");
      return `المهام المعلقة:\n${tasksList}`;
    }

    return "لا توجد مهام معلقة حالياً.";
  }

  async handleTimelineQuery(query, context) {
    const timeline = await this.getTimeline();

    if (query.includes("متى بدأ") || query.includes("بداية")) {
      return `بدأ الاجتماع في: ${timeline.startTime}`;
    }

    if (query.includes("بقي") || query.includes("متبقي")) {
      return `المدة المتبقية: ${timeline.remainingTime} دقيقة`;
    }

    return `الخط الزمني:
- البداية: ${timeline.startTime}
- المدة المنقضية: ${timeline.elapsedTime} دقيقة
- المدة المتبقية: ${timeline.remainingTime} دقيقة`;
  }

  async handleGeneralQuery(query, context) {
    // Try external AI first
    try {
      return await this.queryExternalAI(query, context);
    } catch (error) {
      console.warn("⚠️ External AI failed, using fallback:", error);
    }

    // Fallback responses
    const fallbackResponses = {
      greeting: ["مرحباً!", "أهلاً وسهلاً!", "مرحباً بك في الاجتماع!"],
      thanks: ["العفو!", "لا شكر على واجب!", "سعيد بمساعدتك!"],
      unknown: [
        "يمكنني مساعدتك في أسئلة عن الاجتماع والمهام والمحتوى.",
        "جرب أن تسأل عن المهام أو المشاركين أو محتوى الاجتماع.",
        "أنا هنا لمساعدتك في أي شيء يتعلق بالاجتماع.",
      ],
    };

    if (
      query.includes("مرحبا") ||
      query.includes("أهلا") ||
      query.includes("سلام")
    ) {
      return fallbackResponses.greeting[
        Math.floor(Math.random() * fallbackResponses.greeting.length)
      ];
    }

    if (
      query.includes("شكر") ||
      query.includes("متشكر") ||
      query.includes("ممتاز")
    ) {
      return fallbackResponses.thanks[
        Math.floor(Math.random() * fallbackResponses.thanks.length)
      ];
    }

    return fallbackResponses.unknown[
      Math.floor(Math.random() * fallbackResponses.unknown.length)
    ];
  }

  async queryExternalAI(query, context) {
    try {
      // Use Hugging Face Inference API
      const response = await axios.post(
        "https://api-inference.huggingface.co/models/microsoft/DialoGPT-medium",
        {
          inputs: {
            text: query,
            context: JSON.stringify(context),
          },
        },
        {
          headers: {
            Authorization: `Bearer ${process.env.HUGGING_FACE_API_KEY}`,
            "Content-Type": "application/json",
          },
          timeout: 5000,
        }
      );

      if (response.data && response.data.generated_text) {
        return response.data.generated_text;
      }

      throw new Error("No response from AI");
    } catch (error) {
      console.error("❌ External AI query failed:", error);
      throw error;
    }
  }

  async analyzeText(text, speaker) {
    const analysis = {
      actionItems: [],
      questions: [],
      sentiment: "neutral",
      keywords: [],
    };

    // Extract action items
    this.actionItemPatterns.forEach(({ pattern, group }) => {
      const match = text.match(pattern);
      if (match) {
        analysis.actionItems.push({
          task: match[group].trim(),
          speaker: speaker,
          text: text,
        });
      }
    });

    // Detect questions
    if (text.includes("؟") || text.includes("?")) {
      analysis.questions.push(text);
    }

    // Extract keywords
    const words = this.tokenizer.tokenize(text.toLowerCase());
    const stopWords = [
      "و",
      "في",
      "على",
      "من",
      "إلى",
      "أن",
      "هذا",
      "هذه",
      "the",
      "and",
      "that",
      "for",
    ];

    analysis.keywords = words
      .filter((word) => word.length > 2 && !stopWords.includes(word))
      .slice(0, 10);

    // Simple sentiment analysis
    const positiveWords = ["جيد", "ممتاز", "رائع", "شكراً", "ناجح"];
    const negativeWords = ["سيء", "مشكلة", "خطأ", "فشل", "معتذر"];

    let sentimentScore = 0;
    words.forEach((word) => {
      if (positiveWords.includes(word)) sentimentScore++;
      if (negativeWords.includes(word)) sentimentScore--;
    });

    if (sentimentScore > 1) analysis.sentiment = "positive";
    if (sentimentScore < -1) analysis.sentiment = "negative";

    return analysis;
  }

  async searchTranscripts(query) {
    try {
      const rows = await MeetingTranscriptsRepository.searchByRoomText(
        this.roomId,
        query,
        5
      );

      return rows || [];
    } catch (error) {
      console.error("❌ Failed to search transcripts:", error);
      return [];
    }
  }

  async getMeetingInfo() {
    try {
      const room = await RoomsRepository.findById(this.roomId);

      const participants = await RoomParticipantsRepository.findByRoomId(
        this.roomId,
        { where: { is_active: true }, limit: 100 }
      );

      const startTime = new Date(
        room?.start_time || room?.created_at || Date.now()
      );
      const duration = Math.floor((Date.now() - startTime.getTime()) / 60000);

      return {
        title: room?.title || "اجتماع",
        startTime: startTime.toLocaleTimeString(),
        duration: duration,
        participants: participants?.map((p) => p.display_name) || [],
      };
    } catch (error) {
      console.error("❌ Failed to get meeting info:", error);
      return {
        title: "اجتماع",
        startTime: "غير معروف",
        duration: 0,
        participants: [],
      };
    }
  }

  async getActionItems() {
    try {
      const rows = await MeetingActionItemsRepository.findByRoom(this.roomId, {
        page: 1,
        limit: 100,
      });

      return rows || [];
    } catch (error) {
      console.error("❌ Failed to get action items:", error);
      return [];
    }
  }

  async getTimeline() {
    try {
      const earliest = await MeetingTranscriptsRepository.findEarliestByRoom(
        this.roomId
      );

      const startTime = earliest?.created_at || new Date().toISOString();
      const start = new Date(startTime);
      const elapsed = Math.floor((Date.now() - start.getTime()) / 60000);

      // Assuming 60 minute meeting by default
      const remaining = Math.max(0, 60 - elapsed);

      return {
        startTime: start.toLocaleTimeString(),
        elapsedTime: elapsed,
        remainingTime: remaining,
      };
    } catch (error) {
      console.error("❌ Failed to get timeline:", error);
      return {
        startTime: "غير معروف",
        elapsedTime: 0,
        remainingTime: 60,
      };
    }
  }

  async saveConversationToDB(query, response, queryType, userId, context) {
    try {
      await MeetingCopilotLogsRepository.create({
        room_id: this.roomId,
        user_id: userId,
        query_type: queryType,
        user_query: query,
        ai_response: response,
        context: context,
        is_private: true,
        created_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error("❌ Failed to save conversation to DB:", error);
    }
  }

  async generatePersonalSummary(userId) {
    try {
      const actionItems = await this.getActionItems();
      const userTasks = actionItems.filter(
        (item) => item.assigned_to === userId
      );

      const transcripts = await this.searchTranscripts("");
      const userTranscripts = transcripts.filter((t) => t.user_id === userId);

      let summary = `**ملخص شخصي للاجتماع**\n\n`;

      if (userTasks.length > 0) {
        summary += `**مهامك:**\n`;
        userTasks.forEach((task) => {
          summary += `• ${task.task_text} (حالة: ${task.status})\n`;
        });
        summary += "\n";
      }

      if (userTranscripts.length > 0) {
        summary += `**مساهماتك:**\n`;
        userTranscripts.slice(0, 5).forEach((transcript) => {
          summary += `• "${transcript.text.substring(0, 100)}..."\n`;
        });
      }

      if (userTasks.length === 0 && userTranscripts.length === 0) {
        summary += "لا توجد أنشطة مسجلة لك في هذا الاجتماع.";
      }

      return summary;
    } catch (error) {
      console.error("❌ Failed to generate personal summary:", error);
      return "تعذر توليد ملخص شخصي.";
    }
  }

  async detectActionItemsFromText(text, speaker) {
    const analysis = await this.analyzeText(text, speaker);

    if (analysis.actionItems.length > 0) {
      for (const item of analysis.actionItems) {
        try {
          await MeetingActionItemsRepository.create({
            room_id: this.roomId,
            task_text: item.task,
            assigned_to: item.speaker,
            assigned_by: "system",
            status: "pending",
            priority: "medium",
            created_at: new Date().toISOString(),
          });
        } catch (error) {
          console.error("❌ Failed to save detected action item:", error);
        }
      }

      return analysis.actionItems;
    }

    return [];
  }

  async getConversationHistory(limit = 20) {
    const roomHistory = this.conversationMemory.get(this.roomId) || [];
    return roomHistory.slice(0, limit);
  }

  async clearConversationHistory() {
    this.conversationMemory.delete(this.roomId);

    try {
      await MeetingCopilotLogsRepository.deleteByRoom(this.roomId);
    } catch (error) {
      console.error("❌ Failed to clear conversation history:", error);
    }
  }
}
