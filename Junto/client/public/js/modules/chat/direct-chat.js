// client/public/js/modules/chat/direct-chat.js
import { getSocketManager } from "../socket/socket-manager.js";

export class DirectChat {
  constructor(chatId, currentUserId, otherUserId) {
    console.log("🔄 DirectChat: constructor called");

    // تنظيف المثيل السابق إن وجد
    if (window.activeDirectChat && window.activeDirectChat.cleanup) {
      window.activeDirectChat.cleanup();
    }

    console.log(
      `📋 DirectChat: Parameters - chatId: ${chatId}, currentUserId: ${currentUserId}, otherUserId: ${otherUserId}`,
    );

    this.chatId = chatId; // DM_user1_user2
    // prefer the passed id, fallback to the global set by server-rendered template
    this.currentUserId = currentUserId || window.CURRENT_USER_ID || null;
    this.recipientId = otherUserId; // ID الطرف الآخر
    console.log(
      `👥 DirectChat: Chat between ${currentUserId} and ${otherUserId}`,
    );

    this.socket = null; // will be initialized in init()
    console.log("🔌 DirectChat: Socket will be initialized in init()");

    this.messages = [];
    this.firstUnreadMessageId = null;
    console.log("📦 DirectChat: Messages array initialized");

    // New state for advanced DM features
    this.replyToMessage = null;
    this.editingMessage = null;
    this.attachmentFiles = [];
    this.isTyping = false;
    this.typingTimeout = null;
    this._eventsAttached = false;

    // 💡 التعديل: إزالة جلب عناصر DOM من هنا
    this.chatMessagesContainer = null;
    this.messageInput = null;
    this.sendButton = null;
    // rendering state
    this._renderedCount = 0; // number of messages already rendered in DOM
    this._lastRenderedDate = null; // track last message date string for separators

    // 💡 التعديل: إزالة استدعاء this.init() من هنا.
    // يجب أن تُستدعى يدوياً بعد حقن الـ DOM

    // حفظ المرجع في window للوصول إليه من الكونسول
    window.activeDirectChat = this;
  }

  // Helper to wait for DOM ready with timeout
  async _waitForDomReady(timeout = 3000) {
    if (
      document.readyState === "complete" ||
      document.readyState === "interactive"
    )
      return;
    return new Promise((resolve) => {
      const onReady = () => {
        clearTimeout(timer);
        document.removeEventListener("DOMContentLoaded", onReady);
        resolve();
      };
      document.addEventListener("DOMContentLoaded", onReady);
      const timer = setTimeout(() => {
        document.removeEventListener("DOMContentLoaded", onReady);
        resolve();
      }, timeout);
    });
  }

  setupDomElements() {
    // Prefer locating elements within the chat-specific container to avoid
    // collisions when multiple chat fragments exist in the DOM.
    let container = null;

    try {
      // Try to find container by data-chat-id (set on .chat-container-inner)
      if (this.chatId) {
        container = document.querySelector(
          `.chat-container-inner[data-chat-id="${this.chatId}"]`,
        );
      }

      // Fallback to common wrapper id if present
      if (!container)
        container = document.getElementById("chat-messages-wrapper");

      // Final fallback to the main chat content area
      if (!container)
        container =
          document.getElementById("chat-main-content") ||
          document.querySelector(".chat-main-content") ||
          null;
    } catch (e) {
      container = null;
    }

    // keep reference to container for later use
    this._containerElement = container;

    // Query inside container first, then fall back to global selectors
    if (container) {
      this.chatMessagesContainer =
        container.querySelector("#chat-messages") ||
        container.querySelector(".chat-messages") ||
        document.querySelector(".chat-messages") ||
        null;
      this.messageInput =
        container.querySelector("#message-input") ||
        container.querySelector(".chat-textarea") ||
        document.getElementById("message-input") ||
        document.querySelector(".chat-textarea") ||
        null;
      this.sendButton =
        container.querySelector("#send-button") ||
        container.querySelector(".send-button") ||
        document.getElementById("send-button") ||
        document.querySelector(".send-button") ||
        null;
    } else {
      this.chatMessagesContainer =
        document.getElementById("chat-messages") ||
        document.querySelector(".chat-messages");
      this.messageInput =
        document.getElementById("message-input") ||
        document.querySelector(".chat-textarea") ||
        null;
      this.sendButton =
        document.getElementById("send-button") ||
        document.querySelector(".send-button") ||
        null;
    }

    // If recipientId wasn't passed to constructor, try to read it from DOM dataset
    try {
      if (!this.recipientId && this._containerElement) {
        let otherId = null;
        if (this._containerElement.dataset) {
          otherId =
            this._containerElement.dataset.otherUserId ||
            this._containerElement.dataset.otheruserId ||
            this._containerElement.dataset.other;
        }
        if (!otherId && this._containerElement.getAttribute) {
          otherId =
            this._containerElement.getAttribute("data-other-user-id") ||
            this._containerElement.getAttribute("data-otheruserid");
        }
        if (otherId) this.recipientId = String(otherId);
      }
    } catch (e) {
      // ignore
    }

    // If still missing, try to infer recipientId from chatId (e.g., DM_user1_user2)
    try {
      if (!this.recipientId && this.chatId && this.currentUserId) {
        const parts = String(this.chatId)
          .split(/[_:\-]/)
          .filter(Boolean);
        const uuidRe =
          /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
        for (const p of parts) {
          if (!p) continue;
          // only accept uuid-like parts
          if (!uuidRe.test(p)) continue;
          if (String(p) !== String(this.currentUserId)) {
            this.recipientId = String(p);
            break;
          }
        }
      }
    } catch (e) {
      // ignore
    }

    // تحقق من العناصر
    if (!this.chatMessagesContainer) {
      console.error("❌ chat-messages element not found");
      return false;
    }
    if (!this.messageInput) {
      console.error("❌ message-input element not found");
      return false;
    }

    return true;
  }

