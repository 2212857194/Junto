class ChatbotManager {
  constructor() {
    console.log("=== Chatbot Manager Initializing ===");
    this.isOpen = false;
    this.conversationHistory = [];
    this.currentLanguage = document.documentElement.lang || "ar";
    console.log("Initial language:", this.currentLanguage);
    this.initialize();
  }

  // translation helper
  t(key, fallback) {
    try {
      if (
        window.languageManager &&
        typeof window.languageManager.get === "function"
      ) {
        return window.languageManager.get(key) || fallback || key;
      }
      // fallback to global helper if available
      if (typeof window.t === "function") return window.t(key, fallback);
    } catch (e) {}
    return fallback || key;
  }

  initialize() {
    console.log("Initializing chatbot DOM elements...");
    // عناصر DOM
    this.fabButton = document.getElementById("chatbot-fab-button");
    this.chatbotWindow = document.getElementById("chatbot-window");
    this.closeButton = document.getElementById("chatbot-close");
    this.backdrop = document.getElementById("chatbot-backdrop");
    this.sendButton = document.getElementById("chatbot-send");
    this.inputField = document.getElementById("chatbot-input");
    this.messagesContainer = document.getElementById("chatbot-messages");

    console.log("DOM elements found:", {
      fabButton: !!this.fabButton,
      chatbotWindow: !!this.chatbotWindow,
      sendButton: !!this.sendButton,
      inputField: !!this.inputField,
      messagesContainer: !!this.messagesContainer,
    });

    // إضافة event listeners
    this.setupEventListeners();
    this.loadHistory();
    console.log("Chatbot initialized successfully");
  }

  setupEventListeners() {
    console.log("Setting up event listeners...");
    // فتح/إغلاق chatbot
    this.fabButton?.addEventListener("click", () => this.toggleChatbot());
    this.closeButton?.addEventListener("click", () => this.closeChatbot());
    this.backdrop?.addEventListener("click", () => this.closeChatbot());
    // Delegated handlers: ensure SPA-mounted or late-inserted DOM still responds
    document.addEventListener("click", (e) => {
      try {
        const t = e.target;
        if (t && t.closest && t.closest("#chatbot-fab-button")) {
          this.toggleChatbot();
          return;
        }
        if (t && t.closest && t.closest("#chatbot-close")) {
          this.closeChatbot();
          return;
        }
        if (t && t.closest && t.closest("#chatbot-backdrop")) {
          this.closeChatbot();
          return;
        }
        if (t && t.closest && t.closest("#chatbot-send")) {
          this.sendMessage();
          return;
        }
      } catch (err) {
        console.warn("Chatbot delegated click handler error", err);
      }
    });

    // إرسال رسالة
    this.sendButton?.addEventListener("click", () => this.sendMessage());
    this.inputField?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    // إغلاق بالزر ESC
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.isOpen) {
        this.closeChatbot();
      }
    });
    console.log("Event listeners setup complete");
  }

  toggleChatbot() {
    console.log("Toggling chatbot, current state:", this.isOpen);
    this.isOpen = !this.isOpen;

    if (this.isOpen) {
      console.log("Opening chatbot window");
      this.chatbotWindow.classList.remove("chatbot-hidden");
      this.chatbotWindow.classList.add("chatbot-visible");
      this.backdrop.style.display = "block";
      this.inputField.focus();

      // إضافة رسالة ترحيبية إذا لم يكن هناك رسائل
      const hasMessages = this.messagesContainer.children.length > 1;
      console.log("Has existing messages:", hasMessages);

      if (this.messagesContainer.children.length <= 1) {
        console.log("Adding welcome message");
        this.addWelcomeMessage();
      }

      // تحريك الشاشة للأسفل
      this.scrollToBottom();
      console.log("Chatbot opened successfully");
    } else {
      console.log("Closing chatbot");
      this.closeChatbot();
    }
  }

  closeChatbot() {
    console.log("Closing chatbot window");
    this.isOpen = false;
    this.chatbotWindow.classList.remove("chatbot-visible");
    this.chatbotWindow.classList.add("chatbot-hidden");
    this.backdrop.style.display = "none";
    this.inputField.value = "";
    console.log("Chatbot closed");
  }

  addWelcomeMessage() {
    console.log("Adding welcome message in language:", this.currentLanguage);
    const welcome = this.t(
      "user_dashboard.chatbot.welcome",
      "مرحباً! أنا المساعد الذكي لـ Junto. كيف يمكنني مساعدتك اليوم؟\n\n• إنشاء غرف الاجتماعات والانضمام إليها\n• إنشاء وإدارة مساحات العمل\n• حل مشاكل الصوت والفيديو\n• استخدام ميزات النظام المختلفة\n\nما الذي تود معرفته؟",
    );

    this.addMessage(welcome, "bot");
  }

  async sendMessage() {
    // Resolve the input element at call-time in case the SPA re-rendered the DOM
    const runtimeInput =
      document.getElementById("chatbot-input") || this.inputField;
    if (runtimeInput && runtimeInput !== this.inputField)
      this.inputField = runtimeInput;
    const raw =
      runtimeInput && runtimeInput.value !== undefined
        ? runtimeInput.value
        : "";
    const message = String(raw).trim();
    console.log("=== Sending Message ===");
    console.log(
      "Resolved input element:",
      !!runtimeInput,
      "raw length:",
      String(raw).length,
    );
    console.log("Message content:", message);
    console.log("Message length:", message.length);

    if (!message) {
      console.warn("Empty message, not sending");
      return;
    }

    // إضافة رسالة المستخدم
    this.addMessage(message, "user");
    try {
      if (runtimeInput) runtimeInput.value = "";
      if (this.inputField && this.inputField !== runtimeInput)
        this.inputField.value = "";
    } catch (e) {}

    // عرض مؤشر التحميل
    console.log("Showing loading indicator...");
    const loadingId = this.showLoadingIndicator();

    try {
      // إرسال للخادم
      console.log("Sending request to server...");
      console.log("Request payload:", {
        message: message,
        conversationId: this.getConversationId(),
      });

      const response = await fetch("/api/chatbot/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept-Language": this.currentLanguage,
        },
        body: JSON.stringify({
          message: message,
          conversationId: this.getConversationId(),
        }),
      });

      console.log("Server response status:", response.status);
      console.log(
        "Server response headers:",
        Object.fromEntries(response.headers.entries()),
      );

      const data = await response.json();
      console.log("Server response data:", {
        success: data.success,
        hasData: !!data.data,
        error: data.error,
      });

      // إخفاء مؤشر التحميل
      console.log("Hiding loading indicator:", loadingId);
      this.hideLoadingIndicator(loadingId);

      if (data.success) {
        console.log("Success! Adding bot message...");
        console.log("Bot response metadata:", {
          source: data.data.source,
          topic: data.data.topic,
          responseLength: data.data.response?.length,
        });

        this.addMessage(data.data.response, "bot", {
          source: data.data.source,
          topic: data.data.topic,
        });

        // حفظ في التاريخ المحلي
        this.saveToHistory(message, data.data.response);
        console.log("Message saved to history");
      } else {
        console.error("Server returned error:", data.error);
        this.addErrorMessage(
          data.error ||
            this.t("user_dashboard.chatbot.send_error", "حدث خطأ في الإرسال"),
        );
      }
    } catch (error) {
      console.error("Chatbot Error:", error);
      console.error("Error details:", {
        name: error.name,
        message: error.message,
        stack: error.stack,
      });

      this.hideLoadingIndicator(loadingId);
      this.addErrorMessage(
        this.t(
          "user_dashboard.chatbot.unable_connect",
          "تعذر الاتصال بالخادم. يرجى المحاولة مرة أخرى.",
        ),
      );
    }
  }

  showLoadingIndicator() {
    console.log("Creating loading indicator...");
    const loadingId = "loading-" + Date.now();
    const loadingHTML = `
      <div id="${loadingId}" class="chatbot-message-container chatbot-loading">
        <div class="chatbot-message-avatar chatbot-blue-bg">
          <i class="fas fa-robot chatbot-message-icon"></i>
        </div>
        <div class="chatbot-message-content">
          <div class="chatbot-message-bubble chatbot-glass">
            <div class="chatbot-typing-indicator">
              <span></span><span></span><span></span>
            </div>
          </div>
        </div>
      </div>
    `;

    this.messagesContainer.insertAdjacentHTML("beforeend", loadingHTML);
    this.scrollToBottom();
    console.log("Loading indicator shown with ID:", loadingId);
    return loadingId;
  }

  hideLoadingIndicator(loadingId) {
    console.log("Hiding loading indicator:", loadingId);
    const element = document.getElementById(loadingId);
    if (element) {
      element.remove();
      console.log("Loading indicator removed");
    } else {
      console.warn("Loading indicator element not found:", loadingId);
    }
  }

  addMessage(text, sender, metadata = {}) {
    console.log("=== Adding Message ===");
    console.log("Sender:", sender);
    console.log("Text length:", text.length);
    console.log("Metadata:", metadata);

    const messageId = "msg-" + Date.now();
    const time = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const messageHTML = `
      <div id="${messageId}" class="chatbot-message-container">
        <div class="chatbot-message-avatar ${
          sender === "user" ? "chatbot-user-avatar" : "chatbot-blue-bg"
        }">
          <i class="fas ${
            sender === "user" ? "fa-user" : "fa-robot"
          } chatbot-message-icon"></i>
        </div>
        <div class="chatbot-message-content">
          <div class="chatbot-message-bubble chatbot-glass ${
            sender === "user" ? "chatbot-user-bubble" : ""
          }">
            <p class="chatbot-message-text">${this.escapeHtml(text)}</p>
            ${
              metadata.topic
                ? `<small class="chatbot-topic">${metadata.topic}</small>`
                : ""
            }
          </div>
          <p class="chatbot-message-time">${time}</p>
        </div>
      </div>
    `;

    this.messagesContainer.insertAdjacentHTML("beforeend", messageHTML);
    this.scrollToBottom();

    // إضافة للذاكرة المحلية
    this.conversationHistory.push({
      id: messageId,
      text: text,
      sender: sender,
      time: time,
      metadata: metadata,
    });

    console.log("Message added with ID:", messageId);
    return messageId;
  }

  addErrorMessage(errorText) {
    console.error("Adding error message:", errorText);
    this.addMessage(
      this.currentLanguage === "ar" ? `❌ ${errorText}` : `❌ ${errorText}`,
      "bot",
      { error: true },
    );
  }

  scrollToBottom() {
    console.log("Scrolling to bottom...");
    setTimeout(() => {
      this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
      console.log("Scroll position:", this.messagesContainer.scrollTop);
    }, 100);
  }

  escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML.replace(/\n/g, "<br>");
  }

  getConversationId() {
    // استخدام معرف المستخدم أو إنشاء معرف مؤقت
    const userId = window.userData?.id;
    const conversationId = userId || "temp-" + Date.now();
    console.log("Generated conversation ID:", conversationId);
    return conversationId;
  }

  saveToHistory(userMessage, botResponse) {
    console.log("Saving to local storage history...");
    const history = JSON.parse(localStorage.getItem("chatbot_history") || "[]");

    const historyEntry = {
      user: userMessage,
      bot: botResponse,
      timestamp: new Date().toISOString(),
      language: this.currentLanguage,
    };

    history.push(historyEntry);

    // حفظ آخر 50 محادثة فقط
    if (history.length > 50) {
      console.log("History limit reached, removing oldest entry");
      history.shift();
    }

    localStorage.setItem("chatbot_history", JSON.stringify(history));
    console.log("History saved, total entries:", history.length);
  }

  async loadHistory() {
    console.log("Loading conversation history from server...");
    try {
      const response = await fetch("/api/chatbot/history", {
        credentials: "include",
      });
      console.log("History API response status:", response.status);

      if (response.status === 401) {
        console.warn("Failed to load history, unauthorized (401)");
        return;
      }

      if (response.ok) {
        let data = null;
        try {
          data = await response.json();
        } catch (e) {
          console.error(
            "History API returned non-JSON body:",
            await response.text(),
          );
          return;
        }

        console.log("History API response data:", {
          success: data.success,
          dataLength: data.data?.length,
        });

        if (data.success) {
          this.conversationHistory = data.data;
          console.log("History loaded:", data.data?.length || 0, "records");
        }
      } else {
        console.warn("Failed to load history, status:", response.status);
      }
    } catch (error) {
      console.error("Error loading conversation history:", error);
    }
  }

  // تنظيف سجل المحادثات
  async clearHistory() {
    console.log("=== Clearing History ===");
    try {
      const response = await fetch("/api/chatbot/history", {
        method: "DELETE",
        credentials: "include",
      });

      console.log("Clear history response status:", response.status);

      if (response.status === 401) {
        console.warn("Clear history unauthorized (401)");
        return false;
      }

      if (response.ok) {
        localStorage.removeItem("chatbot_history");
        this.conversationHistory = [];
        console.log("History cleared successfully");
        return true;
      } else {
        let errorData = null;
        try {
          errorData = await response.json();
        } catch (e) {
          errorData = await response.text();
        }
        console.error("Failed to clear history:", errorData);
      }
    } catch (error) {
      console.error("Error clearing history:", error);
    }
    return false;
  }
}

// Do NOT auto-initialize Chatbot on import. Export explicit init/destroy functions
// so Page lifecycles can control setup and teardown.
let _chatbotInstance = null;
export function initializeChatbot() {
  if (_chatbotInstance) return _chatbotInstance;
  try {
    _chatbotInstance = new ChatbotManager();
    window.chatbot = _chatbotInstance;
    console.log("Chatbot initialized and attached to window.chatbot");
    return _chatbotInstance;
  } catch (error) {
    console.error("Failed to initialize chatbot:", error);
    return null;
  }
}

export function destroyChatbot() {
  try {
    if (_chatbotInstance && typeof _chatbotInstance.destroy === "function") {
      _chatbotInstance.destroy();
    }
  } catch (e) {
    console.warn("destroyChatbot failed", e);
  }
  _chatbotInstance = null;
  try {
    delete window.chatbot;
  } catch (e) {}
}

// legacy alias
if (typeof window !== "undefined") window.initializeChatbot = initializeChatbot;
