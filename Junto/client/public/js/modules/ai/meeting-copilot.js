// المساعد الشخصي للاجتماعات
export class MeetingCopilot {
  constructor(roomId, userId, socket) {
    this.roomId = roomId;
    this.userId = userId;
    this.socket = socket;

    this.state = {
      enabled: false,
      isActive: false,
      context: {
        meetingTitle: "",
        participants: [],
        topics: [],
        actionItems: [],
        questions: [],
        timeline: [],
      },
      memory: new Map(), // ذاكرة المحادثة
      preferences: {
        autoDetectTasks: true,
        sendPersonalSummary: true,
        answerQuestions: true,
        language: "ar",
      },
    };

    this.conversationHistory = [];
    this.isProcessing = false;
  }

  async enable(options = {}) {
    if (this.state.enabled) return true;

    try {
      Object.assign(this.state.preferences, options);

      // جلب سياق الاجتماع
      await this.loadMeetingContext();

      // الاتصال بالسيرفر
      this.socket.emit("ai:copilot:subscribe", {
        roomId: this.roomId,
        userId: this.userId,
        preferences: this.state.preferences,
      });

      // إعداد واجهة المحادثة
      await this.setupChatInterface();

      // بدء مراقبة الاجتماع
      this.startMeetingMonitoring();

      this.state.enabled = true;
      this.state.isActive = true;

      console.log("🤖 المساعد الشخصي مفعل");

      // رسالة ترحيب
      this.sendWelcomeMessage();

      return true;
    } catch (error) {
      console.error("❌ فشل تفعيل المساعد:", error);
      return false;
    }
  }

  disable() {
    if (!this.state.enabled) return;

    // إيقاف المراقبة
    this.stopMeetingMonitoring();

    // إلغاء الاشتراك
    this.socket.emit("ai:copilot:unsubscribe", {
      roomId: this.roomId,
      userId: this.userId,
    });

    // حفظ التاريخ
    this.saveConversationHistory();

    this.state.enabled = false;
    this.state.isActive = false;

    console.log("🤖 المساعد الشخصي متوقف");
  }

  async loadMeetingContext() {
    try {
      // جلب معلومات الغرفة من window.roomConfig
      const roomConfig = window.roomConfig;
      if (roomConfig) {
        this.state.context.meetingTitle = roomConfig.title || "اجتماع";
        this.state.context.participants = [roomConfig.user?.name || "مستخدم"];
      }

      // جلب المشاركين من السوكت
      this.socket.emit(
        "ai:copilot:get-context",
        { roomId: this.roomId },
        (response) => {
          if (response?.success) {
            Object.assign(this.state.context, response.context);
          }
        }
      );

      // جلب النصوص السابقة إذا وجدت
      const savedContext = localStorage.getItem(
        `copilot_context_${this.roomId}`
      );
      if (savedContext) {
        const parsed = JSON.parse(savedContext);
        this.state.context = { ...this.state.context, ...parsed };
      }
    } catch (error) {
      console.warn("⚠️ فشل تحميل سياق الاجتماع:", error);
    }
  }

  async setupChatInterface() {
    // تأكد من وجود واجهة المحادثة
    let chatContainer = document.getElementById("copilotChat");
    if (!chatContainer) {
      // إنشاء واجهة إذا لم تكن موجودة
      const copilotDisplay = document.getElementById("copilotDisplay");
      if (copilotDisplay) {
        copilotDisplay.innerHTML = `
          <div class="copilot-chat" id="copilotChat">
            <div class="welcome-message">
              <div class="welcome-header">
                <i data-lucide="bot"></i>
                <h4>مساعد الاجتماع</h4>
              </div>
              <p>أنا هنا لمساعدتك في الاجتماع. يمكنني:</p>
              <ul>
                <li>تسجيل المهام والمواعيد تلقائياً</li>
                <li>الإجابة على أسئلة محتوى الاجتماع</li>
                <li>تقديم ملخصات شخصية</li>
                <li>تتبع الأسئلة المطروحة</li>
              </ul>
            </div>
          </div>
          <div class="copilot-input">
            <input type="text" id="copilotQueryInput" placeholder="اسأل عن أي شيء في الاجتماع...">
            <button id="copilotSendBtn">
              <i data-lucide="send"></i>
            </button>
            <button id="copilotMicBtn" class="mic-btn" title="التحدث">
              <i data-lucide="mic"></i>
            </button>
          </div>
        `;

        chatContainer = document.getElementById("copilotChat");

        // إضافة مستمعي الأحداث
        this.setupChatEventListeners();
      }
    }

    // تحميل التاريخ السابق
    await this.loadConversationHistory();
  }