  // Create or locate composer helper elements (attach button, emoji button, hidden file input)
  ensureComposerHelpers() {
    try {
      const composer =
        document.querySelector(".chat-composer") ||
        document.querySelector(".chat-input-area") ||
        null;
      if (!composer) return;

      // Attach button
      this.attachButton =
        composer.querySelector("#dm-attach-btn") ||
        composer.querySelector("#chat-attach-btn");
      if (!this.attachButton) {
        this.attachButton = document.createElement("button");
        this.attachButton.id = "dm-attach-btn";
        this.attachButton.type = "button";
        this.attachButton.className = "btn attach-btn";
        this.attachButton.title = "Attach file";
        this.attachButton.innerHTML = '<i class="fas fa-paperclip"></i>';
        composer.insertBefore(this.attachButton, composer.firstChild);
      }
      // ensure click opens file input
      if (this.attachButton && !this._attachBtnCreated) {
        this._boundAttachClick = (e) => {
          e.preventDefault();
          if (this.fileInput) this.fileInput.click();
        };
        this.attachButton.addEventListener("click", this._boundAttachClick);
        this._attachBtnCreated = true;
      }

      // Emoji button
      this.emojiButton =
        composer.querySelector("#dm-emoji-btn") ||
        composer.querySelector("#emoji-btn");
      if (!this.emojiButton) {
        this.emojiButton = document.createElement("button");
        this.emojiButton.id = "dm-emoji-btn";
        this.emojiButton.type = "button";
        this.emojiButton.className = "btn emoji-btn";
        this.emojiButton.title = "Emoji";
        this.emojiButton.innerHTML = '<i class="far fa-smile"></i>';
        composer.insertBefore(this.emojiButton, composer.firstChild);
      }

      // Hidden file input
      this.fileInput =
        document.getElementById("dm-file-upload-input") ||
        document.getElementById("file-upload-input");
      if (!this.fileInput) {
        this.fileInput = document.createElement("input");
        this.fileInput.type = "file";
        this.fileInput.id = "dm-file-upload-input";
        this.fileInput.style.display = "none";
        this.fileInput.multiple = true;
        document.body.appendChild(this.fileInput);
      }
      // attach change handler if not attached
      if (this.fileInput && !this._fileInputCreated) {
        this._boundFileInputChange = (e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) {
            // validate sizes (10MB max each)
            const MAX_SIZE = 10 * 1024 * 1024;
            const valid = files.filter((f) => f.size <= MAX_SIZE);
            if (valid.length !== files.length) {
              console.warn(
                "DirectChat: some files were too large and were skipped",
              );
            }
            this.attachmentFiles = (this.attachmentFiles || []).concat(valid);
            this.renderAttachmentPreview && this.renderAttachmentPreview();
          }
          e.target.value = "";
        };
        this.fileInput.addEventListener("change", this._boundFileInputChange);
        this._fileInputCreated = true;
      }
    } catch (e) {
      console.warn("DirectChat.ensureComposerHelpers error", e);
    }
  }

  async init() {
    console.log("🔄 DirectChat: init() called");

    // Ensure socket manager / socket is initialized
    try {
      const manager = getSocketManager();
      this.socket = await manager.initializeSocket();
    } catch (err) {
      console.error("DirectChat: failed to initialize socket manager", err);
      return;
    }

    // wait for DOM to be ready and try locating essential elements
    await this._waitForDomReady(3000);
    let attempts = 0;
    while (attempts < 3 && !this.setupDomElements()) {
      await new Promise((r) => setTimeout(r, 250));
      attempts++;
    }
    if (!this.setupDomElements()) {
      console.error(
        "DirectChat: Required DOM elements not found after retries",
      );
      return;
    }

    console.log(`💬 DirectChat: Initializing Direct Chat: ${this.chatId}`);

    this.attachEventListeners();
    // setup socket driven listeners
    this.listenForSocketEvents();
    await this.loadMessages();
    console.log("✅ DirectChat: Messages loaded");

    // الانضمام إلى غرفة Socket.IO
    console.log("🚀 DirectChat: Emitting dm:join event");
    this.socket.emit("dm:join", {
      chatId: this.chatId,
      userId: this.currentUserId,
    });
    console.log("✅ DirectChat: Joined DM room");

    // التمرير إلى آخر رسالة مقروءة أو آخر رسالة
    if (this.firstUnreadMessageId) {
      console.log("🔍 DirectChat: Scrolling to first unread message");
      this.scrollToFirstUnread();
    } else {
      console.log("⬇️ DirectChat: Scrolling to bottom");
      this.scrollToBottom();
    }

    // وضع علامة "مقروءة"
    console.log("📖 DirectChat: Marking messages as read...");
    this.markMessagesAsRead();
    console.log("✅ DirectChat: Messages marked as read");

    console.log("🎉 DirectChat: Initialization completed successfully");
  }

  // في direct-chat.js - تحديث دالة attachEventListeners
  attachEventListeners() {
    console.log("🔄 DirectChat: attachEventListeners() called");

    // إزالة المستمعات القديمة إن وجدت
    const oldSendButton = document.getElementById("send-button");
    if (oldSendButton && oldSendButton._clickHandler) {
      oldSendButton.removeEventListener("click", oldSendButton._clickHandler);
    }

    // ✅ إضافة مستمع الأحداث لزر الإرسال (نسخة جديدة)
    const sendButton = document.getElementById("send-button");
    if (sendButton) {
      console.log("✅ DirectChat: Found send button, adding click listener");

      // حفظ المرجع للدالة لإزالتها لاحقاً
      sendButton._clickHandler = this.sendMessage.bind(this);
      sendButton.addEventListener("click", sendButton._clickHandler);

      // إضافة اختبار مباشر
      sendButton.addEventListener("click", () => {
        console.log("🔘 DirectChat: Send button clicked (test handler)");
      });
    } else {
      console.error("❌ DirectChat: Could not find send button");
      // محاولة ثانية بعد تأخير
      setTimeout(() => {
        const retryButton = document.getElementById("send-button");
        if (retryButton) {
          console.log("🔄 DirectChat: Found send button on retry");
          retryButton._clickHandler = this.sendMessage.bind(this);
          retryButton.addEventListener("click", retryButton._clickHandler);
        }
      }, 500);
    }

    // ✅ إضافة مستمع الأحداث لحقل الإدخال
    if (this.messageInput) {
      console.log("⌨️ DirectChat: Adding keydown listener to message input");

      // إزالة المستمع القديم
      this.messageInput.removeEventListener(
        "keydown",
        this._inputKeydownHandler,
      );

      // إنشاء مستمع جديد وحفظ المرجع
      this._inputKeydownHandler = (e) => {
        console.log(
          `⌨️ DirectChat: Key pressed - ${e.key}, Shift: ${e.shiftKey}`,
        );

        if (e.key === "Enter" && !e.shiftKey) {
          console.log(
            "⏎ DirectChat: Enter pressed (without Shift), sending message",
          );
          e.preventDefault();
          this.sendMessage();
        }
      };

      this.messageInput.addEventListener("keydown", this._inputKeydownHandler);

      // 📝 تعديل الارتفاع تلقائياً
      console.log(
        "📝 DirectChat: Adding input listener for auto-resize with max height",
      );

      this.messageInput.removeEventListener("input", this._inputHandler);
      this._inputHandler = () => {
        this.messageInput.style.height = "auto";
        this.messageInput.style.height =
          Math.min(this.messageInput.scrollHeight, 120) + "px";
      };

      this.messageInput.addEventListener("input", this._inputHandler);
    } else {
      console.error("❌ DirectChat: Message input not found");
    }

    // Ensure composer helper elements exist
    this.ensureComposerHelpers();

    // Typing indicator: send typing events when user types
    if (this.messageInput && !this._typingAttached) {
      this.messageInput.addEventListener("input", () => this.handleTyping());
      this._typingAttached = true;
    }

    // Attach file input handler
    if (this.fileInput && !this._fileInputAttached && !this._fileInputCreated) {
      this.fileInput.addEventListener("change", (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) {
          this.attachmentFiles = this.attachmentFiles.concat(files);
          this.renderAttachmentPreview && this.renderAttachmentPreview();
        }
        e.target.value = "";
      });
      this._fileInputAttached = true;
    }

    // Attach attach button
    if (
      this.attachButton &&
      !this._attachBtnAttached &&
      !this._attachBtnCreated
    ) {
      this._boundAttachBtnClick = (e) => {
        e.preventDefault();
        if (this.fileInput) this.fileInput.click();
      };
      this.attachButton.addEventListener("click", this._boundAttachBtnClick);
      this._attachBtnAttached = true;
    }
    if (this.attachButton && this._boundAttachBtnClick) {
      try {
        this.attachButton.removeEventListener(
          "click",
          this._boundAttachBtnClick,
        );
      } catch (e) {}
      this._boundAttachBtnClick = null;
      this._attachBtnAttached = false;
    }

    // Emoji button to toggle panel
    if (this.emojiButton && !this._emojiBtnAttached) {
      this.emojiButton.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleEmojiPanel(this.emojiButton);
      });
      this._emojiBtnAttached = true;
    }

    // Message container delegation: context menu, reaction click
    if (this.chatMessagesContainer && !this._msgContainerAttached) {
      this._boundMsgContainerClick = (e) => {
        const msgEl = e.target.closest(".message-item");
        if (!msgEl) return;
        const messageId = msgEl.dataset.messageId;
        const message = this.messages.find(
          (m) => String(m.message_id) === String(messageId),
        );

        // Click on inline message menu button (•••) -> toggle the inline menu
        const menuBtn = e.target.closest(".msg-menu-btn");
        if (menuBtn) {
          e.stopPropagation();
          const ctx = msgEl.querySelector(".message-context-menu");
          if (ctx) {
            const isHidden = ctx.getAttribute("aria-hidden") !== "false";
            // hide any other open menus
            this.chatMessagesContainer
              .querySelectorAll('.message-context-menu[aria-hidden="false"]')
              .forEach((m) => m.setAttribute("aria-hidden", "true"));
            // toggle this one
            ctx.setAttribute("aria-hidden", isHidden ? "false" : "true");
            return;
          }
        }

        // Handle clicks on inline message-context-menu actions
        const menuActionBtn = e.target.closest(
          ".message-context-menu button[data-action]",
        );
        if (menuActionBtn) {
          const action = menuActionBtn.dataset.action;
          switch (action) {
            case "reply":
              this.setReplyTo(message);
              break;
            case "edit":
              this.setEditMode(message);
              break;
            case "delete":
              this.deleteMessage(message.message_id);
              break;
            case "pin":
              this.togglePin(message.message_id);
              break;
            case "react":
              this.showReactionPicker(menuActionBtn, message.message_id);
              break;
            case "copy":
              try {
                const text = message.message_text || message.content || "";
                navigator.clipboard && navigator.clipboard.writeText
                  ? navigator.clipboard.writeText(text)
                  : document.execCommand("copy");
              } catch (e) {}
              break;
          }
          // hide after action
          const parentMenu = menuActionBtn.closest(".message-context-menu");
          if (parentMenu) parentMenu.setAttribute("aria-hidden", "true");
          return;
        }

        // Reaction quick press (shift+click on message body)
        if (e.target.closest(".message-body") && e.shiftKey) {
          // Open reaction picker anchored to this element
          this.showReactionPicker(e.currentTarget, messageId);
          return;
        }

        // Attachment image click -> open viewer
        if (
          e.target &&
          e.target.classList &&
          (e.target.classList.contains("dm-attachment-img") ||
            e.target.classList.contains("attach-thumb"))
        ) {
          const url = e.target.dataset.url || e.target.src;
          if (url) this.openMediaViewer(url);
          return;
        }

        // Right click / long press show context menu
        if (e.type === "contextmenu" || e.button === 2) {
          e.preventDefault();
          this.showMessageMenu(e, message);
        }
      };
      // support right-click
      this._boundMsgContainerContext = (e) => {
        const msgEl = e.target.closest(".message-item");
        if (!msgEl) return;
        const messageId = msgEl.dataset.messageId;
        const message = this.messages.find(
          (m) => String(m.message_id) === String(messageId),
        );
        this.showMessageMenu(e, message);
      };
      this.chatMessagesContainer.addEventListener(
        "click",
        this._boundMsgContainerClick,
      );
      this.chatMessagesContainer.addEventListener(
        "contextmenu",
        this._boundMsgContainerContext,
      );
      this._msgContainerAttached = true;
    }
  }

  // cleanup socket handlers and DOM listeners without disconnecting the global socket
  cleanup() {
    try {
      if (this.socket) {
        try {
          this.socket.emit("dm:leave", {
            chatId: this.chatId,
            userId: this.currentUserId,
          });
        } catch (e) {}

        if (Array.isArray(this._socketHandlers)) {
          this._socketHandlers.forEach(({ event, handler }) => {
            try {
              this.socket.off && this.socket.off(event, handler);
            } catch (e) {}
          });
        }
      }

      // remove DOM handlers
      const sendBtn = document.getElementById("send-button");
      if (sendBtn && sendBtn._clickHandler) {
        sendBtn.removeEventListener("click", sendBtn._clickHandler);
        delete sendBtn._clickHandler;
      }

      // remove attach/file handlers if created by this instance
      if (this.attachButton && this._boundAttachClick) {
        try {
          this.attachButton.removeEventListener(
            "click",
            this._boundAttachClick,
          );
        } catch (e) {}
        this._boundAttachClick = null;
        this._attachBtnCreated = false;
      }
      if (this.fileInput && this._boundFileInputChange) {
        try {
          this.fileInput.removeEventListener(
            "change",
            this._boundFileInputChange,
          );
        } catch (e) {}
        this._boundFileInputChange = null;
        this._fileInputCreated = false;
      }

      if (this.messageInput && this._inputKeydownHandler) {
        this.messageInput.removeEventListener(
          "keydown",
          this._inputKeydownHandler,
        );
      }
      if (this.messageInput && this._inputHandler) {
        this.messageInput.removeEventListener("input", this._inputHandler);
      }

      if (this.chatMessagesContainer && this._boundMsgContainerClick) {
        try {
          this.chatMessagesContainer.removeEventListener(
            "click",
            this._boundMsgContainerClick,
          );
        } catch (e) {}
        this._boundMsgContainerClick = null;
      }
      if (this.chatMessagesContainer && this._boundMsgContainerContext) {
        try {
          this.chatMessagesContainer.removeEventListener(
            "contextmenu",
            this._boundMsgContainerContext,
          );
        } catch (e) {}
        this._boundMsgContainerContext = null;
      }

      // clear active global reference
      if (window.activeDirectChat === this) window.activeDirectChat = null;
    } catch (e) {
      console.warn("DirectChat cleanup error", e);
    }
  }

  async sendMessage() {
    console.log("🔄 DirectChat: sendMessage() called");

    // 🔴 فحص وجود حقل الإدخال في البداية
    if (!this.messageInput) {
      console.error("❌ DirectChat: messageInput is not available");
      return;
    }

    const text = this.messageInput.value.trim();
    console.log(`📝 DirectChat: Message text to send: "${text}"`);

    if (!text && (!this.attachmentFiles || this.attachmentFiles.length === 0)) {
      console.warn("⚠️ DirectChat: Cannot send empty message");
      return;
    }

    if (!this.recipientId) {
      console.error(
        "❌ DirectChat: Cannot send message - recipientId is missing",
      );
      return;
    }

    const clientMessageId = this.generateClientMessageId();
    console.log(
      `🆔 DirectChat: Generated client message ID: ${clientMessageId}`,
    );
    // If editing existing message, perform edit flow
    if (this.editingMessage) {
      const messageId = this.editingMessage.message_id;
      try {
        const updated = await this.editMessage(messageId, text);
        // update locally
        const idx = this.messages.findIndex(
          (m) => String(m.message_id) === String(messageId),
        );
        if (idx !== -1)
          this.messages[idx] = { ...this.messages[idx], ...updated };
        this.renderMessages();
        this.scrollToBottom();
      } catch (e) {
        console.error("❌ DirectChat: edit failed", e);
      }
      this.editingMessage = null;
      this.renderEditMode();
      if (this.messageInput) this.messageInput.value = "";
      this.cancelReply();
      return;
    }

    // Prepare optimistic temporary message
    const tempMessage = {
      message_id: `temp-${clientMessageId}`,
      client_message_id: clientMessageId,
      message_text: text,
      sender_id: this.currentUserId,
      sender: {
        full_name: "أنت",
        avatar_url: "/assets/images/avatars/default.svg",
      },
      created_at: new Date().toISOString(),
      is_read: false,
      status: "sending",
      reactions: [],
      reply_to: this.replyToMessage || null,
      attachments: (this.attachmentFiles || []).map((f) => ({
        file_name: f.name,
        file_type: f.type,
        file_size: f.size,
        file_url: URL.createObjectURL(f),
      })),
    };

    this.messages.push(tempMessage);
    this.renderMessages();
    this.scrollToBottom();

    // If there are attachments, upload them first
    let uploadedAttachments = [];
    if (this.attachmentFiles && this.attachmentFiles.length > 0) {
      try {
        uploadedAttachments = await this.handleFileUpload();
      } catch (e) {
        console.error("❌ DirectChat: Attachment upload failed", e);
        // remove temp
        this.messages = this.messages.filter(
          (m) => m.message_id !== tempMessage.message_id,
        );
        this.renderMessages();
        return;
      }
    }

    // Emit via socket
    try {
      this.socket.emit("dm:send_message", {
        chatId: this.chatId,
        senderId: this.currentUserId,
        recipientId: this.recipientId,
        messageText: text,
        clientMessageId: clientMessageId,
        reply_to_message_id: this.replyToMessage?.message_id || null,
        attachments: uploadedAttachments,
      });
    } catch (e) {
      console.error("❌ DirectChat: socket emit failed", e);
    }

    // clear input and preview
    if (this.messageInput) {
      this.messageInput.value = "";
      this.messageInput.style.height = "auto";
      this.messageInput.focus();
    }
    this.cancelReply();
    this.renderAttachmentPreview && this.renderAttachmentPreview();
  }

  listenForSocketEvents() {
    console.log("🔄 DirectChat: listenForSocketEvents() called");

    this.socket.on("dm:new_message", (message) => {
      console.log("📨 DirectChat: Received dm:new_message event:", message);
      this.handleNewMessage(message);
    });

    this.socket.on("dm:read_receipt", (data) => {
      console.log("✅ DirectChat: Received dm:read_receipt event:", data);
      if (data.chatId === this.chatId && data.readerId !== this.currentUserId) {
        console.log("👁️ DirectChat: Recipient read the messages");
        this.updateReadReceipts();
      } else {
        console.log(
          "ℹ️ DirectChat: Read receipt not for this chat or from self",
        );
      }
    });

    // Typing indicator for DMs
    this.socket.on("dm:typing", (data) => {
      try {
        if (!data || data.chatId !== this.chatId) return;
        const el = document.querySelector(".dm-typing-indicator");
        if (!el) {
          const composer =
            document.querySelector(".chat-composer") ||
            document.querySelector(".chat-input-area");
          if (!composer) return;
          const indicator = document.createElement("div");
          indicator.className = "dm-typing-indicator";
          indicator.textContent = "";
          composer.parentNode.insertBefore(indicator, composer);
        }
        const name = data.userName || "User";
        const indicatorEl = document.querySelector(".dm-typing-indicator");
        if (data.typing) {
          indicatorEl.textContent = `${name} يكتب...`;
        } else {
          indicatorEl.textContent = "";
        }
      } catch (e) {
        console.warn("dm:typing handler error", e);
      }
    });

    // إضافة معالج للأخطاء
    this.socket.on("connect_error", (error) => {
      console.error("❌ DirectChat: Socket connection error:", error);
    });

    this.socket.on("connect", () => {
      console.log("✅ DirectChat: Socket connected");
    });

    // Reactions and edit/delete/pin events for DMs
    this.socket.on("dm:reaction_added", ({ messageId, reaction }) => {
      const idx = this.messages.findIndex((m) => m.message_id === messageId);
      if (idx !== -1) {
        const msg = this.messages[idx];
        msg.reactions = msg.reactions || [];
        msg.reactions.push(reaction);
        this.renderMessages();
      }
    });

    this.socket.on("dm:reaction_removed", ({ messageId, emoji }) => {
      const idx = this.messages.findIndex((m) => m.message_id === messageId);
      if (idx !== -1) {
        const msg = this.messages[idx];
        msg.reactions = (msg.reactions || []).filter((r) => r.emoji !== emoji);
        this.renderMessages();
      }
    });

    this.socket.on("dm:message_edited", (updated) => {
      const idx = this.messages.findIndex(
        (m) => m.message_id === updated.message_id,
      );
      if (idx !== -1) {
        this.messages[idx] = { ...this.messages[idx], ...updated };
        this.renderMessages();
      }
    });

    this.socket.on("dm:message_deleted", ({ messageId }) => {
      const idx = this.messages.findIndex((m) => m.message_id === messageId);
      if (idx !== -1) {
        this.messages[idx].is_deleted = true;
        this.renderMessages();
      }
    });

    this.socket.on("dm:message_pinned", (message) => {
      const idx = this.messages.findIndex(
        (m) => m.message_id === message.message_id,
      );
      if (idx !== -1) {
        this.messages[idx] = { ...this.messages[idx], ...message };
        this.renderMessages();
      }
    });

    this.socket.on("dm:message_unpinned", ({ messageId }) => {
      const idx = this.messages.findIndex((m) => m.message_id === messageId);
      if (idx !== -1) {
        this.messages[idx].is_pinned = false;
        this.renderMessages();
      }
    });

    console.log("✅ DirectChat: Socket event listeners set up");
  }

  async loadMessages() {
    console.log("🔄 DirectChat: loadMessages() called");
    try {
      const token = localStorage.getItem("access_token");
      console.log("🔑 DirectChat: Token exists:", !!token);

      console.log(
        `🚀 DirectChat: Fetching messages from /api/v1/chat/dm/${this.chatId}/messages`,
      );
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      headers.Accept = "application/json";

      const res = await fetch(`/api/v1/chat/dm/${this.chatId}/messages`, {
        headers,
        credentials: "include",
        cache: "no-store",
      });

      console.log(`📥 DirectChat: Messages response status: ${res.status}`);

      if (!res.ok) {
        console.error(
          `❌ DirectChat: Failed to load messages, status: ${res.status}`,
        );
        throw new Error(`Failed to load direct messages: ${res.status}`);
      }

      const data = await res.json();
      console.log("📦 DirectChat: Messages data received:", data);

      if (data.success && data.messages) {
        console.log(`✅ DirectChat: Loaded ${data.messages.length} messages`);
        this.messages = data.messages;
        this.firstUnreadMessageId = data.firstUnreadMessageId;
        this.renderMessages();
      } else {
        console.warn("⚠️ DirectChat: No messages found or success is false");
      }
    } catch (error) {
      console.error("❌ DirectChat: Error loading direct messages:", error);
    }
  }

  // Try to resolve a user's display name via cache or API fallback
  async resolveUserName(userId) {
    try {
      this._userCache = this._userCache || {};
      if (!userId) return null;
      if (this._userCache[userId]) return this._userCache[userId];
      // try common user endpoint
      const res = await fetch(`/api/v1/users/${encodeURIComponent(userId)}`, {
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) {
        this._userCache[userId] = `User-${userId}`;
        return this._userCache[userId];
      }
      const data = await res.json().catch(() => null);
      const name =
        (data &&
          (data.user?.full_name ||
            data.full_name ||
            data.user?.username ||
            data.username)) ||
        `User-${userId}`;
      this._userCache[userId] = name;
      return name;
    } catch (e) {
      this._userCache = this._userCache || {};
      this._userCache[userId] = `User-${userId}`;
      return this._userCache[userId];
    }
  }

  // Fill missing display names asynchronously and update DOM/messages
  async _fillMissingNames() {
    try {
      if (!this.messages || !this.chatMessagesContainer) return;
      const missing = new Set();
      this.messages.forEach((m) => {
        const sid = m.sender?.id || m.sender_id;
        if (sid && !(m.sender && m.sender.full_name)) missing.add(String(sid));
      });
      for (const id of missing) {
        const name = await this.resolveUserName(id);
        // update messages data
        this.messages.forEach((m) => {
          const sid = m.sender?.id || m.sender_id;
          if (String(sid) === String(id)) {
            m.sender = m.sender || {};
            m.sender.full_name = m.sender.full_name || name;
          }
        });
        // update DOM nodes
        const nodes = this.chatMessagesContainer.querySelectorAll(
          `[data-sender-id="${id}"] .message-sender`,
        );
        nodes.forEach((el) => {
          try {
            el.textContent = name;
          } catch (e) {}
        });
      }
    } catch (e) {
      console.warn("DirectChat: _fillMissingNames error", e);
    }
  }

  handleNewMessage(message) {
    console.log("🔄 DirectChat: handleNewMessage() called with:", message);

    // normalize payloads (server may send array or object)
    let msg = message;
    if (Array.isArray(message) && message.length > 0) msg = message[0];
    if (!msg && message && typeof message === "object" && message[0])
      msg = message[0];

    // ensure fields exist
    msg = msg || {};
    // Guard: ignore messages that are not for this chat (prevents cross-space leakage)
    const incomingChatId = msg.chatId || msg.chat_id || msg.chat || null;
    let _acceptMsg = false;
    // If no incomingChatId or it matches exactly, accept
    if (!incomingChatId || String(incomingChatId) === String(this.chatId)) {
      _acceptMsg = true;
    } else {
      // Some servers send DMs without the same chatId format; accept if participants match this DM
      const senderId = msg.sender_id || msg.sender?.id || msg.sender;
      const recipientId = msg.recipient_id || msg.to || msg.recipient;
      try {
        if (
          senderId &&
          recipientId &&
          ((String(senderId) === String(this.recipientId) &&
            String(recipientId) === String(this.currentUserId)) ||
            (String(senderId) === String(this.currentUserId) &&
              String(recipientId) === String(this.recipientId)))
        ) {
          _acceptMsg = true;
        }
      } catch (e) {
        /* ignore */
      }
    }

    if (!_acceptMsg) {
      console.log(
        `⛔ DirectChat: Ignoring incoming message for chat ${incomingChatId} (current ${this.chatId})`,
      );
      // provide extra debug info to help troubleshooting
      try {
        const senderIdDbg =
          msg.sender_id || msg.sender?.id || msg.sender || null;
        const recipientIdDbg =
          msg.recipient_id || msg.to || msg.recipient || null;
        console.debug("DirectChat: debug incoming msg parts ->", {
          incomingChatId,
          senderId: senderIdDbg,
          recipientId: recipientIdDbg,
          thisRecipientId: this.recipientId,
          thisCurrentUserId: this.currentUserId,
          thisChatId: this.chatId,
        });
      } catch (e) {}
      return;
    }
    if (msg.created_at) msg.created_at = new Date(msg.created_at);

    // remove temporary message by client_message_id or message_id
    const existingIndex = this.messages.findIndex((m) => {
      // match on client_message_id or message_id in either direction
      const mClient = m.client_message_id || m.client_id || null;
      const mId = m.message_id || null;
      const msgClient = msg.client_message_id || msg.client_id || null;
      const msgId = msg.message_id || null;
      return (
        (mClient && msgClient && String(mClient) === String(msgClient)) ||
        (mClient && msgId && String(mClient) === String(msgId)) ||
        (mId && msgClient && String(mId) === String(msgClient)) ||
        (mId && msgId && String(mId) === String(msgId))
      );
    });
    if (existingIndex !== -1) {
      console.log(
        "🗑️ DirectChat: Removing temporary message at index",
        existingIndex,
      );
      this.messages.splice(existingIndex, 1);
    }

    // normalize sender object
    if (!msg.sender && msg.sender_id) {
      msg.sender = {
        full_name:
          msg.user_name || (msg.sender && msg.sender.full_name) || "مستخدم",
        avatar_url:
          msg.avatar_url ||
          (msg.sender && msg.sender.avatar_url) ||
          "/assets/images/avatars/default.svg",
      };
    }

    // push and render
    this.messages.push(msg);
    console.log(
      `📊 DirectChat: Messages array now has ${this.messages.length} messages`,
    );
    this.renderMessages();
    this.scrollToBottom();

    // mark as read if from recipient
    if (
      msg.sender_id === this.recipientId ||
      (msg.sender && msg.sender.id === this.recipientId)
    ) {
      this.markMessagesAsRead();
    }
  }

  renderMessages() {
    console.log(
      `🔄 DirectChat: renderMessages() called, rendering ${this.messages.length} messages`,
    );
    const startTime = performance.now();

    // If messages were replaced/reloaded and shorter than rendered count, reset and full render
    if (this.messages.length < this._renderedCount) {
      this._renderedCount = 0;
      this._lastRenderedDate = null;
    }

    // If nothing rendered yet -> full render (initial load)
    if (!this._renderedCount) {
      // reuse grouping render (previous behavior) for initial load
      const groupedMessages = this.groupMessagesByDate(this.messages);
      let html = "";
      groupedMessages.forEach((group) => {
        html += `
        <div class="message-date-separator">
          <span>${this.formatDateGroup(group.date)}</span>
        </div>
      `;
        group.messages.forEach((message, idx) => {
          const senderId =
            message.sender_id ||
            message.sender?.id ||
            message.sender?.user_id ||
            null;
          const isMe = String(senderId) === String(this.currentUserId);
          const isUnread = this.firstUnreadMessageId === message.message_id;
          const createdAt = message.created_at
            ? new Date(message.created_at)
            : new Date();
          const time = createdAt.toLocaleTimeString("ar-EG", {
            hour: "2-digit",
            minute: "2-digit",
          });
          const senderName = isMe
            ? this.currentUserName || "أنت"
            : message.sender?.full_name || message.user_name || "مستخدم";
          const avatar =
            message.sender?.avatar_url ||
            message.avatar_url ||
            "/assets/images/avatars/default.svg";
          const text = message.message_text || message.content || "";
          const clientId = message.client_message_id || message.client_id || "";

          // Deleted
          if (message.is_deleted) {
            html += `
            <div class="message-item ${isMe ? "my-message sent" : "other-message received"} deleted" data-message-id="${message.message_id}">
              <div class="message-body"><em>تم حذف هذه الرسالة.</em></div>
            </div>
          `;
            return;
          }

          // reply preview
          let replyHtml = "";
          if (message.reply_to) {
            const r = message.reply_to;
            const rText = this.escapeHtml(r.message_text || r.content || "");
            const rSender = this.escapeHtml(
              r.sender?.full_name || r.user_name || "",
            );
            replyHtml = `<div class="message-reply-preview" data-reply-to="${r.message_id || ""}"><span class="reply-author">${rSender}</span><span class="reply-excerpt">${rText}</span></div>`;
          }

          // attachments
          let attachmentsHtml = "";
          if (message.attachments && message.attachments.length) {
            attachmentsHtml =
              '<div class="message-attachments">' +
              message.attachments
                .map((a) => {
                  const url = a.file_url || a.url || a.fileUrl || "";
                  const name = this.escapeHtml(a.file_name || a.name || "file");
                  const lower = (url || "").toLowerCase();
                  if (lower.match(/\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/)) {
                    return `<div class="attach-card" data-attach-id="${a.id || ""}"><img src="${url}" alt="${name}" class="attach-thumb" data-url="${url}"/></div>`;
                  }
                  return `<div class="attach-card" data-attach-id="${a.id || ""}"><div class="attach-file">📎 ${name}</div><a class="attach-download" href="${url}" download>تحميل</a></div>`;
                })
                .join("") +
              "</div>";
          }

          // reactions
          let reactionsHtml = "";
          if (message.reactions && message.reactions.length) {
            const counts = {};
            message.reactions.forEach(
              (r) => (counts[r.emoji] = (counts[r.emoji] || 0) + 1),
            );
            reactionsHtml =
              '<div class="msg-reactions">' +
              Object.keys(counts)
                .map(
                  (em) =>
                    `<button class="reaction-pill" data-emoji="${em}">${em} <span class="cnt">${counts[em]}</span></button>`,
                )
                .join("") +
              "</div>";
          }

          html += `
          <div class="message-item ${isMe ? "my-message sent" : "other-message received"} ${isUnread ? "first-unread" : ""} ${idx > 0 && group.messages[idx - 1] && group.messages[idx - 1].sender_id === message.sender_id ? "grouped" : ""}"
               role="listitem"
               data-message-id="${message.message_id || ""}"
               data-client-id="${clientId}"
               data-sender-id="${senderId}"
               data-timestamp="${message.created_at || ""}">
            <img class="message-avatar" src="${avatar}" alt="${this.escapeHtml(senderName)}">
            <div class="message-body">
              <div class="message-meta">
                <span class="message-sender">${this.escapeHtml(senderName)}</span>
                <span class="message-time">${time}</span>
                <span class="message-status">${message.pending ? "⏳" : isMe && message.is_read ? "✓✓" : isMe && message.delivered ? "✓" : ""}</span>
              </div>
              ${replyHtml}
              <div class="message-content">${this.escapeHtml(text)}</div>
              ${attachmentsHtml}
              <div class="message-actions">
                <button class="msg-menu-btn" aria-label="خيارات الرسالة">•••</button>
                ${reactionsHtml}
              </div>
            </div>
            <div class="message-context-menu" aria-hidden="true">
              <button data-action="reply">رد</button>
              ${isMe ? '<button data-action="edit">تعديل</button><button data-action="delete">حذف</button>' : ""}
              <button data-action="pin">${message.is_pinned ? "إلغاء التثبيت" : "تثبيت"}</button>
              <button data-action="react">تفاعل</button>
              <button data-action="copy">نسخ</button>
            </div>
          </div>
        `;
        });
      });

      this.chatMessagesContainer.innerHTML = html;
      this._renderedCount = this.messages.length;
      // set last rendered date
      if (this.messages.length) {
        const lastMsg = this.messages[this.messages.length - 1];
        this._lastRenderedDate = new Date(lastMsg.created_at).toDateString();
      }
      this.applyAvatarFallbacks && this.applyAvatarFallbacks();
      const endTime = performance.now();
      console.log(
        `✅ DirectChat: Messages rendered in ${(endTime - startTime).toFixed(2)}ms`,
      );
      // asynchronously resolve any missing sender display names
      this._fillMissingNames && this._fillMissingNames();
      return;
    }

    // incremental append for new messages
    const newMessages = this.messages.slice(this._renderedCount);
    if (!newMessages || newMessages.length === 0) {
      // maybe updates - refresh changed messages
      // update any messages that exist in DOM
      this.messages.forEach((m) => {
        if (!m.message_id) return;
        const existing = this.chatMessagesContainer.querySelector(
          `[data-message-id="${m.message_id}"]`,
        );
        if (existing) {
          // if deleted or edited, replace element
          if (m.is_deleted || m._dirty) {
            const frag = document
              .createRange()
              .createContextualFragment(this._buildMessageHtml(m));
            existing.replaceWith(frag);
          }
        }
      });
      return;
    }

    newMessages.forEach((message) => {
      // if message already in DOM (update), replace
      if (!message) return;
      const existing = this.chatMessagesContainer.querySelector(
        `[data-message-id="${message.message_id}"]`,
      );
      if (existing) {
        const frag = document
          .createRange()
          .createContextualFragment(this._buildMessageHtml(message));
        existing.replaceWith(frag);
        return;
      }

      // append date separator if date changed
      const msgDate = new Date(message.created_at).toDateString();
      if (!this._lastRenderedDate || this._lastRenderedDate !== msgDate) {
        const sep = document.createElement("div");
        sep.className = "message-date-separator";
        sep.innerHTML = `<span>${this.formatDateGroup(message.created_at)}</span>`;
        this.chatMessagesContainer.appendChild(sep);
        this._lastRenderedDate = msgDate;
      }

      // append message element
      const frag = document
        .createRange()
        .createContextualFragment(this._buildMessageHtml(message));
      this.chatMessagesContainer.appendChild(frag);
      this._renderedCount++;
    });

    this.applyAvatarFallbacks && this.applyAvatarFallbacks();
    const endTime = performance.now();
    console.log(
      `✅ DirectChat: Incrementally rendered ${newMessages.length} messages in ${(endTime - startTime).toFixed(2)}ms`,
    );
    // asynchronously resolve any missing sender display names
    this._fillMissingNames && this._fillMissingNames();
  }

  // helper: build single-message HTML string used for incremental rendering/updates
  _buildMessageHtml(message) {
    const senderId =
      message.sender_id ||
      message.sender?.id ||
      message.sender?.user_id ||
      null;
    const isMe = String(senderId) === String(this.currentUserId);
    const isUnread = this.firstUnreadMessageId === message.message_id;
    const createdAt = message.created_at
      ? new Date(message.created_at)
      : new Date();
    const time = createdAt.toLocaleTimeString("ar-EG", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const senderName = isMe
      ? this.currentUserName || "أنت"
      : message.sender?.full_name || message.user_name || "مستخدم";
    const avatar =
      message.sender?.avatar_url ||
      message.avatar_url ||
      "/assets/images/avatars/default.svg";
    const text = message.message_text || message.content || "";

    if (message.is_deleted) {
      return `<div class="message-item ${isMe ? "my-message sent" : "other-message received"} deleted" data-message-id="${message.message_id}"><div class="message-body"><em>تم حذف هذه الرسالة.</em></div></div>`;
    }

    let replyHtml = "";
    if (message.reply_to) {
      const r = message.reply_to;
      const rText = this.escapeHtml(r.message_text || r.content || "");
      const rSender = this.escapeHtml(r.sender?.full_name || r.user_name || "");
      replyHtml = `<div class="message-reply-preview" data-reply-to="${r.message_id || ""}"><span class="reply-author">${rSender}</span><span class="reply-excerpt">${rText}</span></div>`;
    }

    let attachmentsHtml = "";
    if (message.attachments && message.attachments.length) {
      attachmentsHtml =
        '<div class="message-attachments">' +
        message.attachments
          .map((a) => {
            const url = a.file_url || a.url || a.fileUrl || "";
            const name = this.escapeHtml(a.file_name || a.name || "file");
            const lower = (url || "").toLowerCase();
            if (lower.match(/\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/)) {
              return `<div class="attach-card" data-attach-id="${a.id || ""}"><img src="${url}" alt="${name}" class="attach-thumb" data-url="${url}"/></div>`;
            }
            return `<div class="attach-card" data-attach-id="${a.id || ""}"><div class="attach-file">📎 ${name}</div><a class="attach-download" href="${url}" download>تحميل</a></div>`;
          })
          .join("") +
        "</div>";
    }

    let reactionsHtml = "";
    if (message.reactions && message.reactions.length) {
      const counts = {};
      message.reactions.forEach(
        (r) => (counts[r.emoji] = (counts[r.emoji] || 0) + 1),
      );
      reactionsHtml =
        '<div class="msg-reactions">' +
        Object.keys(counts)
          .map(
            (em) =>
              `<button class="reaction-pill" data-emoji="${em}">${em} <span class="cnt">${counts[em]}</span></button>`,
          )
          .join("") +
        "</div>";
    }

    const clientId = message.client_message_id || message.client_id || "";
    return `
      <div class="message-item ${isMe ? "my-message sent" : "other-message received"} ${isUnread ? "first-unread" : ""}"
           role="listitem"
           data-message-id="${message.message_id || ""}"
           data-client-id="${clientId}"
           data-sender-id="${senderId}"
           data-timestamp="${message.created_at || ""}">
        <img class="message-avatar" src="${avatar}" alt="${this.escapeHtml(senderName)}">
        <div class="message-body">
          <div class="message-meta">
            <span class="message-sender">${this.escapeHtml(senderName)}</span>
            <span class="message-time">${time}</span>
            <span class="message-status">${message.pending ? "⏳" : isMe && message.is_read ? "✓✓" : isMe && message.delivered ? "✓" : ""}</span>
          </div>
          ${replyHtml}
          <div class="message-content">${this.escapeHtml(text)}</div>
          ${attachmentsHtml}
          <div class="message-actions">
            <button class="msg-menu-btn" aria-label="خيارات الرسالة">•••</button>
            ${reactionsHtml}
          </div>
        </div>
        <div class="message-context-menu" aria-hidden="true">
          <button data-action="reply">رد</button>
          ${isMe ? '<button data-action="edit">تعديل</button><button data-action="delete">حذف</button>' : ""}
          <button data-action="pin">${message.is_pinned ? "إلغاء التثبيت" : "تثبيت"}</button>
          <button data-action="react">تفاعل</button>
          <button data-action="copy">نسخ</button>
        </div>
      </div>
    `;
  }

  groupMessagesByDate(messages) {
    const groups = [];
    let currentDate = null;
    let currentGroup = null;

    messages.forEach((message) => {
      const messageDate = new Date(message.created_at).toDateString();

      if (messageDate !== currentDate) {
        currentDate = messageDate;
        currentGroup = {
          date: message.created_at,
          messages: [],
        };
        groups.push(currentGroup);
      }

      currentGroup.messages.push(message);
    });

    return groups;
  }

  formatDateGroup(dateString) {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return "اليوم";
    } else if (date.toDateString() === yesterday.toDateString()) {
      return "أمس";
    } else {
      return date.toLocaleDateString("ar-EG", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    }
  }

  scrollToFirstUnread() {
    console.log("🔄 DirectChat: scrollToFirstUnread() called");
    const firstUnreadElement =
      this.chatMessagesContainer.querySelector(".first-unread");
    if (firstUnreadElement) {
      console.log("🔍 DirectChat: Found first unread message, scrolling to it");
      firstUnreadElement.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    } else {
      console.log(
        "⬇️ DirectChat: No unread messages found, scrolling to bottom",
      );
      this.scrollToBottom();
    }
  }

  async markMessagesAsRead() {
    console.log("🔄 DirectChat: markMessagesAsRead() called");

    if (!this.chatId || !this.currentUserId) {
      console.error(
        "❌ DirectChat: Cannot mark as read - missing chatId or currentUserId",
      );
      return;
    }

    try {
      const token = localStorage.getItem("access_token");
      console.log("🔑 DirectChat: Token exists:", !!token);

      console.log(
        `🚀 DirectChat: Sending POST to /api/v1/chat/dm/${this.chatId}/mark-read`,
      );
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      await fetch(`/api/v1/chat/dm/${this.chatId}/mark-read`, {
        method: "POST",
        headers,
        credentials: "include",
      });

      console.log("✅ DirectChat: Messages marked as read via API");

      // أيضًا إرسال حدث عبر Socket
      console.log("🚀 DirectChat: Emitting dm:mark_read event via socket");
      this.socket.emit("dm:mark_read", {
        chatId: this.chatId,
        userId: this.currentUserId,
      });

      console.log("✅ DirectChat: Mark as read events sent");
    } catch (error) {
      console.error("❌ DirectChat: Error marking messages as read:", error);
    }
  }

  updateReadReceipts() {
    console.log("🔄 DirectChat: updateReadReceipts() called");

    // تحديث علامات القراءة في الواجهة للرسائل المرسلة
    const myMessages =
      this.chatMessagesContainer.querySelectorAll(".my-message");
    console.log(`🔍 DirectChat: Found ${myMessages.length} of my messages`);

    myMessages.forEach((msgEl, index) => {
      const receiptIcon = msgEl.querySelector(".send-receipt-icon");
      if (receiptIcon) {
        console.log(
          `✅ DirectChat: Updating read receipt for message ${index + 1}`,
        );
        receiptIcon.classList.remove("fa-check", "send-receipt-icon");
        receiptIcon.classList.add("fa-check-double", "read-receipt-icon");
        receiptIcon.setAttribute("title", "مقروءة");
      } else {
        console.log(
          `ℹ️ DirectChat: Message ${
            index + 1
          } already has read receipt or is not mine`,
        );
      }
    });

    console.log("✅ DirectChat: Read receipts updated");
  }

  scrollToBottom() {
    console.log("🔄 DirectChat: scrollToBottom() called");

    if (this.chatMessagesContainer) {
      const oldScrollTop = this.chatMessagesContainer.scrollTop;
      this.chatMessagesContainer.scrollTop =
        this.chatMessagesContainer.scrollHeight;
      console.log(
        `⬇️ DirectChat: Scrolled from ${oldScrollTop} to ${this.chatMessagesContainer.scrollTop}`,
      );
    } else {
      console.warn(
        "⚠️ DirectChat: Cannot scroll - chatMessagesContainer not found",
      );
    }
  }

  /* Typing indicator: emits dm:typing and manages timeout to send stop signal */
  handleTyping() {
    try {
      if (!this.socket || !this.socket.connected) return;
      if (this.typingTimeout) clearTimeout(this.typingTimeout);
      if (!this.isTyping) {
        this.isTyping = true;
        this.socket.emit("dm:typing", {
          chatId: this.chatId,
          userId: this.currentUserId,
          typing: true,
        });
      }
      this.typingTimeout = setTimeout(() => {
        this.isTyping = false;
        try {
          this.socket.emit("dm:typing", {
            chatId: this.chatId,
            userId: this.currentUserId,
            typing: false,
          });
        } catch (e) {}
      }, 3000);
    } catch (e) {
      console.warn("DirectChat.handleTyping error", e);
    }
  }

  // Toggle reaction for a message (optimistic UI + emit)
  async toggleReaction(messageId, emoji) {
    try {
      const idx = this.messages.findIndex(
        (m) => String(m.message_id) === String(messageId),
      );
      if (idx === -1) return;
      const msg = this.messages[idx];
      msg.reactions = msg.reactions || [];
      const existing = msg.reactions.find(
        (r) =>
          r.emoji === emoji && String(r.userId) === String(this.currentUserId),
      );
      if (existing) {
        // remove locally
        msg.reactions = msg.reactions.filter(
          (r) =>
            !(
              r.emoji === emoji &&
              String(r.userId) === String(this.currentUserId)
            ),
        );
        this.renderMessages();
        try {
          this.socket.emit("dm:remove_reaction", {
            chatId: this.chatId,
            messageId,
            emoji,
          });
        } catch (e) {}
      } else {
        // add locally
        msg.reactions.push({ emoji, userId: this.currentUserId });
        this.renderMessages();
        try {
          this.socket.emit("dm:add_reaction", {
            chatId: this.chatId,
            messageId,
            emoji,
          });
        } catch (e) {}
      }
    } catch (e) {
      console.error("DirectChat.toggleReaction error", e);
    }
  }

  // Edit message via API and/or socket
  async editMessage(messageId, newText) {
    try {
      const token = this.getAccessToken();
      const res = await fetch(
        `/api/v1/chat/dm/${this.chatId}/messages/${messageId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ message_text: newText }),
          credentials: "include",
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !data.success)
        throw new Error(data && data.error ? data.error : "Edit failed");
      // Emit socket notification for other clients
      try {
        this.socket.emit("dm:edit_message", {
          chatId: this.chatId,
          messageId,
          message_text: newText,
        });
      } catch (e) {}
      return (
        data.message ||
        data.updated || { message_id: messageId, message_text: newText }
      );
    } catch (e) {
      console.error("DirectChat.editMessage error", e);
      throw e;
    }
  }

  // Delete message via API and update UI
  async deleteMessage(messageId) {
    try {
      const token = this.getAccessToken();
      const res = await fetch(
        `/api/v1/chat/dm/${this.chatId}/messages/${messageId}`,
        {
          method: "DELETE",
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: "include",
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json().catch(() => null);
      // mark locally as deleted
      const idx = this.messages.findIndex(
        (m) => String(m.message_id) === String(messageId),
      );
      if (idx !== -1) {
        this.messages[idx].is_deleted = true;
        this.renderMessages();
      }
      try {
        this.socket.emit("dm:delete_message", {
          chatId: this.chatId,
          messageId,
        });
      } catch (e) {}
      return true;
    } catch (e) {
      console.error("DirectChat.deleteMessage error", e);
      return false;
    }
  }

  // Toggle pin state for a message (emit to server and update local state optimistically)
  async togglePin(messageId) {
    try {
      const idx = this.messages.findIndex(
        (m) => String(m.message_id) === String(messageId),
      );
      if (idx === -1) return;
      const msg = this.messages[idx];
      const willPin = !msg.is_pinned;
      // optimistic update
      msg.is_pinned = willPin;
      this.renderMessages();
      try {
        this.socket.emit(willPin ? "dm:pin_message" : "dm:unpin_message", {
          chatId: this.chatId,
          messageId,
        });
      } catch (e) {
        // revert on failure
        msg.is_pinned = !willPin;
        this.renderMessages();
      }
    } catch (e) {
      console.error("DirectChat.togglePin error", e);
    }
  }

  // Handle file upload to server for DMs
  async handleFileUpload() {
    if (!this.attachmentFiles || this.attachmentFiles.length === 0) return [];
    const form = new FormData();
    this.attachmentFiles.forEach((f) => form.append("files", f));
    try {
      const res = await fetch(`/api/v1/chat/dm/${this.chatId}/attachments`, {
        method: "POST",
        body: form,
        headers: this.getAccessToken()
          ? { Authorization: `Bearer ${this.getAccessToken()}` }
          : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !data.success)
        throw new Error(data && data.error ? data.error : "Upload failed");
      // clear local attachments
      this.attachmentFiles = [];
      this.renderAttachmentPreview && this.renderAttachmentPreview();
      return data.attachments || [];
    } catch (e) {
      console.error("DirectChat.handleFileUpload error", e);
      throw e;
    }
  }

  renderAttachmentPreview() {
    try {
      const composer =
        document.querySelector(".chat-composer") ||
        document.querySelector(".chat-input-area");
      if (!composer) return;
      let preview = composer.querySelector(".dm-attachment-preview");
      if (!preview) {
        preview = document.createElement("div");
        preview.className = "dm-attachment-preview";
        composer.insertBefore(
          preview,
          composer.querySelector("#message-input"),
        );
      }
      if (!this.attachmentFiles || this.attachmentFiles.length === 0) {
        preview.innerHTML = "";
        return;
      }
      preview.innerHTML = this.attachmentFiles
        .map(
          (f, i) =>
            `<div class="att-item" data-idx="${i}">${this.escapeHtml(f.name)} <button data-idx="${i}" class="remove-att-btn">✖</button></div>`,
        )
        .join("");
      preview.querySelectorAll(".remove-att-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          const idx = Number(btn.dataset.idx);
          this.attachmentFiles.splice(idx, 1);
          this.renderAttachmentPreview();
        });
      });
    } catch (e) {
      console.warn("DirectChat.renderAttachmentPreview error", e);
    }
  }

  // Reply/edit helpers
  setReplyTo(message) {
    this.replyToMessage = message;
    // show simple reply preview above composer
    const composer =
      document.querySelector(".chat-composer") ||
      document.querySelector(".chat-input-area");
    if (!composer) return;
    let el = composer.querySelector(".reply-preview");
    if (!el) {
      el = document.createElement("div");
      el.className = "reply-preview";
      composer.insertBefore(el, composer.firstChild);
    }
    el.innerHTML = `<strong>رد على: </strong><span>${this.escapeHtml(message.message_text || "")}</span> <button id="cancel-reply-btn">إلغاء</button>`;
    const cancel = el.querySelector("#cancel-reply-btn");
    if (cancel) cancel.addEventListener("click", () => this.cancelReply());
  }

  cancelReply() {
    this.replyToMessage = null;
    const composer =
      document.querySelector(".chat-composer") ||
      document.querySelector(".chat-input-area");
    if (!composer) return;
    const el = composer.querySelector(".reply-preview");
    if (el) el.remove();
  }

  setEditMode(message) {
    this.editingMessage = message;
    if (this.messageInput) {
      this.messageInput.value = message.message_text || "";
      this.messageInput.focus();
    }
    this.renderEditMode();
  }

  cancelEdit() {
    this.editingMessage = null;
    if (this.messageInput) this.messageInput.value = "";
    this.renderEditMode();
  }

  renderEditMode() {
    const composer =
      document.querySelector(".chat-composer") ||
      document.querySelector(".chat-input-area");
    if (!composer) return;
    let el = composer.querySelector(".edit-preview");
    if (this.editingMessage) {
      if (!el) {
        el = document.createElement("div");
        el.className = "edit-preview";
        composer.insertBefore(el, composer.firstChild);
      }
      el.innerHTML = `<strong>تعديل رسالة</strong> <button id="cancel-edit-btn">إلغاء</button>`;
      const cancel = el.querySelector("#cancel-edit-btn");
      if (cancel) cancel.addEventListener("click", () => this.cancelEdit());
    } else {
      if (el) el.remove();
    }
  }

  // Reaction picker anchored to a message element
  showReactionPicker(anchorElOrContainer, messageId) {
    try {
      this.hideReactionPicker();
      const emojis = ["👍", "❤️", "😂", "😮", "😢", "👏", "🔥", "🎉"];
      const panel = document.createElement("div");
      panel.className = "dm-reaction-picker";
      panel.innerHTML = emojis
        .map((e) => `<button class="dm-rbtn" data-emoji="${e}">${e}</button>`)
        .join("");
      document.body.appendChild(panel);
      const rect = (anchorElOrContainer.getBoundingClientRect &&
        anchorElOrContainer.getBoundingClientRect()) || {
        top: window.innerHeight / 2,
        left: window.innerWidth / 2,
      };
      panel.style.position = "absolute";
      panel.style.top = `${rect.top - 40}px`;
      panel.style.left = `${rect.left}px`;
      panel.querySelectorAll(".dm-rbtn").forEach((b) => {
        b.addEventListener("click", (e) => {
          const emoji = b.dataset.emoji;
          this.toggleReaction(messageId, emoji);
          this.hideReactionPicker();
        });
      });
      this._reactionPicker = panel;
    } catch (e) {
      console.warn("showReactionPicker error", e);
    }
  }

  hideReactionPicker() {
    if (this._reactionPicker) {
      this._reactionPicker.remove();
      this._reactionPicker = null;
    }
  }

  openMediaViewer(url) {
    try {
      const win = window.open("", "_blank", "noopener,noreferrer");
      if (!win) {
        this.showError && this.showError("Popup blocked");
        return;
      }
      const lower = (url || "").toLowerCase();
      if (lower.match(/\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/)) {
        win.document.write(
          `<!doctype html><html><head><title>Image</title></head><body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;"><img src="${url}" style="max-width:100%;max-height:100%;" alt="image"></body></html>`,
        );
      } else {
        win.location.href = url;
      }
    } catch (e) {
      console.error("openMediaViewer error", e);
    }
  }

  // Basic context menu for direct chat messages
  showMessageMenu(event, message) {
    try {
      this.hideMessageMenu();
      if (!message) return;
      const wrapper = document.createElement("div");
      wrapper.className = "dm-message-context-menu";
      const isOwn = String(message.sender_id) === String(this.currentUserId);
      const items = [];
      items.push({ action: "reply", text: "رد" });
      if (isOwn) items.push({ action: "edit", text: "تعديل" });
      if (isOwn) items.push({ action: "delete", text: "حذف" });
      items.push({ action: "react", text: "تفاعل" });
      wrapper.innerHTML = `<ul>${items.map((i) => `<li data-action="${i.action}">${i.text}</li>`).join("")}</ul>`;
      document.body.appendChild(wrapper);
      const rect = { x: event.clientX, y: event.clientY, width: 0, height: 0 };
      wrapper.style.position = "absolute";
      wrapper.style.top = `${rect.y}px`;
      wrapper.style.left = `${rect.x}px`;
      wrapper.addEventListener("click", (e) => {
        const li = e.target.closest("li");
        if (!li) return;
        const action = li.dataset.action;
        switch (action) {
          case "reply":
            this.setReplyTo(message);
            break;
          case "edit":
            this.setEditMode(message);
            break;
          case "delete":
            this.deleteMessage(message.message_id);
            break;
          case "react":
            this.showReactionPicker(wrapper, message.message_id);
            break;
        }
        this.hideMessageMenu();
      });
      this._currentMessageMenu = wrapper;
      // hide when clicking outside
      this._boundDocClickForMenu = (ev) => {
        if (!wrapper.contains(ev.target)) this.hideMessageMenu();
      };
      setTimeout(
        () => document.addEventListener("click", this._boundDocClickForMenu),
        10,
      );
    } catch (e) {
      console.warn("showMessageMenu error", e);
    }
  }

  hideMessageMenu() {
    if (this._currentMessageMenu) {
      try {
        this._currentMessageMenu.remove();
      } catch (e) {}
      this._currentMessageMenu = null;
    }
    if (this._boundDocClickForMenu) {
      try {
        document.removeEventListener("click", this._boundDocClickForMenu);
      } catch (e) {}
      this._boundDocClickForMenu = null;
    }
  }

  generateClientMessageId() {
    console.log("🔄 DirectChat: generateClientMessageId() called");
    const id = `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    console.log(`🆔 DirectChat: Generated client message ID: ${id}`);
    return id;
  }

  // Create simple initials avatar as data URL for fallback
  generateInitialsDataUrl(name) {
    const initials = (name || "")
      .split(" ")
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    let hash = 0;
    for (let i = 0; i < initials.length; i++)
      hash = initials.charCodeAt(i) + ((hash << 5) - hash);
    const hue = Math.abs(hash) % 360;
    ctx.fillStyle = `hsl(${hue} 60% 40%)`;
    ctx.fillRect(0, 0, size, size);
    ctx.font = "28px sans-serif";
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials || "U", size / 2, size / 2 + 2);
    return canvas.toDataURL();
  }

  applyAvatarFallbacks() {
    try {
      if (!this.chatMessagesContainer) return;
      const imgs =
        this.chatMessagesContainer.querySelectorAll(".message-avatar");
      imgs.forEach((imgEl) => {
        const img =
          imgEl.tagName === "IMG" ? imgEl : imgEl.querySelector("img");
        if (!img) return;
        if (img._fallbackAttached) return;
        img._fallbackAttached = true;
        img.addEventListener("error", () => {
          if (img.dataset._triedFallback) return;
          img.dataset._triedFallback = "1";
          const alt = img.alt || "User";
          img.src = this.generateInitialsDataUrl(alt);
        });
      });
    } catch (e) {
      console.warn("DirectChat.applyAvatarFallbacks error", e);
    }
  }

  escapeHtml(text) {
    if (!text) return "";
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  getAccessToken() {
    const token = localStorage.getItem("access_token");
    if (!token) {
      console.warn("⚠️ DirectChat: Access token not found in localStorage.");
    }
    return token;
  }
}

export default DirectChat;
