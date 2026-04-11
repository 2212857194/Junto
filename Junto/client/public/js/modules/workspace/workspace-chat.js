// client/public/js/modules/workspace/workspace-chat.js
// Client-side auth calls removed; rely on server /api/v1/auth/me for current user
import { getSocketManager } from "../socket/socket-manager.js";

class WorkspaceChat {
  constructor(workspaceId) {
    this.workspaceId = workspaceId;
    this.messages = [];
    this.pinnedMessages = [];
    this.currentPinnedIndex = -1;
    this.socket = null;
    this.currentUser = null;
    this.replyToMessage = null;
    this.editingMessage = null;
    this.typingTimeout = null;
    this.isTyping = false;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.isSending = false;
    this.attachmentFiles = [];
    this.sentClientIds = new Set();
    this._eventsAttached = false;
    this._socketHandlers = [];

    // mention state
    this.mentionedUsers = [];
    this.mentionSuggestions = [];
    this.mentionDropdown = null;

    // Add new state variables
    this.attachMenuOpen = false;
    this.emojiPanelOpen = false;

    this.init();
  }

  // Helper to find the chat input element (supports multiple id/class variants)
  getChatInputElement() {
    return (
      document.getElementById("chat-input") ||
      document.getElementById("message-input") ||
      document.querySelector(".chat-input") ||
      document.querySelector("[contenteditable='true']") ||
      null
    );
  }