  setupChatEventListeners() {
    const sendBtn = document.getElementById("copilotSendBtn");
    const input = document.getElementById("copilotQueryInput");
    const micBtn = document.getElementById("copilotMicBtn");

    sendBtn?.addEventListener("click", () => {
      const query = input?.value.trim();
      if (query) {
        this.handleUserQuery(query);
        input.value = "";
      }
    });

    input?.addEventListener("keypress", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendBtn?.click();
      }
    });

    micBtn?.addEventListener("click", () => {
      this.toggleVoiceInput();
    });
  }

  startMeetingMonitoring() {
    // مراقبة أحداث الاجتماع
    this.socket.on("room:chat:message", (message) => {
      this.analyzeChatMessage(message);
    });

    this.socket.on("ai:transcription:final", (transcript) => {
      this.analyzeTranscript(transcript);
    });

    this.socket.on("hand-raised-updated", (data) => {
      if (data.isRaised) {
        this.trackQuestion(data.userName, "رفع اليد");
      }
    });

    // مراقبة دورية
    this.monitoringInterval = setInterval(() => {
      this.updateMeetingStatus();
    }, 30000); // كل 30 ثانية
  }

  stopMeetingMonitoring() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
    }

    // إزالة مستمعي السوكت
    this.socket.off("room:chat:message");
    this.socket.off("ai:transcription:final");
    this.socket.off("hand-raised-updated");
  }

  async handleUserQuery(query) {
    if (!query.trim() || this.isProcessing) return;

    this.isProcessing = true;

    try {
      // عرض سؤال المستخدم
      this.addMessageToChat(query, "user");

      // تحليل الاستعلام
      const queryType = this.analyzeQueryType(query);

      let response;

      switch (queryType) {
        case "meeting_info":
          response = await this.handleMeetingInfoQuery(query);
          break;

        case "participant_info":
          response = await this.handleParticipantQuery(query);
          break;

        case "content_question":
          response = await this.handleContentQuery(query);
          break;

        case "action_item":
          response = await this.handleActionItemQuery(query);
          break;

        case "timeline":
          response = await this.handleTimelineQuery(query);
          break;

        default:
          response = await this.handleGeneralQuery(query);
      }

      // عرض الرد
      this.addMessageToChat(response, "assistant");

      // حفظ في التاريخ
      this.saveToConversationHistory(query, response);
    } catch (error) {
      console.error("❌ خطأ في معالجة الاستعلام:", error);
      this.addMessageToChat(
        "عذراً، حدث خطأ في المعالجة. يرجى المحاولة مرة أخرى.",
        "assistant"
      );
    } finally {
      this.isProcessing = false;
    }
  }

  analyzeQueryType(query) {
    const lowerQuery = query.toLowerCase();

    // الكلمات الدالة العربية والإنجليزية
    const patterns = {
      meeting_info: [
        /متى/,
        /موعد/,
        /تاريخ/,
        /عنوان/,
        /عنوان/,
        /time/,
        /date/,
        /title/,
        /subject/,
      ],
      participant_info: [
        /من/,
        /المشاركين/,
        /الحاضرين/,
        /who/,
        /participants/,
        /attendees/,
      ],
      content_question: [
        /ماذا/,
        /ما هو/,
        /شرح/,
        /تفصيل/,
        /what/,
        /explain/,
        /detail/,
      ],
      action_item: [/مهمة/, /واجب/, /عمل/, /task/, /action/, /assignment/],
      timeline: [
        /متى بدأ/,
        /المدة/,
        /المتبقي/,
        /when/,
        /duration/,
        /remaining/,
      ],
    };

    for (const [type, regexes] of Object.entries(patterns)) {
      for (const regex of regexes) {
        if (regex.test(lowerQuery)) {
          return type;
        }
      }
    }

    return "general";
  }

  async handleMeetingInfoQuery(query) {
    // معلومات عن الاجتماع الحالي
    const roomConfig = window.roomConfig;
    const duration = this.calculateMeetingDuration();

    return `**معلومات الاجتماع:**
- العنوان: ${roomConfig?.title || "اجتماع فريق"}
- المدة: ${duration}
- عدد المشاركين: ${this.state.context.participants.length}
- المواضيع المطروحة: ${
      this.state.context.topics.join(", ") || "لم يتم تحديد مواضيع بعد"
    }`;
  }

  async handleParticipantQuery(query) {
    // معلومات عن المشاركين
    if (this.state.context.participants.length === 0) {
      return "لا توجد معلومات عن المشاركين حالياً.";
    }

    return `**المشاركون الحاليون:**
${this.state.context.participants.map((p, i) => `${i + 1}. ${p}`).join("\n")}`;
  }

  async handleContentQuery(query) {
    // البحث في النصوص والنقاشات السابقة
    const relevantContent = this.searchInMemory(query);

    if (relevantContent.length > 0) {
      return `**وجدت المعلومات التالية:**
${relevantContent
  .slice(0, 3)
  .map((item) => `- ${item.text} (${item.source})`)
  .join("\n")}`;
    }

    // إذا لم يتم العثور على معلومات، استخدام السيرفر
    return await this.queryServerForContent(query);
  }

  async queryServerForContent(query) {
    try {
      const response = await this.socket.emitWithAck(
        "ai:copilot:query-content",
        {
          roomId: this.roomId,
          query: query,
          context: this.state.context,
        }
      );

      if (response?.success) {
        return response.answer;
      }
    } catch (error) {
      console.error("❌ خطأ في استعلام السيرفر:", error);
    }

    return "لم أتمكن من العثور على معلومات حول هذا السؤال في محتوى الاجتماع.";
  }

  async handleActionItemQuery(query) {
    // عرض المهام المكتشفة
    if (this.state.context.actionItems.length === 0) {
      return "لم يتم اكتشاف أي مهام حتى الآن.";
    }

    const pendingItems = this.state.context.actionItems.filter(
      (item) => !item.completed
    );
    const completedItems = this.state.context.actionItems.filter(
      (item) => item.completed
    );

    let response = "";

    if (pendingItems.length > 0) {
      response += `**المهام المعلقة:**
${pendingItems
  .map(
    (item, i) =>
      `${i + 1}. ${item.task} (${item.assignedTo} - ${
        item.dueDate || "بدون موعد"
      })`
  )
  .join("\n")}`;
    }

    if (completedItems.length > 0) {
      response += `\n\n**المهام المكتملة:**
${completedItems
  .map((item, i) => `${i + 1}. ${item.task} (تم الإنهاء)`)
  .join("\n")}`;
    }

    return response;
  }

  async handleTimelineQuery(query) {
    // عرض الخط الزمني للاجتماع
    if (this.state.context.timeline.length === 0) {
      return "لا توجد أحداث مسجلة في الخط الزمني.";
    }

    const recentEvents = this.state.context.timeline.slice(-10); // آخر 10 أحداث

    return `**أحداث الاجتماع الأخيرة:**
${recentEvents
  .map(
    (event) =>
      `[${new Date(event.timestamp).toLocaleTimeString()}] ${event.description}`
  )
  .join("\n")}`;
  }

  async handleGeneralQuery(query) {
    // رد عام باستخدام خدمة خارجية مجانية
    try {
      const response = await fetch(
        "https://api-inference.huggingface.co/models/microsoft/DialoGPT-medium",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${
              process.env.HUGGING_FACE_API_KEY || "demo"
            }`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            inputs: {
              text: query,
              context: this.getConversationContext(),
            },
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        return data.generated_text || "أعتذر، لم أتمكن من فهم سؤالك.";
      }
    } catch (error) {
      console.warn("⚠️ فشل الاتصال بخدمة الذكاء الاصطناعي:", error);
    }

    // رد افتراضي
    return "أنا مساعد الاجتماع. يمكنني الإجابة على أسئلة حول الاجتماع الحالي، المشاركين، المهام، والمحتوى المطروح.";
  }

  analyzeChatMessage(message) {
    if (!this.state.preferences.autoDetectTasks) return;

    const text = message.message || message.text;
    const sender = message.userName || message.sender;

    // اكتشاف المهام
    const taskPatterns = [
      /سأقوم بـ/,
      /سأعمل على/,
      /بحلول/,
      /موعد التسليم/,
      /I will/,
      /I'll work on/,
      /deadline/,
      /due by/,
    ];

    for (const pattern of taskPatterns) {
      if (pattern.test(text)) {
        const task = this.extractTaskFromText(text);
        if (task) {
          this.addActionItem(task, sender);
        }
        break;
      }
    }

    // اكتشاف الأسئلة
    const questionPatterns = [
      /\؟$/,
      /^لماذا/,
      /^كيف/,
      /^متى/,
      /\?$/,
      /^why/,
      /^how/,
      /^when/,
    ];

    for (const pattern of questionPatterns) {
      if (pattern.test(text)) {
        this.trackQuestion(sender, text);
        break;
      }
    }
  }

  analyzeTranscript(transcript) {
    if (!transcript.isFinal || !this.state.preferences.autoDetectTasks) return;

    const text = transcript.text;
    const speaker = transcript.speaker;

    // اكتشاف المهام في النص المنطوق
    const taskKeywords = ["سأفعل", "سأقوم", "سأحضر", "سأرسل", "سأعد", "سأجهز"];

    for (const keyword of taskKeywords) {
      if (text.includes(keyword)) {
        const task = this.extractTaskFromText(text);
        if (task) {
          this.addActionItem(task, speaker);
        }
        break;
      }
    }

    // حفظ في الذاكرة للبحث اللاحق
    this.addToMemory(text, "transcript", speaker, transcript.timestamp);
  }

  extractTaskFromText(text) {
    // محاولة استخراج المهمة من النص
    const patterns = [
      /سأقوم بـ (.+?) (?:بحلول|قبل|في) (.+)/,
      /سأعمل على (.+?) (?:خلال|في)/,
      /I will (.+?) (?:by|before|on) (.+)/,
      /I'll work on (.+?) (?:during|in)/,
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        return {
          task: match[1].trim(),
          dueDate: match[2] ? match[2].trim() : null,
        };
      }
    }

    // إذا لم يتم العثور على نمط واضح، استخدام النص كله
    return {
      task: text,
      dueDate: null,
    };
  }

  addActionItem(task, assignedTo) {
    const actionItem = {
      id: Date.now().toString(),
      task: typeof task === "string" ? task : task.task,
      assignedTo: assignedTo,
      dueDate: typeof task === "object" ? task.dueDate : null,
      timestamp: Date.now(),
      completed: false,
      priority: "medium",
    };

    this.state.context.actionItems.push(actionItem);

    // تحديث السيرفر
    this.socket.emit("ai:copilot:action-item-detected", {
      roomId: this.roomId,
      actionItem: actionItem,
    });

    // إشعار المستخدم
    this.notifyNewActionItem(actionItem);

    // تحديث الواجهة
    this.updateActionItemsUI();

    console.log("📝 تم اكتشاف مهمة جديدة:", actionItem);
  }

  trackQuestion(asker, question) {
    const trackedQuestion = {
      id: Date.now().toString(),
      question: question,
      asker: asker,
      timestamp: Date.now(),
      answered: false,
    };

    this.state.context.questions.push(trackedQuestion);

    // تحديث السيرفر
    this.socket.emit("ai:copilot:question-tracked", {
      roomId: this.roomId,
      question: trackedQuestion,
    });

    console.log("❓ تم تتبع سؤال جديد:", trackedQuestion);
  }

  addToMemory(content, source, author, timestamp) {
    const memoryItem = {
      id: Date.now().toString(),
      content: content,
      source: source,
      author: author,
      timestamp: timestamp,
      keywords: this.extractKeywords(content),
    };

    this.state.memory.set(memoryItem.id, memoryItem);

    // تقليل حجم الذاكرة
    if (this.state.memory.size > 100) {
      const firstKey = this.state.memory.keys().next().value;
      this.state.memory.delete(firstKey);
    }
  }

  searchInMemory(query) {
    const results = [];
    const queryKeywords = this.extractKeywords(query);

    for (const item of this.state.memory.values()) {
      let score = 0;

      // حساب تطابق الكلمات المفتاحية
      for (const keyword of queryKeywords) {
        if (
          item.keywords.some((k) => k.includes(keyword) || keyword.includes(k))
        ) {
          score++;
        }

        if (item.content.toLowerCase().includes(keyword.toLowerCase())) {
          score += 2;
        }
      }

      if (score > 0) {
        results.push({
          text: item.content,
          source: `${item.author} (${item.source})`,
          score: score,
          timestamp: item.timestamp,
        });
      }
    }

    // ترتيب حسب النقاط
    return results.sort((a, b) => b.score - a.score);
  }

  extractKeywords(text) {
    // استخراج كلمات مفتاحية بسيطة
    const words = text
      .toLowerCase()
      .replace(/[^\w\s\u0600-\u06FF]/g, "") // إزالة علامات الترقيم
      .split(/\s+/)
      .filter((word) => word.length > 2); // تجاهل الكلمات القصيرة

    // إزالة الكلمات الشائعة
    const commonWords = [
      "the",
      "and",
      "that",
      "have",
      "this",
      "مع",
      "من",
      "في",
      "على",
      "عن",
    ];
    return words.filter((word) => !commonWords.includes(word));
  }

  addMessageToChat(content, role) {
    const chatContainer = document.getElementById("copilotChat");
    if (!chatContainer) return;

    const messageDiv = document.createElement("div");
    messageDiv.className = `copilot-message ${role}-message`;

    if (role === "user") {
      messageDiv.innerHTML = `
        <div class="message-bubble user-bubble">
          <div class="message-content">${content}</div>
          <div class="message-time">${new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}</div>
        </div>
      `;
    } else {
      messageDiv.innerHTML = `
        <div class="message-bubble assistant-bubble">
          <div class="assistant-header">
            <i data-lucide="bot"></i>
            <span>مساعد الاجتماع</span>
          </div>
          <div class="message-content">${this.formatResponse(content)}</div>
          <div class="message-actions">
            <button class="action-btn" onclick="navigator.clipboard.writeText(this.parentElement.querySelector('.message-content').textContent)">
              <i data-lucide="copy"></i>
            </button>
            <button class="action-btn" onclick="this.parentElement.parentElement.querySelector('.message-content').classList.toggle('arabic-font')">
              <i data-lucide="type"></i>
            </button>
          </div>
          <div class="message-time">${new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}</div>
        </div>
      `;
    }

    chatContainer.appendChild(messageDiv);
    chatContainer.scrollTop = chatContainer.scrollHeight;

    // تحديث أيقونات Lucide
    if (window.lucide) {
      lucide.createIcons();
    }
  }

  formatResponse(text) {
    // تنسيق الرد (تحويل **نص** إلى عريض، إلخ)
    return text
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>")
      .replace(/^- /gm, "• ");
  }

  notifyNewActionItem(actionItem) {
    // عرض إشعار للمستخدم
    const notification = document.createElement("div");
    notification.className = "copilot-notification";
    notification.innerHTML = `
      <div class="notification-icon">
        <i data-lucide="check-square"></i>
      </div>
      <div class="notification-content">
        <strong>تم اكتشاف مهمة جديدة</strong>
        <p>${actionItem.task}</p>
        <small>المسند إلى: ${actionItem.assignedTo}</small>
      </div>
    `;

    document.body.appendChild(notification);

    // إضافة تأثير الظهور
    setTimeout(() => {
      notification.classList.add("show");
    }, 10);

    // إزالة بعد 5 ثواني
    setTimeout(() => {
      notification.classList.remove("show");
      setTimeout(() => notification.remove(), 300);
    }, 5000);
  }

  updateActionItemsUI() {
    const display = document.getElementById("actionItemsList");
    if (!display) return;

    // تحديث قائمة المهام
    const pendingItems = this.state.context.actionItems.filter(
      (item) => !item.completed
    );

    display.innerHTML = pendingItems
      .map(
        (item) => `
      <div class="action-item" data-id="${item.id}">
        <div class="task-checkbox">
          <input type="checkbox" id="task-${item.id}" ${
          item.completed ? "checked" : ""
        }>
        </div>
        <div class="task-details">
          <div class="task-text">${item.task}</div>
          <div class="task-meta">
            <span class="assignee">${item.assignedTo}</span>
            ${
              item.dueDate
                ? `<span class="due-date">${item.dueDate}</span>`
                : ""
            }
            <span class="priority-badge priority-${item.priority}">${
          item.priority
        }</span>
          </div>
        </div>
        <div class="task-actions">
          <button class="task-action-btn" onclick="window.aiOrchestrator?.features?.meetingCopilot?.completeTask('${
            item.id
          }')">
            <i data-lucide="check"></i>
          </button>
        </div>
      </div>
    `
      )
      .join("");

    // تحديث أيقونات Lucide
    if (window.lucide) {
      lucide.createIcons();
    }
  }

  async completeTask(taskId) {
    const task = this.state.context.actionItems.find(
      (item) => item.id === taskId
    );
    if (task) {
      task.completed = true;
      task.completedAt = Date.now();

      // تحديث السيرفر
      this.socket.emit("ai:copilot:task-completed", {
        roomId: this.roomId,
        taskId: taskId,
      });

      // تحديث الواجهة
      this.updateActionItemsUI();

      // إشعار
      this.showNotification(`تم إكمال المهمة: ${task.task}`);
    }
  }

  sendWelcomeMessage() {
    const welcomeMessage = `مرحباً! أنا مساعد الاجتماع وسأساعدك في:
1. تتبع المهام والمواعيد تلقائياً
2. الإجابة على أسئلة محتوى الاجتماع
3. تقديم ملخصات شخصية
4. تذكر النقاط الهامة

جرب أن تسألني: "من الحاضرين؟" أو "ما هي المهام المطروحة؟"`;

    this.addMessageToChat(welcomeMessage, "assistant");
  }

  calculateMeetingDuration() {
    const startTime =
      window.roomConfig?.room?.start_time || Date.now() - 300000; // 5 دقائق افتراضياً
    const durationMs = Date.now() - new Date(startTime).getTime();
    const hours = Math.floor(durationMs / 3600000);
    const minutes = Math.floor((durationMs % 3600000) / 60000);

    return `${hours} ساعة و ${minutes} دقيقة`;
  }

  updateMeetingStatus() {
    // تحديث حالة الاجتماع
    const duration = this.calculateMeetingDuration();
    const participantCount = this.state.context.participants.length;
    const taskCount = this.state.context.actionItems.filter(
      (item) => !item.completed
    ).length;

    // إضافة حدث للخط الزمني
    this.state.context.timeline.push({
      timestamp: Date.now(),
      description: `تحديث حالة: ${duration}، ${participantCount} مشارك، ${taskCount} مهام`,
    });

    // تقليل حجم الخط الزمني
    if (this.state.context.timeline.length > 50) {
      this.state.context.timeline.shift();
    }
  }

  getConversationContext() {
    // الحصول على سياق المحادثة الأخيرة
    const recentMessages = this.conversationHistory.slice(-5);
    return recentMessages
      .map((msg) => `${msg.role}: ${msg.content}`)
      .join("\n");
  }

  saveToConversationHistory(query, response) {
    this.conversationHistory.push(
      { role: "user", content: query, timestamp: Date.now() },
      { role: "assistant", content: response, timestamp: Date.now() }
    );

    // تقليل حجم التاريخ
    if (this.conversationHistory.length > 100) {
      this.conversationHistory.splice(0, 20);
    }

    // حفظ في التخزين المحلي
    localStorage.setItem(
      `copilot_history_${this.roomId}_${this.userId}`,
      JSON.stringify(this.conversationHistory)
    );
  }

  async loadConversationHistory() {
    try {
      const saved = localStorage.getItem(
        `copilot_history_${this.roomId}_${this.userId}`
      );
      if (saved) {
        this.conversationHistory = JSON.parse(saved);
      }
    } catch (error) {
      console.warn("⚠️ فشل تحميل تاريخ المحادثة:", error);
    }
  }

  saveConversationHistory() {
    try {
      localStorage.setItem(
        `copilot_history_${this.roomId}_${this.userId}`,
        JSON.stringify(this.conversationHistory)
      );

      // حفظ السياق
      localStorage.setItem(
        `copilot_context_${this.roomId}`,
        JSON.stringify(this.state.context)
      );
    } catch (error) {
      console.warn("⚠️ فشل حفظ تاريخ المحادثة:", error);
    }
  }

  toggleVoiceInput() {
    // تفعيل/إيقاف إدخال الصوت
    const micBtn = document.getElementById("copilotMicBtn");
    if (!micBtn) return;

    if (micBtn.classList.contains("recording")) {
      // إيقاف التسجيل
      micBtn.classList.remove("recording");
      micBtn.querySelector("i").setAttribute("data-lucide", "mic");
      this.stopVoiceRecognition();
    } else {
      // بدء التسجيل
      micBtn.classList.add("recording");
      micBtn.querySelector("i").setAttribute("data-lucide", "square");
      this.startVoiceRecognition();
    }

    if (window.lucide) {
      lucide.createIcons();
    }
  }

  startVoiceRecognition() {
    // استخدام Web Speech API للتعرف على الصوت
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      this.showNotification("المتصفح لا يدعم التعرف على الصوت");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang =
      this.state.preferences.language === "ar" ? "ar-SA" : "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      document.getElementById("copilotQueryInput").value = transcript;
      document.getElementById("copilotSendBtn").click();
    };

    recognition.onerror = (event) => {
      console.warn("⚠️ خطأ في التعرف على الصوت:", event.error);
      this.toggleVoiceInput(); // إيقاف التسجيل
    };

    recognition.onend = () => {
      this.toggleVoiceInput(); // إيقاف التسجيل
    };

    this.voiceRecognition = recognition;
    recognition.start();
  }

  stopVoiceRecognition() {
    if (this.voiceRecognition) {
      this.voiceRecognition.stop();
      this.voiceRecognition = null;
    }
  }

  showNotification(message) {
    const notification = document.createElement("div");
    notification.className = "copilot-toast";
    notification.textContent = message;

    document.body.appendChild(notification);

    setTimeout(() => {
      notification.classList.add("show");
    }, 10);

    setTimeout(() => {
      notification.classList.remove("show");
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }

  async generatePersonalSummary() {
    if (!this.state.preferences.sendPersonalSummary) return;

    const summary = `**ملخص الاجتماع الشخصي - ${new Date().toLocaleDateString()}**
    
المشاركون: ${this.state.context.participants.join(", ")}
المدة: ${this.calculateMeetingDuration()}

**المهام المسندة إليك:**
${
  this.state.context.actionItems
    .filter(
      (item) => item.assignedTo === window.currentUser?.name && !item.completed
    )
    .map(
      (item) =>
        `• ${item.task} ${item.dueDate ? `(بحلول ${item.dueDate})` : ""}`
    )
    .join("\n") || "لا توجد مهام مسندة إليك"
}

**الأسئلة التي طرحتها:**
${
  this.state.context.questions
    .filter((q) => q.asker === window.currentUser?.name)
    .map((q) => `• ${q.question}`)
    .join("\n") || "لم تطرح أي أسئلة"
}

**النقاط الهامة:**
${this.state.context.timeline
  .slice(-5)
  .map((event) => `• ${event.description}`)
  .join("\n")}`;

    // عرض الملخص
    this.addMessageToChat(summary, "assistant");

    // إرسال بالبريد إذا طلب المستخدم
    this.socket.emit("ai:copilot:send-summary", {
      roomId: this.roomId,
      userId: this.userId,
      summary: summary,
    });
  }
}