  async init() {
    try {
      // prefer workspace id injected by server; also read chat_id from DOM
      try {
        const container = document.querySelector(".chat-container-inner");
        this.chatId =
          container && container.dataset && container.dataset.chatId
            ? container.dataset.chatId
            : typeof window !== "undefined"
              ? window.CHAT_ID
              : null;
        // if server injected WORKSPACE_ID make sure to prefer it
        if (typeof window !== "undefined" && window.WORKSPACE_ID) {
          this.workspaceId = window.WORKSPACE_ID;
        }
      } catch (e) {}

      // جلب المستخدم الحالي من السيرفر - نحاول عدة استراتيجيات (الكوكيز، التوكن المضمن، وقبول JSON)
      let user = null;
      const tryFetchUser = async (opts = {}) => {
        // ensure AJAX-identifying header and sensible defaults so server
        // returns JSON/401 (not an HTML login redirect) for XHR clients
        opts = opts || {};
        opts.credentials = opts.credentials || "include";
        opts.headers = Object.assign(
          { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
          opts.headers || {},
        );
        try {
          const res = await fetch("/api/v1/auth/me", opts);
          const ct = (res.headers.get("content-type") || "").toLowerCase();
          if (!res.ok) {
            // return null but allow caller to inspect
            return {
              ok: false,
              status: res.status,
              body: null,
              text: await res.text().catch(() => null),
            };
          }
          if (!ct.includes("application/json")) {
            const text = await res.text().catch(() => null);
            return { ok: true, status: res.status, body: null, text };
          }
          const data = await res.json().catch(() => null);
          return { ok: true, status: res.status, body: data, text: null };
        } catch (err) {
          return {
            ok: false,
            status: 0,
            body: null,
            text: err.message || String(err),
          };
        }
      };

      let resp = null;
      try {
        const baseHeaders = { Accept: "application/json" };
        if (typeof window !== "undefined" && window.__AUTH_TOKEN) {
          baseHeaders["Authorization"] = `Bearer ${window.__AUTH_TOKEN}`;
        }
        resp = await tryFetchUser({
          credentials: "include",
          headers: baseHeaders,
        });
      } catch (e) {
        console.warn("WorkspaceChat: fetch /api/v1/auth/me failed:", e);
        resp = { ok: false, status: 0, body: null, text: String(e) };
      }

      // If server didn't return a user, attempt to derive from DOM (server-rendered members/meta)
      if (!resp.body || !resp.body.user) {
        try {
          const derivedId = this.getCurrentUserId();
          if (derivedId) {
            const derivedName = this.getCurrentUserName();
            user = {
              id: derivedId,
              user_metadata: { name: derivedName || "User" },
            };
            try {
              if (typeof window !== "undefined") {
                window.CURRENT_USER_ID = derivedId;
                window.CURRENT_USER_NAME = derivedName || "User";
              }
            } catch (e) {}
            console.info(
              "WorkspaceChat: derived current user from DOM",
              derivedId,
            );
            // synthesize resp so downstream logic treats this as success
            resp = { ok: true, status: 200, body: { user } };
          }
        } catch (e) {
          /* ignore */
        }
      }

      // 2) If no user returned, try using token from localStorage (backwards compat)
      if ((!resp.body || !resp.body.user) && this.getAccessToken()) {
        const token = this.getAccessToken();
        resp = await tryFetchUser({
          credentials: "include",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
      }

      // 3) Finally, if server returned HTML or empty body, include a helpful debug log
      if (resp.body && resp.body.user) {
        user = resp.body.user;
      } else {
        console.warn("WorkspaceChat: auth/me returned no user", resp);

        // Recovery: if server returned 401 but a session cookie exists, retry
        // with a cache-bust and AJAX header to coax a JSON 401 or user payload.
        try {
          const cookieStr =
            typeof document !== "undefined" ? document.cookie || "" : "";
          const hasSessionCookie =
            /session|connect.sid|session_id|sessionid|auth_token/i.test(
              cookieStr,
            );
          if (resp && resp.status === 401 && hasSessionCookie) {
            console.info(
              "WorkspaceChat: 401 received but session cookie present — retrying auth/me (cache-bust)",
            );
            const retry = await fetch(`/api/v1/auth/me?ts=${Date.now()}`, {
              credentials: "include",
              headers: {
                Accept: "application/json",
                "X-Requested-With": "XMLHttpRequest",
              },
              cache: "no-store",
            });
            const ct2 = (retry.headers.get("content-type") || "").toLowerCase();
            if (retry.ok && ct2.includes("application/json")) {
              const data2 = await retry.json().catch(() => null);
              if (data2 && data2.user) {
                user = data2.user;
              }
            } else {
              // if retry returns non-json or not ok, fall through and surface original warning
              console.warn(
                "WorkspaceChat: retry of auth/me did not return JSON or user",
                retry.status,
              );
            }
          }
        } catch (e) {
          console.warn("WorkspaceChat: auth/me retry failed", e);
        }
      }

      if (!user) {
        // If initial fetch failed, attempt a few retries (cache-bust) before giving up.
        let retried = false;
        for (let i = 0; i < 3 && !user; i++) {
          try {
            const wait = 200 * Math.pow(2, i);
            await new Promise((r) => setTimeout(r, wait));
            const retryResp = await tryFetchUser({
              credentials: "include",
              headers: {
                Accept: "application/json",
                "X-Requested-With": "XMLHttpRequest",
              },
              cache: "no-store",
            });
            if (retryResp && retryResp.body && retryResp.body.user) {
              user = retryResp.body.user;
              break;
            }
            // Also try cache-busted direct fetch to avoid ETag/server-side caching race
            const rb = await fetch(`/api/v1/auth/me?ts=${Date.now()}`, {
              credentials: "include",
              headers: {
                Accept: "application/json",
                "X-Requested-With": "XMLHttpRequest",
              },
              cache: "no-store",
            }).catch(() => null);
            if (rb && rb.ok) {
              const ct = (rb.headers.get("content-type") || "").toLowerCase();
              if (ct.includes("application/json")) {
                const d = await rb.json().catch(() => null);
                if (d && d.user) {
                  user = d.user;
                  break;
                }
              }
            }
          } catch (e) {
            // swallow and continue retries
          }
          retried = true;
        }

        if (!user) {
          // Do not abort hard — try to continue initializing the chat by
          // attempting a socket connection. Some setups authenticate sockets
          // with cookies and may succeed even when /api/v1/auth/me briefly fails.
          console.error(
            "AuthSessionMissingError: Auth session missing or server returned non-JSON response after retries. Attempting socket-only fallback.",
          );
          try {
            // attempt socket connect and minimal initialization
            await this.connectSocket();
            // try loading messages/pinned but guard against auth-required failures
            try {
              await Promise.all([
                this.loadMessages(),
                this.loadPinnedMessages(),
              ]);
            } catch (e) {
              console.warn(
                "WorkspaceChat: fallback loadMessages/loadPinnedMessages failed",
                e,
              );
            }
            this.setupEventListeners();
            this.setupSocketListeners();
            this.updateSendButtonState();
            // surface non-blocking warning to user but avoid opaque fatal UI
            this.showError(
              "Chat initialized in limited mode — some features may require signing in.",
            );
            return;
          } catch (e) {
            console.error("WorkspaceChat: socket-only fallback failed", e);
            this.showError(
              "Failed to initialize chat. Please refresh the page to restore your session.",
            );
            return;
          }
        }
      }

      this.currentUser = user;
      console.log(`👤 User initialized: ${user.id}`);

      // الاتصال بـ Socket.IO
      await this.connectSocket();

      // جلب البيانات الأولية
      await Promise.all([this.loadMessages(), this.loadPinnedMessages()]);

      // إعداد event listeners
      this.setupEventListeners();
      const chatInputEl = this.getChatInputElement();
      if (chatInputEl) chatInputEl.placeholder = "write a message.....";
      this.setupSocketListeners();
      // initialize send button state
      this.updateSendButtonState();

      console.log(`✅ Workspace chat initialized successfully`);
    } catch (error) {
      console.error("❌ Error initializing workspace chat:", error);
      this.showError("Failed to initialize chat. Please refresh the page.");
    }
  }

  async connectSocket() {
    try {
      const manager = getSocketManager();
      const accessToken = this.getAccessToken();
      this.socket = await manager.initializeSocket({ token: accessToken });

      this.socket.on("connect", () => {
        this.isConnected = true;
        this.reconnectAttempts = 0;

        // Emit join with userId and token so server can verify identity
        try {
          this.socket.emit("workspace:join", {
            workspaceId: this.workspaceId,
            chatId:
              this.chatId ||
              (typeof window !== "undefined" ? window.CHAT_ID : null),
            userId: this.getCurrentUserId(),
            token: accessToken || null,
          });
        } catch (e) {}
      });

      this.socket.on("disconnect", (reason) => {
        console.log("❌ Disconnected from server:", reason);
        this.isConnected = false;
        this.handleReconnection();
      });

      this.socket.on("connect_error", (error) => {
        console.error("❌ Connection error:", error);
        this.isConnected = false;
        this.handleReconnection();
      });
    } catch (error) {
      console.error("❌ Failed to connect socket:", error);
      this.handleReconnection();
    }
  }

  getAccessToken() {
    // check common localStorage keys
    try {
      const keys = [
        "access_token",
        "auth_token",
        "token",
        "jwt",
        "sb-access-token",
        "sb_access_token",
      ];
      for (const k of keys) {
        try {
          const v = localStorage.getItem(k);
          if (v) return v;
        } catch (e) {}
      }
    } catch (e) {}
    // fallback to window globals
    try {
      if (typeof window !== "undefined") {
        if (window.AUTH_TOKEN) return window.AUTH_TOKEN;
        if (window.__AUTH_TOKEN) return window.__AUTH_TOKEN;
        if (window.SB_ACCESS_TOKEN) return window.SB_ACCESS_TOKEN;
      }
    } catch (e) {}

    // cookie fallback - check common cookie names used by various auth flows
    try {
      const cookieStr =
        typeof document !== "undefined" ? document.cookie || "" : "";
      const cookies = Object.fromEntries(
        cookieStr.split(";").map((c) => {
          const idx = c.indexOf("=");
          const name = idx >= 0 ? c.slice(0, idx).trim() : c.trim();
          const val =
            idx >= 0 ? decodeURIComponent(c.slice(idx + 1).trim()) : "";
          return [name, val];
        }),
      );

      const candidates = [
        "auth_token",
        "access_token",
        "sb-access-token",
        "sb_access_token",
        "token",
        "jwt",
        // session cookie names often used by frameworks
        "connect.sid",
        "sessionid",
        "session_id",
        "session",
      ];
      for (const k of candidates) {
        if (cookies[k]) return cookies[k];
      }
    } catch (e) {}

    return null;
  }

  async loadSocketIO() {
    return new Promise((resolve, reject) => {
      if (typeof io !== "undefined") {
        resolve();
        return;
      }

      const script = document.createElement("script");
      script.src = "/js/lib/socket.io.js";
      script.crossOrigin = "anonymous";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Failed to load Socket.IO"));

      document.head.appendChild(script);
    });
  }

  handleReconnection() {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      const delay = Math.min(1000 * this.reconnectAttempts, 10000);

      console.log(
        `🔄 Attempting reconnect in ${delay}ms (attempt ${this.reconnectAttempts})`,
      );

      setTimeout(() => {
        this.connectSocket();
      }, delay);
    } else {
      console.error("❌ Max reconnection attempts reached");
      this.showError("Connection lost. Please refresh the page.");
    }
  }

  setupSocketListeners() {
    if (!this.socket) return;

    // keep reference to handlers for safe cleanup
    this._socketHandlers = this._socketHandlers || [];

    const newMessageHandler = (message) => {
      console.log("📨 New message received:", message);
      this.handleNewMessage(message);
    };
    this._socketHandlers.push({
      event: "workspace:chat:new_message",
      handler: newMessageHandler,
    });
    this.socket.on("workspace:chat:new_message", newMessageHandler);

    const typingHandler = (data) => this.handleTypingIndicator(data);
    this._socketHandlers.push({
      event: "workspace:chat:typing",
      handler: typingHandler,
    });
    this.socket.on("workspace:chat:typing", typingHandler);

    const editedHandler = (message) => this.handleMessageEdited(message);
    this._socketHandlers.push({
      event: "workspace:chat:message_edited",
      handler: editedHandler,
    });
    this.socket.on("workspace:chat:message_edited", editedHandler);

    const deletedHandler = ({ messageId }) =>
      this.handleMessageDeleted(messageId);
    this._socketHandlers.push({
      event: "workspace:chat:message_deleted",
      handler: deletedHandler,
    });
    this.socket.on("workspace:chat:message_deleted", deletedHandler);

    const pinnedHandler = (message) => this.handleMessagePinned(message);
    this._socketHandlers.push({
      event: "workspace:chat:message_pinned",
      handler: pinnedHandler,
    });
    this.socket.on("workspace:chat:message_pinned", pinnedHandler);

    const unpinnedHandler = ({ messageId }) =>
      this.handleMessageUnpinned(messageId);
    this._socketHandlers.push({
      event: "workspace:chat:message_unpinned",
      handler: unpinnedHandler,
    });
    this.socket.on("workspace:chat:message_unpinned", unpinnedHandler);

    const reactionAddedHandler = ({ messageId, reaction }) =>
      this.handleReactionAdded(messageId, reaction);
    this._socketHandlers.push({
      event: "workspace:chat:reaction_added",
      handler: reactionAddedHandler,
    });
    this.socket.on("workspace:chat:reaction_added", reactionAddedHandler);

    const reactionRemovedHandler = ({ messageId, reaction }) =>
      this.handleReactionRemoved(messageId, reaction);
    this._socketHandlers.push({
      event: "workspace:chat:reaction_removed",
      handler: reactionRemovedHandler,
    });
    this.socket.on("workspace:chat:reaction_removed", reactionRemovedHandler);
  }

  // Enhanced setupEventListeners method
  setupEventListeners() {
    if (this._eventsAttached) return;
    const chatInput = this.getChatInputElement();
    const sendButton =
      document.getElementById("chat-send-btn") ||
      document.getElementById("send-button");
    const attachButton = document.getElementById("chat-attach-btn");
    const emojiButton = document.getElementById("emoji-btn");

    // Send message on Enter (without Shift)
    chatInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    // Send message on button click (prevent double-sends)
    // If the send button was loaded via Ajax, use delegated document click listener
    const sendHandler = (e) => {
      const btn = e.target.closest?.(
        "#chat-send-btn, #send-button, .chat-send-btn",
      );
      if (!btn) return;
      e.preventDefault();
      if (this.isSending) return;
      this.sendMessage();
    };

    // Attach delegated listener once
    if (!this._delegatedSendAttached) {
      document.addEventListener("click", sendHandler);
      this._delegatedSendAttached = true;
    }

    // Also attach direct listener if element is present
    if (sendButton && !sendButton._ws_send_attached) {
      sendButton.addEventListener("click", (e) => {
        e.preventDefault();
        if (this.isSending) return;
        this.sendMessage();
      });
      sendButton._ws_send_attached = true;
    }

    // Typing indicator, mention detection and send-button state
    chatInput?.addEventListener("input", (e) => {
      this.handleTyping();
      this.checkForMention(e.target);
      this.updateSendButtonState();
    });

    // Attachment menu
    attachButton?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.toggleAttachMenu(attachButton);
    });

    // Emoji panel
    emojiButton?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.toggleEmojiPanel(emojiButton);
    });

    // Close menus when clicking outside
    document.addEventListener("click", () => {
      this.closeAllMenus();
    });

    // في دالة setupEventListeners، أضف:
    document.addEventListener("click", () => {
      this.hideMessageMenu();
    });

    // وأيضاً إضافة حدث لإغلاق القائمة عند التمرير
    document.addEventListener(
      "scroll",
      () => {
        this.hideMessageMenu();
      },
      true,
    );

    // Handle file upload
    const fileInput = document.getElementById("file-upload-input");
    fileInput?.addEventListener("change", (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length > 0) {
        this.attachmentFiles = this.attachmentFiles.concat(files);
        this.renderAttachmentPreview();
      }
      e.target.value = "";
      this.updateSendButtonState();
    });

    // إلغاء الرد
    document.addEventListener("click", (e) => {
      if (e.target.closest("#cancel-reply-btn")) {
        this.cancelReply();
      }
    });

    // إلغاء التعديل
    document.addEventListener("click", (e) => {
      if (e.target.closest("#cancel-edit-btn")) {
        this.cancelEdit();
      }
    });

    // pinned messages interaction
    const pinnedContainer = document.getElementById("pinned-messages");
    if (pinnedContainer) {
      pinnedContainer.addEventListener("click", (e) => {
        const pm = e.target.closest(".pinned-message");
        if (!pm) return;
        const msgId = pm.dataset.messageId;
        const target = document.querySelector(`[data-message-id="${msgId}"]`);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          target.classList.add("highlight");
          setTimeout(() => target.classList.remove("highlight"), 2200);
        }
      });
    }

    // Add new event listeners for hover actions
    this.setupHoverActionListeners();

    this._eventsAttached = true;
  }

  // Add new method for hover action listeners
  setupHoverActionListeners() {
    const messagesContainer = document.getElementById("chat-messages");
    if (!messagesContainer) return;

    messagesContainer.addEventListener("click", (e) => {
      // Handle Context Menu Toggle
      const menuToggle = e.target.closest(".context-menu-toggle");
      if (menuToggle) {
        const msgEl =
          menuToggle.closest(".message-item") ||
          menuToggle.closest(".chat-message");
        const msgId = msgEl ? msgEl.dataset.messageId : null;
        // show message menu (context menu) positioned near the clicked button
        this.showMessageMenu(
          e,
          this.messages.find((m) => m.message_id === msgId),
        );
        return;
      }

      // Handle reaction pill clicks (toggle reaction)
      const pill = e.target.closest(".reaction-pill");
      if (pill) {
        const emoji = pill.dataset.emoji;
        const messageId = pill.dataset.messageId;
        if (emoji && messageId) {
          this.toggleReaction(messageId, emoji).catch((err) =>
            console.error("toggleReaction error:", err),
          );
        }
        return;
      }

      // Handle reaction panel toggle (open emoji picker)
      const reactToggle = e.target.closest(".reaction-panel-toggle");
      if (reactToggle) {
        const msgEl =
          reactToggle.closest(".message-item") ||
          reactToggle.closest(".chat-message");
        const msgId = msgEl ? msgEl.dataset.messageId : null;
        if (msgId) this.showReactionPicker(reactToggle, msgId);
        return;
      }
    });
  }

  openMediaViewer(url) {
    try {
      // Open a minimal viewer in a new window — works around in-page navigation
      const win = window.open("", "_blank", "noopener,noreferrer");
      if (!win) {
        this.showError("Popup blocked. Please allow popups to view media.");
        return;
      }
      // If URL looks like an image, render it directly; otherwise navigate
      const lower = (url || "").toLowerCase();
      if (lower.match(/\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/)) {
        win.document.write(
          `<!doctype html><html><head><title>Image</title></head><body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;"><img src="${url}" style="max-width:100%;max-height:100%;" alt="image"></body></html>`,
        );
      } else {
        // For other media, just navigate
        win.location.href = url;
      }
    } catch (e) {
      console.error("openMediaViewer error:", e);
      // Fallback: open in same tab if all else fails
      window.location.href = url;
    }
  }

  // Update the send button enabled/disabled state depending on message text or attachments
  updateSendButtonState() {
    const inputElement = this.getChatInputElement();
    const sendButton = document.getElementById("chat-send-btn");

    const textVal = inputElement
      ? (inputElement.value ?? inputElement.textContent ?? "")
      : "";
    const hasText = !!(textVal && textVal.trim().length > 0);
    const hasAttachments = (this.attachmentFiles || []).length > 0;
    const isValid = hasText || hasAttachments;

    if (!sendButton) return;
    sendButton.disabled = !isValid;
    sendButton.style.opacity = isValid ? "1" : "0.5";
    sendButton.style.cursor = isValid ? "pointer" : "not-allowed";
  }

  // Toggle attachment menu
  toggleAttachMenu(button) {
    if (this.attachMenuOpen) {
      this.closeAttachMenu();
      return;
    }

    this.closeAllMenus();
    this.attachMenuOpen = true;

    const menu = document.createElement("div");
    menu.className = "attach-menu";
    menu.innerHTML = `
      <button data-type="photo">
        <i class="fas fa-camera"></i>
        Photo or video
      </button>
      <button data-type="document">
        <i class="fas fa-file"></i>
        Document
      </button>
      <button data-type="poll">
        <i class="fas fa-chart-bar"></i>
        Poll
      </button>
    `;

    const inputArea = document.querySelector(".chat-input-area");
    inputArea.appendChild(menu);

    // Position menu
    const rect = button.getBoundingClientRect();
    menu.style.bottom = "100%";
    menu.style.left = "0";
    menu.style.marginBottom = "8px";

    // Handle menu selections
    menu.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const type = btn.dataset.type;
        this.handleAttachMenuSelection(type);
        this.closeAttachMenu();
      });
    });
  }

  // Handle attachment menu selection
  handleAttachMenuSelection(type) {
    const fileInput = document.getElementById("file-upload-input");

    switch (type) {
      case "photo":
        fileInput.accept = "image/*,video/*";
        fileInput.click();
        break;
      case "document":
        fileInput.accept = ".pdf,.doc,.docx,.txt,.ppt,.pptx,.xls,.xlsx";
        fileInput.click();
        break;
      case "poll":
        this.createPoll();
        break;
    }
  }

  // Toggle emoji panel
  toggleEmojiPanel(button) {
    if (this.emojiPanelOpen) {
      this.closeEmojiPanel();
      return;
    }

    this.closeAllMenus();
    this.emojiPanelOpen = true;

    const emojis = [
      "😀",
      "😃",
      "😄",
      "😁",
      "😆",
      "😅",
      "😂",
      "🤣",
      "😊",
      "😇",
      "🙂",
      "🙃",
      "😌",
      "😍",
      "🥰",
      "😘",
      "😙",
      "😚",
      "😋",
      "😛",
      "😝",
      "😜",
      "🤪",
      "🤨",
      "🧐",
      "😎",
      "🤩",
      "🥳",
      "😏",
      "😒",
      "😞",
      "😔",
      "😟",
      "😕",
      "☹️",
      "😣",
      "😖",
      "😫",
      "😩",
      "🥺",
      "😢",
      "😭",
      "😤",
      "😠",
      "😡",
      "👍",
      "👎",
      "👏",
      "🙏",
      "🔥",
      "⭐",
      "💯",
      "🎉",
      "🎊",
      "✨",
      "🎯",
      "❤️",
      "💔",
      "💖",
      "🤝",
      "🤗",
      "🤔",
      "🤷",
      "🙌",
      "😴",
      "🤤",
      "😬",
      "🤯",
      "😮",
      "😲",
      "😳",
      "😵",
      "🤧",
      "🤒",
      "🤕",
      "🤑",
    ];

    const panel = document.createElement("div");
    panel.className = "emoji-panel";
    panel.innerHTML = emojis
      .map(
        (emoji) =>
          `<button class="emoji-btn" data-emoji="${emoji}">${emoji}</button>`,
      )
      .join("");

    const inputArea = document.querySelector(".chat-input-area");
    inputArea.appendChild(panel);

    // Position panel
    const rect = button.getBoundingClientRect();
    panel.style.bottom = "100%";
    panel.style.right = "0";
    panel.style.marginBottom = "8px";

    // Handle emoji selection
    panel.querySelectorAll(".emoji-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const emoji = btn.dataset.emoji;
        this.insertEmoji(emoji);
        this.closeEmojiPanel();
      });
    });
  }

  // Insert emoji at cursor position
  insertEmoji(emoji) {
    const chatInput = this.getChatInputElement();
    if (!chatInput) return;

    // Support textarea/input or contenteditable
    if (typeof chatInput.selectionStart === "number") {
      const start = chatInput.selectionStart;
      const end = chatInput.selectionEnd;
      const text = chatInput.value || "";
      chatInput.value = text.substring(0, start) + emoji + text.substring(end);
      chatInput.focus();
      chatInput.selectionStart = chatInput.selectionEnd = start + emoji.length;
    } else {
      // contenteditable fallback: append at caret not implemented — append at end
      chatInput.textContent = (chatInput.textContent || "") + emoji;
    }

    // Trigger input event for typing indicator
    chatInput.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // Mention detection: check if user typed @ and show suggestions
  async checkForMention(inputEl) {
    if (!inputEl) return;
    const caret = inputEl.selectionStart || 0;
    const textBefore = inputEl.value.substring(0, caret);
    const atIndex = textBefore.lastIndexOf("@");
    if (atIndex === -1) {
      this.hideMentionDropdown();
      return;
    }

    // ensure there's a space or start before @ (so email-like text won't trigger)
    if (atIndex > 0 && /\S/.test(textBefore.charAt(atIndex - 1))) {
      this.hideMentionDropdown();
      return;
    }

    const query = textBefore.substring(atIndex + 1);
    if (query.length === 0) {
      // show all members (limit)
    }

    try {
      const res = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/members`,
        { method: "GET" },
      );
      if (!res.ok) {
        this.hideMentionDropdown();
        return;
      }
      const data = await res.json();
      if (!data.success) return this.hideMentionDropdown();

      const members = data.members || [];
      const filtered = members
        .map((m) => ({
          id: m.user_id || m.user?.id || m.user?.user_metadata?.id,
          name:
            m.user?.user_metadata?.name ||
            m.user?.user_metadata?.full_name ||
            m.user?.email ||
            m.full_name ||
            "User",
          avatar:
            m.user?.user_metadata?.avatar ||
            m.avatar_url ||
            "/assets/images/avatars/default.svg",
        }))
        .filter(
          (m) =>
            m.name &&
            m.name.toLowerCase().includes((query || "").toLowerCase()),
        )
        .slice(0, 8);

      if (filtered.length === 0) return this.hideMentionDropdown();

      this.mentionSuggestions = filtered;
      this.showMentionDropdown(inputEl, atIndex, query);
    } catch (e) {
      console.error("Mention fetch error:", e);
      this.hideMentionDropdown();
    }
  }

  showMentionDropdown(inputEl, atIndex, query) {
    this.hideMentionDropdown();
    const container = document.createElement("div");
    container.className = "mention-dropdown";
    container.innerHTML = this.mentionSuggestions
      .map(
        (m) =>
          `<div class="mention-item" data-userid="${
            m.id
          }" data-name="${this.escapeHtml(m.name)}"><img src="${
            m.avatar
          }" alt=""/><span>${this.escapeHtml(m.name)}</span></div>`,
      )
      .join("");

    const inputArea = document.querySelector(".chat-input-area");
    inputArea.appendChild(container);

    container.querySelectorAll(".mention-item").forEach((el) => {
      el.addEventListener("click", (e) => {
        const uid = el.dataset.userid;
        const name = el.dataset.name;
        this.insertMentionAtCursor(inputEl, atIndex, name, uid);
        this.hideMentionDropdown();
      });
    });

    this.mentionDropdown = container;
  }

  hideMentionDropdown() {
    if (this.mentionDropdown) {
      this.mentionDropdown.remove();
      this.mentionDropdown = null;
    }
  }

  insertMentionAtCursor(inputEl, atIndex, displayName, userId) {
    const start = atIndex;
    const end = inputEl.selectionStart || inputEl.value.length;
    const before = inputEl.value.substring(0, start);
    const after = inputEl.value.substring(end);
    const mentionText = `@${displayName} `;
    inputEl.value = before + mentionText + after;
    inputEl.focus();
    const pos = before.length + mentionText.length;
    inputEl.selectionStart = inputEl.selectionEnd = pos;

    // track mentioned user id to be sent to server
    this.mentionedUsers = this.mentionedUsers || [];
    if (!this.mentionedUsers.includes(userId)) this.mentionedUsers.push(userId);
  }

  // Close all menus
  closeAllMenus() {
    this.closeAttachMenu();
    this.closeEmojiPanel();
  }

  // دالة لعرض قائمة الخيارات للرسائل
  showMessageMenu(event, message) {
    event.preventDefault();
    event.stopPropagation();

    // remove any existing menu
    this.hideMessageMenu();

    const isOwn = message.sender_id === this.getCurrentUserId();
    const hasAttachment = message.attachments && message.attachments.length > 0;

    // Build HTML for context menu
    const html = this.createContextMenuHTML(message, isOwn, hasAttachment);
    const wrapper = document.createElement("div");
    wrapper.className = "message-context-menu";
    wrapper.dataset.messageId = message.message_id;
    wrapper.innerHTML = html;

    document.body.appendChild(wrapper);
    this.positionMessageMenu(event, wrapper);

    // Attach item click handlers
    wrapper.querySelectorAll(".context-menu-item").forEach((el) => {
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const action = el.dataset.action;
        this.handleMessageAction(action, message);
        this.hideMessageMenu();
      });
    });

    this.currentMessageMenu = wrapper;
  }

  // Generate context menu HTML (RTL-friendly)
  createContextMenuHTML(message, isOwn, hasAttachment) {
    const menuItems = [];

    // Core Options
    menuItems.push({ action: "reply", text: "رد" });

    if (isOwn) {
      menuItems.push({ action: "edit", text: "تعديل" });
    } else {
      menuItems.push({ action: "reply-privately", text: "الرد على الخاص" });
    }

    // Management Options
    menuItems.push({ action: "pin", text: "تثبيت" });
    menuItems.push({ action: "copy", text: "نسخ" });

    if (isOwn) {
      menuItems.push({ action: "delete", text: "حذف" });
    }

    // Attachment Options
    if (hasAttachment) {
      menuItems.push({ action: "copy-filename", text: "نسخ اسم الملف" });
      menuItems.push({ action: "save-as", text: "حفظ باسم..." });
    }

    const itemsHTML = menuItems
      .map(
        (item) =>
          `<li class="context-menu-item" data-action="${item.action}">${item.text}</li>`,
      )
      .join("");

    return `<ul class="message-context-menu-list" data-message-id="${message.message_id}">${itemsHTML}</ul>`;
  }

  // دالة لتحديد موقع القائمة
  positionMessageMenu(event, menu) {
    const rect = menu.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const clickY = event.clientY;

    // إذا كان هناك مساحة كافية أسفل المؤشر، ضع القائمة أسفل، وإلا ضعها فوق
    if (clickY + rect.height + 10 < viewportHeight) {
      menu.style.top = `${clickY + 10}px`;
      menu.dataset.placement = "below";
    } else {
      menu.style.top = `${clickY - rect.height - 10}px`;
      menu.dataset.placement = "above";
    }

    // تحديد الموقع الأفقي
    menu.style.left = `${Math.min(
      event.clientX + 10,
      window.innerWidth - rect.width - 10,
    )}px`;
  }

  // إخفاء القائمة
  hideMessageMenu() {
    if (this.currentMessageMenu) {
      this.currentMessageMenu.remove();
      this.currentMessageMenu = null;
    }
  }

  // معالجة إجراءات القائمة
  handleMessageAction(action, message) {
    switch (action) {
      case "reply":
        this.setReplyTo(message);
        break;
      case "reply-privately":
        this.initiatePrivateChat(message);
        break;
      case "edit":
        this.setEditMode(message);
        break;
      case "pin":
        this.pinMessage(message.message_id);
        break;
      case "copy":
        this.copyMessageText(message);
        break;
      case "copy-filename":
        this.copyFileName(message);
        break;
      case "save-as":
        this.saveAttachment(message);
        break;
      case "delete":
        this.deleteMessage(message.message_id);
        break;
    }
  }

  async initiatePrivateChat(message) {
    const recipientId = message.sender_id;
    if (!recipientId || recipientId === this.getCurrentUserId()) {
      this.showError("لا يمكن بدء محادثة شخصية مع نفسك.");
      return;
    }

    try {
      this.showToast("جاري إنشاء/إيجاد الدردشة الشخصية...");

      // 1. استدعاء API لإنشاء/إيجاد الدردشة الشخصية
      const res = await this.authFetch("/api/v1/chat/dm/find-or-create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientId }),
      });

      if (!res.ok) throw new Error("Failed to find or create chat");

      const data = await res.json();

      if (data.success && data.chatId) {
        const chatId = data.chatId; // مثال: DM_user1_user2
        const chatType = "dm";

        // 2. التنقل إلى صفحة الدردشة الشخصية الجديدة عبر وظيفة loadContent
        if (window.loadContent) {
          window.loadContent(
            `/user-dashboard/chat/${chatType}/${chatId}`,
            "chat",
            true,
          );
          this.showToast("تم التحويل إلى الدردشة الشخصية.");
        } else {
          window.location.href = `/user-dashboard/chat/${chatType}/${chatId}`;
        }

        this.hideMessageMenu();
      } else {
        this.showError(
          "فشل في بدء الدردشة الشخصية: " + (data.error || "خطأ غير معروف"),
        );
      }
    } catch (error) {
      console.error("❌ Error initiating private chat:", error);
      this.showError("حدث خطأ أثناء محاولة بدء الدردشة الشخصية.");
    }
  }

  copyMessageText(message) {
    navigator.clipboard
      .writeText(message.message_text)
      .then(() => this.showToast("Message copied to clipboard"))
      .catch((err) => console.error("Failed to copy text:", err));
  }

  copyFileName(message) {
    if (message.attachments && message.attachments.length > 0) {
      const fileName = message.attachments[0].file_name || "file";
      navigator.clipboard
        .writeText(fileName)
        .then(() => this.showToast("File name copied to clipboard"))
        .catch((err) => console.error("Failed to copy file name:", err));
    }
  }

  saveAttachment(message) {
    if (message.attachments && message.attachments.length > 0) {
      const attachment = message.attachments[0];
      const url = attachment.file_url;
      const filename = attachment.file_name || "download";

      // Try to fetch the resource and force download to ensure it works across origins
      fetch(url, { mode: "cors" })
        .then((resp) => {
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          return resp.blob();
        })
        .then((blob) => {
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = blobUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        })
        .catch((err) => {
          console.warn(
            "Direct fetch download failed, falling back to proxy navigation:",
            err,
          );
          // Fallback: open server-side proxy which returns Content-Disposition for download
          const proxyUrl = `/api/v1/workspaces/${
            this.workspaceId
          }/chat/attachments/download?url=${encodeURIComponent(
            url,
          )}&filename=${encodeURIComponent(filename)}`;
          const w = window.open(proxyUrl, "_blank", "noopener,noreferrer");
          if (!w)
            this.showError(
              "Popup blocked. Please allow popups to download the file.",
            );
        });
    }
  }

  showToast(message) {
    const toast = document.createElement("div");
    toast.className = "chat-toast";
    toast.textContent = message;
    toast.style.cssText = `
    position: fixed;
    bottom: 20px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--color-gray-800);
    color: white;
    padding: 12px 20px;
    border-radius: var(--radius-lg);
    z-index: 10000;
    font-size: var(--font-size-sm);
  `;

    document.body.appendChild(toast);

    setTimeout(() => {
      document.body.removeChild(toast);
    }, 3000);
  }

  closeAttachMenu() {
    const menu = document.querySelector(".attach-menu");
    if (menu) menu.remove();
    this.attachMenuOpen = false;
  }

  closeEmojiPanel() {
    const panel = document.querySelector(".emoji-panel");
    if (panel) panel.remove();
    this.emojiPanelOpen = false;
  }

  // Generate client message ID for deduplication
  generateClientMessageId() {
    return `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  async sendMessage() {
    const chatInput = this.getChatInputElement();
    const rawText = chatInput
      ? (chatInput.value ?? chatInput.textContent ?? "")
      : "";
    const messageText = (rawText || "").trim();
    if (this.isSending) return;

    if (!messageText && !this.hasAttachments()) {
      this.showError("Please enter a message or attach a file");
      return;
    }

    // If we're editing an existing message, perform update instead of sending new
    if (this.editingMessage) {
      const messageId = this.editingMessage.message_id;
      try {
        this.isSending = true;
        this.setSendingState(true);
        const updated = await this.editMessage(messageId, messageText);
        if (updated) {
          const norm = this.normalizeMessage(updated);
          const idx = this.messages.findIndex(
            (m) => m.message_id === norm.message_id,
          );
          if (idx !== -1) this.messages[idx] = norm;
          else this.messages.push(norm);
          this.renderMessages();
          this.scrollToBottom();
        }
        this.editingMessage = null;
        this.renderEditMode();
        if (chatInput) chatInput.value = "";
        this.cancelReply();
        this.stopTyping();
        this.mentionedUsers = [];
        if (chatInput) chatInput.placeholder = "write a message.....";
      } catch (err) {
        console.error("❌ Error editing message from send flow:", err);
        this.showError(`Failed to edit message: ${err.message || err}`);
      } finally {
        this.isSending = false;
        this.setSendingState(false);
      }
      return;
    }

    this.isSending = true;
    this.setSendingState(true);

    try {
      const clientTempId = this.generateClientMessageId();

      const messageData = {
        client_temp_id: clientTempId,
        message_text: messageText,
        reply_to_message_id: this.replyToMessage?.message_id || null,
        attachments: [],
        mentioned_users: this.mentionedUsers || [],
        private_to: this.privateRecipient || null,
      };

      console.log("📤 Sending message:", messageData);

      // Add temp id immediately for deduplication
      this.sentClientIds.add(clientTempId);

      // Create temporary message for optimistic UI
      const tempMessage = {
        message_id: `temp-${clientTempId}`,
        client_temp_id: clientTempId,
        sender_id: this.getCurrentUserId(),
        message_text: messageText,
        created_at: new Date().toISOString(),
        user: this.currentUser || { id: this.getCurrentUserId() },
        user_profile:
          (this.currentUser && this.currentUser.user_metadata) || {},
        is_edited: false,
        reactions: [],
        reply_to: this.replyToMessage,
        attachments: this.attachmentFiles.map((file) => ({
          file_name: file.name,
          file_type: file.type,
          file_size: file.size,
          file_url: URL.createObjectURL(file),
        })),
      };

      // Optimistic UI: Add temporary message
      this.messages.push(tempMessage);
      this.renderMessages();
      this.scrollToBottom();

      if (this.hasAttachments()) {
        try {
          const uploaded = await this.uploadAttachments();
          messageData.attachments = uploaded || [];
          this.attachmentFiles = [];
          this.renderAttachmentPreview();
        } catch (err) {
          console.error("❌ Attachment upload failed:", err);
          throw err;
        }
      }

      const uid = this.getCurrentUserId();
      if (!uid) {
        throw new Error("Not authenticated");
      }

      if (this.socket && this.socket.connected) {
        const socketResp = await new Promise((resolve) => {
          this.socket.emit(
            "workspace:chat:send",
            {
              workspaceId: this.workspaceId,
              chatId:
                this.chatId ||
                (typeof window !== "undefined" ? window.CHAT_ID : null),
              userId: uid,
              ...messageData,
            },
            (resp) => resolve(resp),
          );
        });

        if (!socketResp || !socketResp.success) {
          console.error(
            "❌ Socket send failed:",
            socketResp && socketResp.error,
          );
          throw new Error(socketResp?.error || "Socket send failed");
        }

        console.log("✅ Message sent via socket:", socketResp.message);

        // Remove temporary message and add the real one
        this.messages = this.messages.filter(
          (m) => m.message_id !== `temp-${clientTempId}`,
        );
        if (socketResp.message) {
          this.messages.push(this.normalizeMessage(socketResp.message));
          this.renderMessages();
          this.scrollToBottom();
        }
      } else {
        const response = await this.authFetch(
          `/api/v1/workspaces/${this.workspaceId}/chat`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(messageData),
          },
        );

        const data = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error((data && data.error) || `HTTP ${response.status}`);
        }

        if (!data.success) {
          throw new Error(data.error || "Failed to send message");
        }

        console.log("✅ Message sent successfully via REST");

        // Remove temporary message and add the real one
        this.messages = this.messages.filter(
          (m) => m.message_id !== `temp-${clientTempId}`,
        );
        if (data.message) {
          this.messages.push(this.normalizeMessage(data.message));
          this.renderMessages();
          this.scrollToBottom();
        }
      }

      chatInput.value = "";
      this.cancelReply();
      this.stopTyping();
      // clear private reply mode
      this.privateRecipient = null;
      if (chatInput) chatInput.placeholder = "write a message.....";
      this.mentionedUsers = [];
    } catch (error) {
      console.error("❌ Error sending message:", error);
      this.showError(`Failed to send message: ${error.message}`);

      // Remove temporary message on error
      this.messages = this.messages.filter(
        (m) => !m.client_temp_id || !this.sentClientIds.has(m.client_temp_id),
      );
      this.renderMessages();
    } finally {
      this.isSending = false;
      this.setSendingState(false);
    }
  }

  async uploadAttachments() {
    if (!this.hasAttachments()) return [];
    const form = new FormData();
    // Append files
    this.attachmentFiles.forEach((f) => form.append("files", f));

    // Request server to store files in a workspace-specific folder
    const folder = `workspaces/${this.workspaceId}/chat_attachments`;
    form.append("folder", folder);

    let res;
    try {
      res = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/attachments`,
        {
          method: "POST",
          body: form,
        },
      );
    } catch (networkErr) {
      throw new Error(
        `Attachment upload network error: ${networkErr.message || networkErr}`,
      );
    }

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Attachment upload failed: HTTP ${res.status} ${txt}`);
    }

    const data = await res.json().catch(() => null);
    if (!data || !data.success) {
      throw new Error(
        (data && data.error) ||
          "Attachment upload failed: invalid server response",
      );
    }

    // Validate attachments array from server
    const attachments = data.attachments || [];
    if (!Array.isArray(attachments) || attachments.length === 0) {
      throw new Error(
        "Attachment upload failed: server returned no attachments",
      );
    }

    for (const att of attachments) {
      if (!att.file_url || !att.file_name) {
        throw new Error(
          "Attachment upload failed: missing file_url or file_name in server response",
        );
      }
    }

    return attachments;
  }

  setSendingState(isSending) {
    const sendButton = document.getElementById("chat-send-btn");
    const chatInput = this.getChatInputElement();

    if (sendButton && chatInput) {
      if (isSending) {
        sendButton.disabled = true;
        sendButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        if (typeof chatInput.disabled !== "undefined")
          chatInput.disabled = true;
        else chatInput.setAttribute("contenteditable", "false");
      } else {
        sendButton.disabled = false;
        sendButton.innerHTML = '<i class="fas fa-paper-plane"></i>';
        if (typeof chatInput.disabled !== "undefined")
          chatInput.disabled = false;
        else chatInput.setAttribute("contenteditable", "true");
      }
    }
  }

  handleNewMessage(message) {
    // Normalize incoming message first
    const msg = this.normalizeMessage(message);

    // Quick debug: if normalization still yields generic user, log the raw payload
    try {
      const dn = this.getDisplayName(msg);
      const avatarCandidate =
        (msg.user_profile &&
          (msg.user_profile.avatar_url || msg.user_profile.avatar)) ||
        (msg.user &&
          (msg.user.user_metadata?.avatar ||
            msg.user.avatar ||
            msg.user.avatar_url)) ||
        msg.sender_avatar ||
        msg.profile_picture ||
        null;
      if (dn === "User" || !avatarCandidate) {
        console.debug("WorkspaceChat: incoming message missing display info:", {
          messageId: msg.message_id,
          keys: Object.keys(msg || {}),
          sample: msg,
        });
      }
    } catch (e) {
      // ignore debug errors
    }

    // Deduplication logic
    if (msg.client_temp_id && this.sentClientIds.has(msg.client_temp_id)) {
      console.log("🔄 Deduplicating message:", msg.client_temp_id);
      this.sentClientIds.delete(msg.client_temp_id);
      return;
    }

    if (this.messages.some((m) => m.message_id === msg.message_id)) {
      return;
    }

    this.messages.push(msg);
    this.renderMessages();
    this.scrollToBottom();

    if (!document.hasFocus() && msg.user_id !== this.getCurrentUserId()) {
      this.showNotification(msg);
    }
  }

  showNotification(message) {
    const userName = message.user?.user_metadata?.name || "User";
    const messageText =
      message.message_text.length > 50
        ? message.message_text.substring(0, 50) + "..."
        : message.message_text;

    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(`${userName} - Workspace Chat`, {
        body: messageText,
        icon:
          message.user?.user_metadata?.avatar ||
          "/assets/images/avatars/default.svg",
      });
    }
  }

  showError(message) {
    console.error("Chat Error:", message);

    const toast = document.createElement("div");
    toast.className = "chat-error-toast";
    toast.textContent = message;
    toast.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: #ef4444;
      color: white;
      padding: 12px 16px;
      border-radius: 8px;
      z-index: 10000;
      max-width: 300px;
    `;

    document.body.appendChild(toast);

    setTimeout(() => {
      document.body.removeChild(toast);
    }, 5000);
  }

  async loadMessages(limit = null, before = null) {
    try {
      const params = new URLSearchParams();
      if (limit !== null && limit !== undefined)
        params.set("limit", String(limit));
      if (before) params.set("before", before);

      const qs = params.toString() ? `?${params.toString()}` : "";
      const response = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat${qs}`,
        { method: "GET" },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        this.messages = (data.messages || []).map((m) =>
          this.normalizeMessage(m),
        );
        this.renderMessages();

        // Fetch last-read message id for this user in this workspace
        try {
          const lr = await this.fetchLastReadMessageId();
          if (lr && lr.last_read_message_id) {
            // if message exists in loaded messages, scroll to it
            const exists = this.messages.some(
              (mm) => mm.message_id === lr.last_read_message_id,
            );
            if (exists) this.scrollToMessage(lr.last_read_message_id);
            else this.scrollToBottom();
          } else {
            this.scrollToBottom();
          }
        } catch (e) {
          console.warn(
            "Failed to fetch last-read, falling back to bottom:",
            e?.message || e,
          );
          this.scrollToBottom();
        }
      }
    } catch (error) {
      console.error("❌ Error loading messages:", error);
      this.showError("Failed to load messages");
    }
  }

  async loadPinnedMessages() {
    try {
      const response = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/pinned`,
        { method: "GET" },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        this.pinnedMessages = data.pinnedMessages || [];
        if (this.pinnedMessages.length > 0) {
          this.currentPinnedIndex = this.pinnedMessages.length - 1;
        } else {
          this.currentPinnedIndex = -1;
        }
        this.renderPinnedMessages();
      }
    } catch (error) {
      console.error("❌ Error loading pinned messages:", error);
      this.showError("Failed to load pinned messages");
    }
  }

  createPoll() {
    // Render a modal dialog for poll creation
    try {
      this.hideMessageMenu();
      const modal = document.createElement("div");
      modal.className = "poll-modal";
      modal.innerHTML = `
        <div class="poll-modal-backdrop"></div>
        <div class="poll-modal-card">
          <div class="poll-modal-header">
            <h3>New poll</h3>
            <button class="poll-close">&times;</button>
          </div>
          <div class="poll-modal-body">
            <label>Question</label>
            <input type="text" id="poll-question" placeholder="Ask a question..." />
            <div id="poll-options">
              <div class="poll-option"><input type="text" placeholder="Option 1" /> <input type="radio" name="poll-correct" class="poll-correct" style="display:none"/></div>
              <div class="poll-option"><input type="text" placeholder="Option 2" /> <input type="radio" name="poll-correct" class="poll-correct" style="display:none"/></div>
            </div>
            <button id="add-poll-option">Add option</button>
            <div class="poll-settings">
              <label><input type="checkbox" id="poll-anonymous"/> Anonymous answers</label>
              <label><input type="checkbox" id="poll-multiple"/> Allow multiple choice</label>
              <label><input type="checkbox" id="poll-quiz"/> Quiz mode</label>
            </div>
            <div id="poll-explanation-container" class="hidden">
              <label>Explanation</label>
              <textarea id="poll-explanation" placeholder="Explanation for correct answer"></textarea>
            </div>
          </div>
          <div class="poll-modal-footer">
            <button id="poll-cancel">Cancel</button>
            <button id="poll-create" class="primary">Create Poll</button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);

      const close = () => modal.remove();
      modal.querySelector(".poll-close").addEventListener("click", close);
      modal.querySelector("#poll-cancel").addEventListener("click", close);

      const addOptionBtn = modal.querySelector("#add-poll-option");
      addOptionBtn.addEventListener("click", (e) => {
        e.preventDefault();
        const opts = modal.querySelector("#poll-options");
        const idx = opts.children.length + 1;
        const div = document.createElement("div");
        div.className = "poll-option";
        div.innerHTML = `<input type="text" placeholder="Option ${idx}" /> <input type="radio" name="poll-correct" class="poll-correct" style="display:none"/> <button class="remove-option">&times;</button>`;
        opts.appendChild(div);
        div
          .querySelector(".remove-option")
          .addEventListener("click", () => div.remove());
      });

      const quizToggle = modal.querySelector("#poll-quiz");
      quizToggle.addEventListener("change", (e) => {
        const ex = modal.querySelector("#poll-explanation-container");
        const radios = modal.querySelectorAll(".poll-correct");
        if (e.target.checked) {
          ex.classList.remove("hidden");
          radios.forEach((r) => (r.style.display = "inline-block"));
        } else {
          ex.classList.add("hidden");
          radios.forEach((r) => (r.style.display = "none"));
        }
      });

      modal.querySelector("#poll-create").addEventListener("click", () => {
        const questionInput = modal.querySelector("#poll-question");
        const optionDivs = Array.from(
          modal.querySelectorAll("#poll-options .poll-option"),
        );
        const opts = optionDivs
          .map((d) => ({
            text: d.querySelector('input[type="text"]').value.trim(),
            is_correct: !!d.querySelector(".poll-correct")?.checked,
          }))
          .filter((o) => o.text);
        if (!questionInput.value.trim())
          return this.showError("Question is required");
        if (opts.length < 2)
          return this.showError("Please add at least two options");

        const payload = {
          message_text: `Poll: ${questionInput.value.trim()}`,
          poll: {
            question: questionInput.value.trim(),
            options: opts,
            is_anonymous: !!modal.querySelector("#poll-anonymous").checked,
            allow_multiple_choice:
              !!modal.querySelector("#poll-multiple").checked,
            is_quiz_mode: !!modal.querySelector("#poll-quiz").checked,
            explanation:
              modal.querySelector("#poll-explanation")?.value || null,
          },
        };

        this.sendPoll(payload);
        close();
      });
    } catch (e) {
      console.error("❌ Poll creation failed", e);
    }
  }

  async sendPoll(payload) {
    try {
      const clientTempId = this.generateClientMessageId();
      if (this.socket && this.socket.connected) {
        const uid = this.getCurrentUserId();
        if (!uid) throw new Error("Not authenticated to send polls");
        const resp = await new Promise((resolve) => {
          this.socket.emit(
            "workspace:chat:send",
            {
              workspaceId: this.workspaceId,
              userId: uid,
              client_temp_id: clientTempId,
              message_text: payload.message_text,
              poll: payload.poll,
            },
            (r) => resolve(r),
          );
        });

        if (resp && resp.success && resp.message) {
          this.messages.push(this.normalizeMessage(resp.message));
          this.renderMessages();
          this.scrollToBottom();
        }
      } else {
        const res = await this.authFetch(
          `/api/v1/workspaces/${this.workspaceId}/chat`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              client_temp_id: clientTempId,
              message_text: payload.message_text,
              poll: payload.poll,
            }),
          },
        );
        const data = await res.json().catch(() => null);
        if (data.success && data.message) {
          this.messages.push(this.normalizeMessage(data.message));
          this.renderMessages();
          this.scrollToBottom();
        }
      }
    } catch (err) {
      console.error("❌ Failed to send poll", err);
      this.showError("Failed to send poll");
    }
  }

  handleTyping() {
    if (!this.isTyping) {
      this.isTyping = true;
      try {
        const uid = this.getCurrentUserId();
        const uname = this.getCurrentUserName();
        if (this.socket && this.socket.connected && uid) {
          this.socket.emit("workspace:chat:typing", {
            workspaceId: this.workspaceId,
            userId: uid,
            userName: uname,
            isTyping: true,
          });
        }
      } catch (e) {
        console.warn("handleTyping: unable to emit typing event", e);
      }
    }

    clearTimeout(this.typingTimeout);
    this.typingTimeout = setTimeout(() => {
      this.stopTyping();
    }, 3000);
  }

  stopTyping() {
    if (this.isTyping) {
      this.isTyping = false;
      try {
        const uid = this.getCurrentUserId();
        const uname = this.getCurrentUserName();
        if (this.socket && this.socket.connected && uid) {
          this.socket.emit("workspace:chat:typing", {
            workspaceId: this.workspaceId,
            userId: uid,
            userName: uname,
            isTyping: false,
          });
        }
      } catch (e) {
        console.warn("stopTyping: unable to emit typing stop", e);
      }
    }
  }

  handleTypingIndicator(data) {
    const typingIndicator = document.getElementById("typing-indicator");

    if (!typingIndicator) return;

    if (data.userId === this.getCurrentUserId()) return;

    if (data.isTyping) {
      typingIndicator.textContent = `${data.userName} is typing...`;
      typingIndicator.classList.remove("hidden");
    } else {
      typingIndicator.classList.add("hidden");
    }
  }

  handleMessageEdited(message) {
    const msg = this.normalizeMessage(message);
    const index = this.messages.findIndex(
      (m) => m.message_id === msg.message_id,
    );
    if (index !== -1) {
      this.messages[index] = msg;
      this.renderMessages();
    }
  }

  handleMessageDeleted(messageId) {
    this.messages = this.messages.filter((m) => m.message_id !== messageId);
    this.renderMessages();
  }

  handleMessagePinned(message) {
    this.pinnedMessages.push(message);
    this.renderPinnedMessages();
  }

  handleMessageUnpinned(messageId) {
    this.pinnedMessages = this.pinnedMessages.filter(
      (m) => m.message_id !== messageId,
    );
    this.renderPinnedMessages();
  }

  handleReactionAdded(messageId, reaction) {
    const message = this.messages.find((m) => m.message_id === messageId);
    if (message) {
      message.reactions = message.reactions || [];
      message.reactions.push(reaction);
      this.renderMessages();
    }
  }

  handleReactionRemoved(messageId, reaction) {
    const message = this.messages.find((m) => m.message_id === messageId);
    if (message && message.reactions) {
      message.reactions = message.reactions.filter(
        (r) => !(r.user_id === reaction.user_id && r.emoji === reaction.emoji),
      );
      this.renderMessages();
    }
  }

  hasAttachments() {
    return this.attachmentFiles && this.attachmentFiles.length > 0;
  }

  renderAttachmentPreview() {
    const inputArea = document.querySelector(".chat-input-area");
    if (!inputArea) return;

    let container = document.getElementById("chat-attachment-preview");
    if (!container) {
      container = document.createElement("div");
      container.id = "chat-attachment-preview";
      container.className = "chat-attachment-preview";
      const inputBar = inputArea.querySelector(".chat-input-bar");
      if (inputBar) inputArea.insertBefore(container, inputBar);
      else inputArea.appendChild(container);
    }

    container.innerHTML = "";

    if (!this.hasAttachments()) {
      container.classList.add("hidden");
      return;
    }

    container.classList.remove("hidden");

    this.attachmentFiles.forEach((file, idx) => {
      const item = document.createElement("div");
      item.className = "attachment-item";

      if (file.type && file.type.startsWith("image/")) {
        const img = document.createElement("img");
        img.className = "attachment-thumb";
        img.src = URL.createObjectURL(file);
        img.onload = () => URL.revokeObjectURL(img.src);
        item.appendChild(img);
      } else {
        const icon = document.createElement("div");
        icon.className = "attachment-icon";
        icon.textContent = file.name.split(".").pop().toUpperCase();
        item.appendChild(icon);
      }

      const info = document.createElement("div");
      info.className = "attachment-info";
      info.innerHTML = `<div class="attachment-name">${this.escapeHtml(
        file.name,
      )}</div><div class="attachment-size">${(file.size / 1024) | 0} KB</div>`;
      item.appendChild(info);

      const removeBtn = document.createElement("button");
      removeBtn.className = "attachment-remove-btn";
      removeBtn.title = "Remove attachment";
      removeBtn.innerHTML = "&times;";
      removeBtn.addEventListener("click", () => {
        this.attachmentFiles.splice(idx, 1);
        this.renderAttachmentPreview();
      });
      item.appendChild(removeBtn);

      container.appendChild(item);
    });
  }

  // Render a single attachment (file card or media preview)
  renderAttachment(attachment) {
    if (!attachment) return "";
    const fileType = attachment.file_type || attachment.type || "";
    const fileUrl =
      attachment.file_url || attachment.url || attachment.fileUrl || "";
    const fileName = attachment.file_name || attachment.name || "file";
    const fileSize = attachment.file_size || attachment.size || 0;

    if (fileType.startsWith("image/") || fileType.startsWith("video/")) {
      return `
        <div class="message-attachment message-media" data-url="${fileUrl}" data-type="${fileType}">
          <a href="${fileUrl}" target="_blank" rel="noopener noreferrer" title="View media">
            ${
              fileType.startsWith("image/")
                ? `<img src="${fileUrl}" alt="${this.escapeHtml(
                    fileName,
                  )}" class="chat-image-preview">`
                : `<video src="${fileUrl}" controls class="chat-video-preview"></video>`
            }
          </a>
        </div>
      `;
    } else {
      return `
        <div class="message-attachment message-file" data-url="${fileUrl}">
          <i class="fas fa-file-alt"></i>
          <span class="file-name">${this.escapeHtml(fileName)}</span>
          <span class="file-size">${(fileSize / (1024 * 1024)).toFixed(
            2,
          )} MB</span>
          <a href="${fileUrl}" download="${this.escapeHtml(
            fileName,
          )}" target="_blank" rel="noopener noreferrer" title="Download" class="download-link">
            <i class="fas fa-download"></i>
          </a>
        </div>
      `;
    }
  }

  // Enhanced message creation with proper display names
  createMessageElement(message) {
    const currentUserId = this.getCurrentUserId();
    const isOwn = currentUserId && message.sender_id === currentUserId;

    // Determine display name and avatar from multiple possible shapes
    const displayName = this.getDisplayName(message);

    // avatar fallbacks: user_profile.avatar_url, user_profile.avatar,
    // user.user_metadata.avatar, user.avatar, user.avatar_url
    const avatar =
      (message.user_profile &&
        (message.user_profile.avatar_url || message.user_profile.avatar)) ||
      (message.user &&
        (message.user.user_metadata?.avatar ||
          message.user.avatar ||
          message.user.avatar_url)) ||
      message.sender_avatar ||
      message.profile_picture ||
      "/assets/images/avatars/default.svg";

    // 🌟 المنطق الجديد لتحديد ما إذا كان يجب إظهار الأفاتار واسم المرسل 🌟
    const messageIndex = this.messages.indexOf(message);
    const prevMessage = this.messages[messageIndex - 1];
    // إظهار الأفاتار واسم المرسل إذا لم تكن هناك رسالة سابقة، أو إذا كانت الرسالة السابقة من مرسل مختلف
    const showHeaderAndAvatar =
      !prevMessage || prevMessage.sender_id !== message.sender_id;

    const messageEl = document.createElement("div");
    // keep legacy class and add new standardized 'message-item' for CSS compatibility
    messageEl.className = `chat-message message-item ${isOwn ? "own-message" : "other-message"} ${showHeaderAndAvatar ? "" : "grouped"}`;
    messageEl.dataset.messageId = message.message_id;

    // Render attachments (if any)
    const attachmentsHtml =
      message.attachments && message.attachments.length > 0
        ? message.attachments.map((att) => this.renderAttachment(att)).join("")
        : "";

    const editedStamp = message.is_edited
      ? `<span class="edited-stamp" title="Edited at ${this.formatTime(
          message.updated_at || message.created_at,
        )}">(edited)</span>`
      : "";

    messageEl.innerHTML = `
      <div class="message-avatar ${showHeaderAndAvatar ? "" : "hidden"}">
        <img src="${avatar}" alt="${displayName}" data-avatar="${avatar}" data-name="${this.escapeHtml(
          displayName,
        )}">
      </div>
      <div class="message-bubble-container">
        <div class="message-bubble">
          <div class="message-content">
            ${
              !isOwn && showHeaderAndAvatar
                ? `
              <div class="message-header">
                <span class="message-sender">${this.escapeHtml(
                  displayName,
                )}</span>
              </div>
            `
                : ""
            }

            ${message.reply_to ? this.renderReplyTo(message.reply_to) : ""}

            ${attachmentsHtml}

            ${
              message.message_text
                ? `<div class="message-text">${this.escapeHtml(
                    message.message_text,
                  )}</div>`
                : ""
            }

            <div class="message-time">${editedStamp}${this.formatTime(
              message.created_at,
            )}</div>
          </div>

          <div class="message-hover-actions">
            <button class="action-btn reaction-panel-toggle" title="React" data-action="toggle-emoji-panel">
              <i class="fas fa-smile"></i>
            </button>
            <button class="action-btn context-menu-toggle" title="More options" data-action="toggle-context-menu">
              <i class="fas fa-ellipsis-v"></i>
            </button>
          </div>
        </div>

        ${this.renderReactions(
          message.reactions || [],
          message.message_id,
          isOwn,
        )}
      </div>
    `;

    this.attachMessageActions(messageEl, message);
    return messageEl;
  }

  // Try several fallbacks to determine the current user's id when
  // `this.currentUser` is not available (e.g., auth/me failed).
  getCurrentUserId() {
    try {
      if (this.currentUser && this.currentUser.id) return this.currentUser.id;
      if (typeof window !== "undefined" && window.CURRENT_USER_ID)
        return window.CURRENT_USER_ID;

      // meta tag: <meta name="current-user-id" content="...">
      const m = document.querySelector('meta[name="current-user-id"]');
      if (m && m.content) return m.content;

      // data attribute on a container: <div id="dashboard" data-current-user-id="...">
      const el = document.querySelector("[data-current-user-id]");
      if (el && el.dataset && el.dataset.currentUserId)
        return el.dataset.currentUserId;

      // workspace members JSON rendered into DOM (common pattern)
      const wm =
        document.getElementById("workspace-members-json") ||
        document.getElementById("workspace-data");
      if (wm) {
        try {
          const json = wm.textContent || wm.innerText || wm.value || "";
          const parsed = JSON.parse(json);
          if (parsed && parsed.current_user_id) return parsed.current_user_id;
          if (parsed && parsed.currentUserId) return parsed.currentUserId;
        } catch (e) {
          // ignore parse errors
        }
      }

      // as a last resort, try finding an element in the members list marked as 'you'
      const youEl = document.querySelector(
        '.workspace-member.you, .member.you, [data-you="true"], .workspace-member.current, .member.current',
      );
      if (youEl) {
        const ds = youEl.dataset || {};
        if (ds.userid) return ds.userid;
        if (ds.userId) return ds.userId;
        if (ds.user_id) return ds.user_id;
        if (ds.id) return ds.id;
      }

      // Scan members list for an element that contains "(you)" or has common markers
      const memberEls = document.querySelectorAll(
        ".workspace-member, .member, .workspace-member-item, .member-item, li.member",
      );
      for (const el of memberEls) {
        try {
          const text = (el.textContent || "").toLowerCase();
          if (
            text.includes("(you)") ||
            text.includes(" you ") ||
            el.classList.contains("you") ||
            el.classList.contains("current") ||
            el.dataset?.you === "true"
          ) {
            const ds = el.dataset || {};
            if (ds.userId) return ds.userId;
            if (ds.userid) return ds.userid;
            if (ds.user_id) return ds.user_id;
            if (ds.id) return ds.id;
          }
        } catch (e) {}
      }
    } catch (e) {}
    return null;
  }

  // Try to resolve a display name for the current user when `this.currentUser` may be missing
  getCurrentUserName() {
    try {
      if (this.currentUser && this.currentUser.user_metadata) {
        return (
          this.currentUser.user_metadata.name ||
          this.currentUser.user_metadata.full_name ||
          this.currentUser.full_name ||
          null
        );
      }
      if (typeof window !== "undefined") {
        if (window.CURRENT_USER_NAME) return window.CURRENT_USER_NAME;
      }
      const meta = document.querySelector('meta[name="current-user-name"]');
      if (meta && meta.content) return meta.content;

      // fallback: try to read from members JSON or element
      const wm =
        document.getElementById("workspace-members-json") ||
        document.getElementById("workspace-data");
      if (wm) {
        try {
          const json = wm.textContent || wm.innerText || wm.value || "";
          const parsed = JSON.parse(json);
          if (parsed && parsed.current_user_name)
            return parsed.current_user_name;
          if (parsed && parsed.currentUserName) return parsed.currentUserName;
        } catch (e) {}
      }
    } catch (e) {}
    return "User";
  }

  // Enhanced reply display with proper names
  renderReplyTo(replyTo) {
    const displayName = this.getDisplayName(replyTo);
    const replyText =
      replyTo.message_text.length > 50
        ? replyTo.message_text.substring(0, 50) + "..."
        : replyTo.message_text;

    return `
      <div class="message-reply-to">
        <i class="fas fa-reply"></i>
        <div class="reply-info">
          <div class="reply-author">${this.escapeHtml(displayName)}</div>
          <div class="reply-text">${this.escapeHtml(replyText)}</div>
        </div>
      </div>
    `;
  }

  // Improved display name function
  getDisplayName(messageOrUser) {
    if (!messageOrUser) return "User";

    // Common alias fields used by different backends
    if (messageOrUser.sender_name) return messageOrUser.sender_name;
    if (messageOrUser.author_name) return messageOrUser.author_name;
    if (messageOrUser.created_by_name) return messageOrUser.created_by_name;
    if (messageOrUser.from_name) return messageOrUser.from_name;
    if (messageOrUser.senderDisplayName) return messageOrUser.senderDisplayName;

    // Direct fields on object
    if (messageOrUser.name) return messageOrUser.name;
    if (messageOrUser.display_name) return messageOrUser.display_name;
    if (messageOrUser.full_name) return messageOrUser.full_name;

    // message.user_profile (legacy)
    if (messageOrUser.user_profile) {
      return (
        messageOrUser.user_profile.preferred_display_name ||
        messageOrUser.user_profile.full_name ||
        messageOrUser.user_profile.name ||
        "User"
      );
    }

    // message.user_metadata on a user object
    if (messageOrUser.user_metadata) {
      return (
        messageOrUser.user_metadata.name ||
        messageOrUser.user_metadata.display_name ||
        messageOrUser.user_metadata.full_name ||
        "User"
      );
    }

    // nested user object
    if (messageOrUser.user && typeof messageOrUser.user === "object") {
      const u = messageOrUser.user;
      if (u.name) return u.name;
      if (u.display_name) return u.display_name;
      if (u.full_name) return u.full_name;
      if (u.user_metadata) {
        return (
          u.user_metadata.name ||
          u.user_metadata.display_name ||
          u.user_metadata.full_name ||
          "User"
        );
      }
    }

    return "User";
  }

  // Group messages by date for rendering (returns array of {date, messages})
  groupMessagesByDate(messages) {
    const groups = [];
    let currentDate = null;
    let currentGroup = null;
    (messages || []).forEach((message) => {
      const d = message.created_at ? new Date(message.created_at) : new Date();
      const messageDate = d.toDateString();
      if (messageDate !== currentDate) {
        currentDate = messageDate;
        currentGroup = {
          date: message.created_at || d.toISOString(),
          messages: [],
        };
        groups.push(currentGroup);
      }
      currentGroup.messages.push(message);
    });
    return groups;
  }

  // Format date group label (today / yesterday / full date)
  formatDateGroup(dateString) {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return "اليوم";
    if (date.toDateString() === yesterday.toDateString()) return "أمس";
    return date.toLocaleDateString("ar-EG", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  // استبدال الدالة الحالية بـ:
  attachMessageActions(messageEl, message) {
    // إضافة حدث النقر بزر الماوس الأيمن
    messageEl.addEventListener("contextmenu", (e) => {
      this.showMessageMenu(e, message);
    });

    // إضافة حدث النقر العادي للرسائل (اختياري)
    messageEl.addEventListener("click", (e) => {
      if (
        !e.target.closest(".message-actions") &&
        !e.target.closest(".message-reactions")
      ) {
        this.hideMessageMenu();
      }
    });
  }

  // Render reactions as HTML string for insertion into message element
  renderReactions(reactions, messageId, isOwn) {
    if (!reactions || reactions.length === 0) return "";
    const grouped = {};
    reactions.forEach((r) => {
      const em = r.emoji || r;
      const uid = r.user_id || r.userId || r.user?.id || null;
      if (!grouped[em]) grouped[em] = [];
      if (uid) grouped[em].push(uid);
    });
    const html = Object.keys(grouped)
      .map((em) => {
        const users = grouped[em];
        const count = users.length;
        const currentUserId = this.getCurrentUserId();
        const reactedByMe = currentUserId && users.includes(currentUserId);
        return `<button class="reaction-pill ${reactedByMe ? "reacted-by-me" : ""}" data-emoji="${em}" data-message-id="${messageId}">${em} <span class="cnt">${count}</span></button>`;
      })
      .join("");
    return `<div class="message-reactions">${html}</div>`;
  }

  // New method for toggling reactions
  async toggleReaction(messageId, emoji) {
    const message = this.messages.find((m) => m.message_id === messageId);
    if (!message) return;

    const reactions = message.reactions || [];
    const currentUserId = this.getCurrentUserId();
    const userReaction = reactions.find(
      (r) => r.user_id === currentUserId && r.emoji === emoji,
    );

    try {
      if (userReaction) {
        await this.removeReaction(messageId, emoji);
      } else {
        await this.addReaction(messageId, emoji);
      }
    } catch (error) {
      console.error("❌ Error toggling reaction:", error);
    }
  }

  showReactionPicker(button, messageId) {
    const emojis = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

    const picker = document.createElement("div");
    picker.className = "reaction-picker";
    picker.innerHTML = emojis
      .map(
        (emoji) =>
          `<button class="reaction-emoji" data-emoji="${emoji}">${emoji}</button>`,
      )
      .join("");

    button.parentElement.appendChild(picker);

    picker.querySelectorAll(".reaction-emoji").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.addReaction(messageId, btn.dataset.emoji);
        picker.remove();
      });
    });

    setTimeout(() => {
      document.addEventListener("click", function closeHandler(e) {
        if (!picker.contains(e.target) && e.target !== button) {
          picker.remove();
          document.removeEventListener("click", closeHandler);
        }
      });
    }, 100);
  }

  setReplyTo(message) {
    this.replyToMessage = message;
    this.renderReplyPreview();
    this.getChatInputElement()?.focus();
  }

  cancelReply() {
    this.replyToMessage = null;
    this.renderReplyPreview();
  }

  setEditMode(message) {
    this.editingMessage = message;
    const chatInput = this.getChatInputElement();
    if (chatInput) {
      if (typeof chatInput.selectionStart === "number")
        chatInput.value = message.message_text;
      else chatInput.textContent = message.message_text;
      chatInput.focus();
    }
    this.renderEditMode();
  }

  cancelEdit() {
    this.editingMessage = null;
    const chatInput = this.getChatInputElement();
    if (chatInput) {
      if (typeof chatInput.selectionStart === "number") chatInput.value = "";
      else chatInput.textContent = "";
    }
    this.renderEditMode();
  }

  renderMessages() {
    const messagesContainer = document.getElementById("chat-messages");
    if (!messagesContainer) return;

    // Clear container
    messagesContainer.innerHTML = "";

    // Group messages by date and append DOM nodes
    const groups = this.groupMessagesByDate(this.messages || []);
    groups.forEach((group) => {
      // date separator
      const sep = document.createElement("div");
      sep.className = "message-date-separator";
      sep.innerHTML = `<span>${this.formatDateGroup(group.date)}</span>`;
      messagesContainer.appendChild(sep);

      group.messages.forEach((msg) => {
        try {
          const el = this.createMessageElement(msg);
          if (el) messagesContainer.appendChild(el);
        } catch (e) {
          console.warn("renderMessages: failed to render message", e);
        }
      });
    });

    // Attach avatar fallback handlers
    this.applyAvatarFallbacks && this.applyAvatarFallbacks();
  }

  renderPinnedMessages() {
    const container =
      document.getElementById("pinned-messages-container") ||
      document.getElementById("pinned-messages");
    if (!container) return;

    if (!this.pinnedMessages || this.pinnedMessages.length === 0) {
      container.style.display = "none";
      return;
    }

    container.style.display = "flex";

    const indexHtml =
      this.pinnedMessages.length > 1
        ? `<span class="pinned-index">${this.currentPinnedIndex + 1} / ${
            this.pinnedMessages.length
          }</span>`
        : "";

    // Guard currentPinnedIndex and ensure we have a valid message
    const safeIndex = Math.max(
      0,
      Math.min(this.currentPinnedIndex || 0, this.pinnedMessages.length - 1),
    );
    const message = this.pinnedMessages[safeIndex];

    container.innerHTML = `
      <div class="pinned-header">
        <i class="fas fa-thumbtack"></i>
      </div>
      <div class="pinned-list">
        <div class="pinned-message" data-message-id="${message.message_id}">
          <div class="pinned-content">
            ${indexHtml}
            <span class="pinned-author">${this.getDisplayName(message)}</span>
            <span class="pinned-text">${this.escapeHtml(
              message.message_text.substring(0, 100),
            )}...</span>
          </div>
          <button class="pinned-cycle-btn" title="Previous pinned message" data-action="cycle-pinned">
            <i class="fas fa-chevron-up"></i>
          </button>
          <button class="pinned-close-btn" title="Close" data-action="unpin-message">
            <i class="fas fa-times"></i>
          </button>
        </div>
      </div>
    `;

    // Add event listeners for pinned message interactions
    container
      .querySelector(".pinned-cycle-btn")
      .addEventListener("click", () => {
        this.cyclePinnedMessage();
      });

    container
      .querySelector(".pinned-close-btn")
      .addEventListener("click", () => {
        this.unpinMessage(message.message_id);
      });

    container
      .querySelector(".pinned-content")
      .addEventListener("click", (e) => {
        const targetMessageId =
          e.currentTarget.closest(".pinned-message").dataset.messageId;
        this.scrollToMessage(targetMessageId);
      });
  }

  // Pinned message cycling function
  cyclePinnedMessage() {
    if (this.pinnedMessages.length === 0) return;

    // Move to the previous message (Telegram style: cycling backward)
    this.currentPinnedIndex--;
    if (this.currentPinnedIndex < 0) {
      // Wrap around to the last message
      this.currentPinnedIndex = this.pinnedMessages.length - 1;
    }

    this.renderPinnedMessages();

    // Optionally scroll to the new message here as well
    const currentMessage = this.pinnedMessages[this.currentPinnedIndex];
    this.scrollToMessage(currentMessage.message_id);
  }

  scrollToMessage(messageId) {
    const target = document.querySelector(`[data-message-id="${messageId}"]`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.add("highlight");
      setTimeout(() => target.classList.remove("highlight"), 2000);
    }
  }

  renderReplyPreview() {
    const container = document.getElementById("reply-preview");
    if (!container) return;

    if (!this.replyToMessage) {
      container.classList.add("hidden");
      return;
    }

    container.classList.remove("hidden");
    container.innerHTML = `
      <div class="reply-preview-content">
        <i class="fas fa-reply"></i>
        <div>
          <div class="reply-preview-author">${this.getDisplayName(
            this.replyToMessage,
          )}</div>
          <div class="reply-preview-text">${this.escapeHtml(
            this.replyToMessage.message_text.substring(0, 50),
          )}...</div>
        </div>
        <button id="cancel-reply-btn" class="cancel-btn">
          <i class="fas fa-times"></i>
        </button>
      </div>
    `;
  }

  renderEditMode() {
    const container = document.getElementById("edit-mode-indicator");
    if (!container) return;

    if (!this.editingMessage) {
      container.classList.add("hidden");
      return;
    }

    container.classList.remove("hidden");
    container.innerHTML = `
      <div class="edit-mode-content">
        <i class="fas fa-edit"></i>
        <span>Editing message</span>
        <button id="cancel-edit-btn" class="cancel-btn">
          <i class="fas fa-times"></i>
        </button>
      </div>
    `;
  }

  scrollToBottom() {
    const container = document.getElementById("chat-messages");
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }

  formatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // Create a simple initials avatar as a data URL (used as fallback)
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
    // background color based on initials hash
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

  // Attach onerror handlers to avatar images to use a initials fallback
  applyAvatarFallbacks() {
    try {
      const container = document.getElementById("chat-messages");
      if (!container) return;
      const imgs = container.querySelectorAll(".message-avatar img");
      imgs.forEach((img) => {
        if (img._fallbackAttached) return;
        img._fallbackAttached = true;
        img.addEventListener("error", () => {
          // Avoid infinite loop
          if (img.dataset._triedFallback) return;
          img.dataset._triedFallback = "1";
          // Generate initials avatar
          const name = img.dataset.name || "User";
          img.src = this.generateInitialsDataUrl(name);
        });
      });
    } catch (e) {
      console.warn("applyAvatarFallbacks error", e);
    }
  }

  async fetchLastReadMessageId() {
    try {
      const res = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/last_read`,
        { method: "GET" },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Invalid response");
      return data;
    } catch (e) {
      console.warn("fetchLastReadMessageId error:", e);
      return null;
    }
  }

  async markLastRead(messageId) {
    try {
      if (!messageId) return;
      const res = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/last_read`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message_id: messageId }),
        },
      );
      if (!res.ok) {
        console.warn("markLastRead failed HTTP", res.status);
        return false;
      }
      const data = await res.json();
      return data.success === true;
    } catch (e) {
      console.warn("markLastRead error:", e);
      return false;
    }
  }

  // Normalize incoming/outgoing message objects so the UI can rely on consistent fields
  normalizeMessage(message) {
    if (!message || typeof message !== "object") return message;

    // Ensure both sender_id and user_id exist
    if (!message.sender_id) {
      message.sender_id =
        message.user_id ||
        message.user?.id ||
        message.user?.user_id ||
        message.sender ||
        message.from;
    }
    if (!message.user_id) {
      message.user_id =
        message.sender_id ||
        message.user?.id ||
        message.user?.user_id ||
        message.sender ||
        message.from;
    }

    // Normalize user / user_profile shapes from different backends
    try {
      // If server provided a flat `user` object (e.g. user.name, user.avatar)
      if (message.user && typeof message.user === "object") {
        // ensure nested user_metadata exists for UI compatibility
        if (!message.user.user_metadata) {
          const um = {};
          if (message.user.name) um.name = message.user.name;
          if (message.user.full_name) um.full_name = message.user.full_name;
          if (message.user.display_name) um.name = message.user.display_name;
          if (message.user.avatar) um.avatar = message.user.avatar;
          if (message.user.avatar_url) um.avatar = message.user.avatar_url;
          // if any metadata found, attach it
          if (Object.keys(um).length > 0) message.user.user_metadata = um;
        }
        // if server included profile-like object
        if (!message.user_profile && message.user.user_metadata) {
          message.user_profile = message.user.user_metadata;
        }
      }

      // If server provided user_profile separately, ensure message.user.user_metadata mirrors it
      if (message.user_profile && typeof message.user_profile === "object") {
        if (!message.user)
          message.user = { user_metadata: message.user_profile };
        else if (!message.user.user_metadata)
          message.user.user_metadata = message.user_profile;
      }

      // Map extra common aliases into normalized user metadata so UI can show name/avatar
      const maybeName =
        message.sender_name ||
        message.author_name ||
        message.created_by_name ||
        message.from_name ||
        message.from ||
        message.senderDisplayName ||
        null;
      if (maybeName) {
        if (!message.user) message.user = { user_metadata: {} };
        message.user.user_metadata = message.user.user_metadata || {};
        if (!message.user.user_metadata.name)
          message.user.user_metadata.name = maybeName;
        if (!message.user_profile)
          message.user_profile = message.user.user_metadata;
      }

      const maybeAvatar =
        message.sender_avatar ||
        message.avatar_url ||
        message.profile_picture ||
        message.user_avatar ||
        (message.user && (message.user.avatar || message.user.avatar_url)) ||
        null;
      if (maybeAvatar) {
        if (!message.user) message.user = { user_metadata: {} };
        message.user.user_metadata = message.user.user_metadata || {};
        if (!message.user.user_metadata.avatar)
          message.user.user_metadata.avatar = maybeAvatar;
        if (!message.user_profile)
          message.user_profile = message.user.user_metadata;
      }

      // Some payloads might put display fields directly on root
      if (
        !message.user &&
        (message.name || message.full_name || message.avatar)
      ) {
        message.user = { user_metadata: {} };
        if (message.name) message.user.user_metadata.name = message.name;
        if (message.full_name)
          message.user.user_metadata.full_name = message.full_name;
        if (message.avatar) message.user.user_metadata.avatar = message.avatar;
      }
    } catch (e) {
      // ignore normalization errors
    }

    // Normalize attachments array
    if (!Array.isArray(message.attachments)) {
      message.attachments = message.attachments ? [message.attachments] : [];
    }

    return message;
  }

  async editMessage(messageId, newText) {
    try {
      const response = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/${messageId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message_text: newText }),
        },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        // Emit socket event and return updated message for local UI update
        this.socket &&
          this.socket.emit("workspace:chat:message_edited", {
            workspaceId: this.workspaceId,
            message: data.message,
          });
        return data.message;
      }
    } catch (error) {
      console.error("❌ Error editing message:", error);
      throw error;
    }
  }

  async deleteMessage(messageId) {
    if (!confirm("Are you sure you want to delete this message?")) return;

    try {
      const response = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/${messageId}`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        this.socket.emit("workspace:chat:message_deleted", {
          workspaceId: this.workspaceId,
          messageId,
        });
      }
    } catch (error) {
      console.error("❌ Error deleting message:", error);
      throw error;
    }
  }

  async pinMessage(messageId) {
    try {
      const response = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/${messageId}/pin`,
        { method: "POST" },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        this.socket.emit("workspace:chat:message_pinned", {
          workspaceId: this.workspaceId,
          message: data.message,
        });
      }
    } catch (error) {
      console.error("❌ Error pinning message:", error);
      throw error;
    }
  }

  async unpinMessage(messageId) {
    try {
      const response = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/${messageId}/pin`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        this.socket.emit("workspace:chat:message_unpinned", {
          workspaceId: this.workspaceId,
          messageId,
        });
      }
    } catch (error) {
      console.error("❌ Error unpinning message:", error);
      throw error;
    }
  }

  async addReaction(messageId, emoji) {
    try {
      const response = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/${messageId}/reaction`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ emoji }),
        },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        const reaction =
          data.message.reactions[data.message.reactions.length - 1];
        this.socket.emit("workspace:chat:reaction_added", {
          workspaceId: this.workspaceId,
          messageId,
          reaction,
        });
      }
    } catch (error) {
      console.error("❌ Error adding reaction:", error);
      throw error;
    }
  }

  async removeReaction(messageId, emoji) {
    try {
      const response = await this.authFetch(
        `/api/v1/workspaces/${this.workspaceId}/chat/${messageId}/reaction`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ emoji }),
        },
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        this.socket.emit("workspace:chat:reaction_removed", {
          workspaceId: this.workspaceId,
          messageId,
          reaction: { emoji, user_id: this.getCurrentUserId() },
        });
      }
    } catch (error) {
      console.error("❌ Error removing reaction:", error);
      throw error;
    }
  }

  canPin() {
    return true;
  }

  destroy() {
    try {
      if (this.socket) {
        this.socket.emit("workspace:leave", {
          workspaceId: this.workspaceId,
          userId: this.getCurrentUserId(),
        });

        if (Array.isArray(this._socketHandlers)) {
          this._socketHandlers.forEach(({ event, handler }) => {
            try {
              this.socket.off && this.socket.off(event, handler);
            } catch (e) {}
          });
        }
      }
    } catch (e) {
      console.warn("WorkspaceChat.destroy cleanup error", e);
    } finally {
      // Do not disconnect the global socket here
      this.socket = null;
    }
  }

  // Unified fetch wrapper that includes credentials and conditionally adds
  // an Authorization header when a token is available.
  async authFetch(url, options = {}) {
    const token = this.getAccessToken();
    const headers = Object.assign({}, options.headers || {});

    // default to JSON accept for XHR-style requests
    if (!headers.Accept && !headers.accept) headers.Accept = "application/json";

    // Only set Authorization header when token looks like a bearer/JWT token.
    // Session ids (connect.sid, sessionid, etc.) are better sent as cookies
    // via credentials: 'include' — sending them as Bearer can cause the
    // backend to prioritize the malformed header and reject the request.
    try {
      const looksLikeJwt =
        typeof token === "string" &&
        /^(?:[A-Za-z0-9-_]+)\.(?:[A-Za-z0-9-_]+)\.(?:[A-Za-z0-9-_]+)$/.test(
          token,
        );
      if (token && looksLikeJwt) {
        headers.Authorization = `Bearer ${token}`;
      } else if (token) {
        // token present but does not resemble a JWT — prefer cookie-based session
        console.debug(
          "authFetch: token present but not JWT-like; not adding Authorization header to avoid overriding session cookie",
          token
            ? token.length > 8
              ? token.slice(0, 8) + "..."
              : token
            : token,
        );
      }
    } catch (e) {
      // ignore and proceed without Authorization header
    }

    const opts = Object.assign({}, options, {
      // always include credentials so cookies (session) are sent to the server
      credentials: "include",
      headers,
    });

    return fetch(url, opts);
  }
}

export default WorkspaceChat;
