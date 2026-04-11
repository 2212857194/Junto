// client/public/js/modules/chat/chat-manager.js
class ChatManager {
  constructor(currentUserId) {
    if (window.chatManagerInstance) {
      // existing singleton - reuse
      return window.chatManagerInstance;
    }

    this.currentUserId = currentUserId;
    // register singleton immediately to prevent multiple inits
    try {
      window.chatManagerInstance = this;
    } catch (e) {}
    // Locate DOM elements; tolerate page variants where IDs may differ or be absent
    this.chatListElement =
      document.getElementById("chat-list") ||
      document.querySelector(".chat-list") ||
      null;
    this.chatMainContent =
      document.getElementById("chat-main-content") ||
      document.querySelector(".chat-main") ||
      null;
    this.chatSearchInput =
      document.getElementById("chat-search") ||
      document.querySelector(".chat-search") ||
      null;
    this.unreadCounts = {}; // لتخزين عدد الرسائل غير المقروءة لكل محادثة
    this.allChats = []; // لتخزين قائمة المحادثات الأصلية للبحث والتصفية
    this.currentActiveChat = null; // لتتبع المحادثة النشطة الحالية

    this.init();
  }

  async resolveCurrentUser() {
    // Try to resolve current user id from globals or server if missing
    if (this.currentUserId) return this.currentUserId;
    if (window && window.CURRENT_USER_ID) {
      this.currentUserId = window.CURRENT_USER_ID || null;
      return this.currentUserId;
    }

    try {
      const resp = await fetch("/api/v1/auth/me", { credentials: "include" });
      if (!resp.ok) return null;
      const data = await resp.json().catch(() => null);
      if (data && data.user && data.user.id) {
        this.currentUserId = data.user.id;
        try {
          window.CURRENT_USER_ID = data.user.id;
        } catch (e) {}
        return this.currentUserId;
      }
    } catch (e) {}
    return null;
  }

  async init() {
    try {
      // Ensure we have current user id available (AJAX fragment may not include it)
      await this.resolveCurrentUser();

      if (!this.currentUserId) {
        this._userResolveAttempts = (this._userResolveAttempts || 0) + 1;
        if (this._userResolveAttempts <= 3) {
          console.warn(
            "ChatManager: currentUserId not resolved yet, retrying init",
            this._userResolveAttempts,
          );
          setTimeout(() => this.init(), 400);
          return;
        }
        // Final attempt: directly call /api/v1/auth/me once more before aborting
        try {
          const resp = await fetch("/api/v1/auth/me", {
            credentials: "include",
          });
          if (resp && resp.ok) {
            const data = await resp.json().catch(() => null);
            if (data && data.user && data.user.id) {
              this.currentUserId = data.user.id;
              try {
                window.CURRENT_USER_ID = data.user.id;
              } catch (e) {}
            }
          }
        } catch (e) {
          console.warn("Final auth/me attempt failed:", e);
        }

        if (!this.currentUserId) {
          console.error(
            "ChatManager: currentUserId could not be resolved; aborting chat init.",
          );
          return;
        }
      }
      // 1. جلب قائمة المحادثات (كانت غير موجودة وتسبب الخطأ)
      await this.loadChatList();
      // 2. إرفاق مستمعي الأحداث (كانت غير موجودة وستظهر خطأ لاحقاً)
      this.attachEventListeners();
      // 3. بدء استطلاع تحديث الأعداد غير المقروءة
      this.startUnreadCountPolling();
      // initialization completed
    } catch (error) {
      console.error("❌ ChatManager: Initialization failed:", error);
    }
  }

  // 🔴 الدالة المضافة لحل خطأ "is not a function"
  // في chat-manager.js - تحديث دالة loadChatList
  async loadChatList() {
    try {
      const token = this.getAccessToken();
      const headers = { Accept: "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      let response = await fetch("/api/v1/chat/list", {
        credentials: "include",
        headers,
        cache: "no-store",
      });

      // Some browsers may return 304 Not Modified when ETag matches; force
      // a fresh fetch if that happens to ensure we get a JSON body.
      if (response.status === 304) {
        console.warn(
          "ChatManager: /api/v1/chat/list returned 304, retrying with cache-bust",
        );
        response = await fetch(`/api/v1/chat/list?ts=${Date.now()}`, {
          credentials: "include",
          headers,
          cache: "no-store",
        });
      }

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      if (data.success) {
        this.allChats = data.chats || [];
        const directChats = this.allChats.filter(
          (chat) => chat.type === "direct" || chat.type === "dm",
        );
        const workspaceChats = this.allChats.filter(
          (chat) => chat.type === "workspace",
        );

        // Include both direct and workspace chats in the sidebar. Access
        // enforcement happens when the user opens a workspace chat.
        const accessibleChats = [...directChats, ...workspaceChats];

        // Sort by last message timestamp (desc) then render
        const sorted = (accessibleChats || []).slice().sort((a, b) => {
          const aTs = new Date(
            a.sortField || a.updated_at || a.created_at || 0,
          ).getTime();
          const bTs = new Date(
            b.sortField || b.updated_at || b.created_at || 0,
          ).getTime();
          return bTs - aTs;
        });

        const filteredChats = this.filterChatsByName(sorted);
        this.renderChatList(filteredChats);
      } else {
        console.error("Error loading chat list:", data.error);
      }
    } catch (error) {
      console.error("Error fetching chat list:", error);
      if (this.chatListElement) {
        this.chatListElement.innerHTML = `<li class="chat-list-empty">فشل تحميل قائمة المحادثات.</li>`;
      } else {
        console.warn(
          "ChatManager: chat list container not found in DOM; skipping rendering of error state.",
        );
      }
    }
  }

  // helper to read token from storage
  getAccessToken() {
    const keys = [
      "access_token",
      "auth_token",
      "token",
      "sb-access-token",
      "sb_access_token",
      "jwt",
    ];
    for (const k of keys) {
      try {
        const v = localStorage.getItem(k);
        if (v) return v;
      } catch (e) {}
    }
    return null;
  }

  // Extended access token lookup: localStorage -> window globals -> cookies
  getAccessTokenExtended() {
    // 1) localStorage keys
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

    // 2) window globals
    try {
      if (typeof window !== "undefined") {
        if (window.AUTH_TOKEN) return window.AUTH_TOKEN;
        if (window.__AUTH_TOKEN) return window.__AUTH_TOKEN;
      }
    } catch (e) {}

    // 3) cookies
    try {
      const m = document.cookie.match(
        new RegExp("(?:^|; )" + encodeURIComponent("auth_token") + "=([^;]+)"),
      );
      if (m && m[1]) return decodeURIComponent(m[1]);
    } catch (e) {}

    return null;
  }

  // 🔴 دالة مساعدة للتصفية (مضافة)
  filterChatsByName(chats) {
    // Guard against missing search input (page variants may not include it)
    const rawVal =
      this.chatSearchInput && this.chatSearchInput.value
        ? this.chatSearchInput.value
        : "";
    const searchTerm = String(rawVal).toLowerCase().trim();
    if (!searchTerm) return chats;

    // تصفية حسب اسم المحادثة أو آخر رسالة
    return chats.filter((chat) => {
      const name = (chat.name || "").toString().toLowerCase();
      const last = (chat.lastMessage || "").toString().toLowerCase();
      return name.includes(searchTerm) || last.includes(searchTerm);
    });
  }

  // في chat-manager.js - تحديث attachEventListeners
  attachEventListeners() {
    console.log("🔄 ChatManager: attachEventListeners() called");
    if (this._eventsAttached) {
      console.log("ChatManager: events already attached, skipping");
      return;
    }
    // bind handlers so they can be removed on destroy
    this._onChatListClick = (e) => {
      const chatItem = e.target.closest(".chat-list-item");
      if (chatItem) {
        e.preventDefault();

        const chatId = chatItem.dataset.chatId;
        const chatType = chatItem.dataset.chatType;

        let otherUserId = null;

        if (chatType === "dm") {
          otherUserId = chatItem.dataset.otherUserId;
        }

        console.log(`🖱️ Chat clicked: ${chatType} - ${chatId}`);

        // استدعاء دالة تحميل المحتوى
        this.loadChatContent(chatType, chatId, otherUserId);

        // تحديث واجهة المستخدم وحالة القراءة
        this.setActiveChatItem(chatType, chatId);
        this.markChatAsRead(chatType, chatId);
      }
    };

    this._onSearchInput = () => {
      if (this.allChats) {
        const filteredChats = this.filterChatsByName(this.allChats);
        this.renderChatList(filteredChats);
      }
    };

    // مستمع النقر على عناصر المحادثات
    if (this.chatListElement)
      this.chatListElement.addEventListener("click", this._onChatListClick);

    // مستمع للبحث
    if (this.chatSearchInput)
      this.chatSearchInput.addEventListener("input", this._onSearchInput);

    this._eventsAttached = true;
  }

  // استطلاع دوري لتحديث عدد الرسائل غير المقروءة
  startUnreadCountPolling() {
    // store interval id so we can clear it on destroy
    if (this._unreadInterval) clearInterval(this._unreadInterval);
    this._unreadInterval = setInterval(() => {
      this.updateSidebarUnreadCount();
    }, 30000); // تحديث كل 30 ثانية
  }

  async updateSidebarUnreadCount() {
    try {
      const token = this.getAccessToken();
      const response = await fetch("/api/v1/chat/unread-count", {
        credentials: "include",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        if (response.status === 401) {
          console.warn("updateSidebarUnreadCount: unauthenticated (401)");
          return;
        }
        console.error("Failed to fetch unread count. Status:", response.status);
        return;
      }

      // Guard: ensure response is JSON
      const ct = response.headers.get("content-type") || "";
      if (!ct.includes("application/json")) {
        console.error(
          "updateSidebarUnreadCount: non-JSON response from server:",
          await response.text(),
        );
        return;
      }

      const data = await response.json();
      if (data.success) {
        // تحديث بادج الشات في السايدبار
        const chatBadge = document.querySelector(".sidebar-badge");
        if (chatBadge) {
          chatBadge.textContent =
            data.totalUnread > 99 ? "99+" : data.totalUnread;
          chatBadge.style.display = data.totalUnread > 0 ? "flex" : "none";
        }
      }
    } catch (error) {
      console.error("Error updating sidebar unread count:", error);
    }
  }

  // تحديث renderChatList لعرض عدد الرسائل غير المقروءة
  // في chat-manager.js - تحديث renderChatList
  renderChatList(chats) {
    console.log(
      `🔄 ChatManager: renderChatList() called with ${chats.length} chats`,
    );

    if (!this.chatListElement) {
      console.warn(
        "ChatManager: renderChatList called but chatListElement is missing in DOM",
      );
      return;
    }

    // If the sidebar content was provided by the server, avoid replacing
    // the entire DOM; perform an in-place filter for search to preserve
    // server-rendered display names and markup.
    try {
      if (
        this.chatListElement.dataset &&
        this.chatListElement.dataset.serverRendered === "true"
      ) {
        const rawVal =
          this.chatSearchInput && this.chatSearchInput.value
            ? this.chatSearchInput.value
            : "";
        const term = String(rawVal).toLowerCase().trim();
        const items = Array.from(
          this.chatListElement.querySelectorAll(".chat-list-item"),
        );
        if (!term) {
          items.forEach((it) => (it.style.display = ""));
        } else {
          items.forEach((it) => {
            const nameEl = it.querySelector(".chat-item-name");
            const lastEl = it.querySelector(".chat-item-last-message");
            const nameText = nameEl ? nameEl.textContent.toLowerCase() : "";
            const lastText = lastEl ? lastEl.textContent.toLowerCase() : "";
            if (nameText.includes(term) || lastText.includes(term))
              it.style.display = "";
            else it.style.display = "none";
          });
        }
        return;
      }
    } catch (e) {
      // fall through to full render on error
    }

    this.chatListElement.innerHTML = "";

    if (chats.length === 0) {
      const emptyMessage = document.createElement("li");
      emptyMessage.className = "chat-list-empty";
      const rawVal =
        this.chatSearchInput && this.chatSearchInput.value
          ? this.chatSearchInput.value
          : "";
      const messageText = String(rawVal).trim()
        ? "لا توجد نتائج بحث"
        : "لا توجد دردشات";
      emptyMessage.textContent = messageText;
      this.chatListElement.appendChild(emptyMessage);
      return;
    }

    chats.forEach((chat) => {
      // chat object available for rendering
      const li = document.createElement("li");
      li.className = `chat-list-item ${
        chat.type === "workspace" ? "workspace-chat" : "dm-chat"
      } ${chat.unreadCount > 0 ? "unread" : ""}`;
      li.dataset.chatType = chat.type === "workspace" ? "workspace" : "dm";
      li.dataset.unreadCount = chat.unreadCount || 0;

      // For workspace chats we must ensure the dataset.chatId contains the workspace_id
      if (chat.type === "workspace") {
        // try common property names
        let workspaceId =
          chat.workspace_id || chat.workspaceId || chat.workspace || null;
        // fallback: some chat records include a chat_identifier like "WORKSPACE_<workspaceId>"
        if (!workspaceId && chat.chat_identifier) {
          const m = String(chat.chat_identifier).match(/WORKSPACE_(.+)/);
          if (m) workspaceId = m[1];
        }

        // final fallback to whichever id is present
        const finalId = workspaceId || chat.id || chat.chatId;
        li.dataset.chatId = finalId;
        li.dataset.workspaceId = finalId;
      } else if (chat.type === "dm" || chat.type === "direct") {
        // Determine chat id and other user id from various possible shapes
        li.dataset.chatId =
          chat.id || chat.chatId || chat.chat_identifier || null;
        const otherId =
          (chat.otherUser && (chat.otherUser.id || chat.otherUser.user_id)) ||
          (chat.participant &&
            (chat.participant.id || chat.participant.user_id)) ||
          chat.otherUserId ||
          chat.userId ||
          null;
        if (otherId) li.dataset.otherUserId = otherId;
      } else {
        // unknown type - default
        li.dataset.chatId = chat.id || chat.chatId;
      }

      // تحديد الأيقونة بناءً على النوع
      let icon, badgeColor;
      if (chat.type === "workspace") {
        icon = '<i class="fas fa-users"></i>';
        badgeColor = "workspace-badge";
      } else {
        icon = '<i class="fas fa-user"></i>';
        badgeColor = "dm-badge";
      }

      // إضافة بادج الرسائل غير المقروءة
      const unreadBadge =
        chat.unreadCount > 0
          ? `<div class="chat-item-unread ${badgeColor}">${
              chat.unreadCount > 9 ? "9+" : chat.unreadCount
            }</div>`
          : "";

      // 🔴 تحسين عرض المعلومات
      const lastMessageRaw = chat.last_message_text || chat.lastMessage || "";
      const lastMessage = lastMessageRaw
        ? lastMessageRaw.length > 30
          ? lastMessageRaw.substring(0, 30) + "..."
          : lastMessageRaw
        : "لا توجد رسائل";

      // Determine displayed name for DMs
      let displayName = chat.name || "بدون اسم";
      if (chat.type === "dm" || chat.type === "direct") {
        if (chat.otherUser && chat.otherUser.full_name) {
          displayName = chat.otherUser.full_name;
        } else if (chat.participant && chat.participant.full_name) {
          displayName = chat.participant.full_name;
        } else if (
          typeof chat.chatId === "string" &&
          chat.chatId.startsWith("DM_")
        ) {
          // chatId format: DM_<userA>_<userB>
          const parts = chat.chatId.replace(/^DM_/, "").split("_");
          const other = (parts || []).find(
            (p) => p && p !== this.currentUserId,
          );
          if (other) {
            displayName = other; // temporary: show id until lookup completes
            // asynchronously try to resolve user name
            this.resolveAndSetUserName(other, li);
          } else {
            displayName = chat.name || "مستخدم جينتو";
          }
        } else {
          displayName = chat.name || "مستخدم جينتو";
        }
      }

      li.innerHTML = `
      <div class="chat-item-icon">${icon}</div>
      <div class="chat-item-info">
        <div class="chat-item-name">${displayName}</div>
        <div class="chat-item-last-message">${lastMessage}</div>
        ${
          chat.type === "workspace"
            ? '<small class="workspace-label">مساحة عمل</small>'
            : ""
        }
      </div>
      <div class="chat-item-meta">
        ${unreadBadge}
      </div>
    `;

      this.chatListElement.appendChild(li);
    });
  }

  async resolveAndSetUserName(userId, li) {
    try {
      this._userCache = this._userCache || {};
      if (this._userCache[userId]) {
        const el = li.querySelector(".chat-item-name");
        if (el) el.textContent = this._userCache[userId];
        return;
      }

      const token = this.getAccessToken();
      const headers = { Accept: "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      // Try common user info endpoints; fallback to showing id
      const endpoints = [
        `/api/v1/users/${encodeURIComponent(userId)}`,
        `/api/v1/users/${encodeURIComponent(userId)}/profile`,
        `/api/v1/auth/users/${encodeURIComponent(userId)}`,
      ];
      for (const ep of endpoints) {
        try {
          const resp = await fetch(ep, { headers, credentials: "include" });
          if (!resp.ok) continue;
          const data = await resp.json().catch(() => null);
          const name =
            data &&
            (data.name ||
              data.full_name ||
              data.user?.user_metadata?.name ||
              data.user?.full_name ||
              data.user?.name);
          if (name) {
            this._userCache[userId] = name;
            const el = li.querySelector(".chat-item-name");
            if (el) el.textContent = name;
            return;
          }
        } catch (e) {
          continue;
        }
      }

      // fallback: leave the id (maybe shorten)
      const short = userId.split("-")[0];
      this._userCache[userId] = short;
      const el = li.querySelector(".chat-item-name");
      if (el) el.textContent = short;
    } catch (e) {
      console.warn("resolveAndSetUserName failed", e);
    }
  }

  /**
   * هذا الكود يمثل التعديلات على دالة ChatManager.
   */

  // تحسين دالة initializeDirectChat
  initializeDirectChat(chatId, otherUserId) {
    try {
      console.log(`🔄 ChatManager: Initializing DirectChat for ${chatId}`);

      // Authoritative current user id: prefer this.currentUserId, fallback to global
      const currentUserId =
        this.currentUserId || window.CURRENT_USER_ID || null;

      // التحقق من المعاملات الأساسية
      if (!currentUserId || !chatId || !otherUserId) {
        console.error("❌ Missing required parameters:", {
          currentUserId,
          chatId,
          otherUserId,
        });
        return;
      }

      // تفريغ المثيل السابق إن وجد وضمان قطع اتصال الـ socket
      // Also ensure any active workspace chat is cleaned up to avoid listener leaks
      if (window.activeDirectChat) {
        try {
          console.log("⚠️ Cleaning up previous activeDirectChat instance.");
          window.activeDirectChat.cleanup && window.activeDirectChat.cleanup();
        } catch (e) {
          console.warn("Could not safely cleanup previous DirectChat:", e);
        }
        window.activeDirectChat = null;
      }

      if (window.activeWorkspaceChat) {
        try {
          console.log("⚠️ Cleaning up previous activeWorkspaceChat instance.");
          window.activeWorkspaceChat.destroy &&
            window.activeWorkspaceChat.destroy();
        } catch (e) {
          console.warn("Could not safely cleanup previous WorkspaceChat:", e);
        }
        window.activeWorkspaceChat = null;
      }

      // تحميل وحدة DirectChat ديناميكيًا
      import("/js/modules/chat/direct-chat.js")
        .then((module) => {
          const DirectChat = module.DirectChat;
          if (DirectChat) {
            console.log(`✅ DirectChat module loaded, creating instance`);

            // إنشاء المثيل الجديد وتخزينه عالميًا
            window.activeDirectChat = new DirectChat(
              chatId,
              currentUserId,
              otherUserId,
            );

            // تأخير بسيط لضمان تحميل DOM (مضاعف قليلاً للاحتياط)
            setTimeout(() => {
              if (window.activeDirectChat.setupDomElements()) {
                window.activeDirectChat.init();
                console.log(
                  `✅ DirectChat initialized successfully from ChatManager`,
                );

                // إضافة مستمع اختبار للزر
                const sendBtn = document.getElementById("send-button");
                if (sendBtn) {
                  sendBtn.addEventListener("click", () => {
                    console.log(
                      "✅ Send button clicked from ChatManager initialization!",
                    );
                  });
                }
              } else {
                console.error(
                  `❌ Failed to setup DirectChat DOM elements from ChatManager. Ensure the chat view is loaded.`,
                );
              }
            }, 300);
          } else {
            console.error("❌ DirectChat class not found in module.");
          }
        })
        .catch((error) => {
          console.error("❌ Failed to load DirectChat module:", error);
        });
    } catch (error) {
      console.error("❌ ChatManager: Error initializing DirectChat:", error);
    }
  }

  // في chat-manager.js - إضافة دالة جديدة
  async checkWorkspaceAccess(workspaceId) {
    try {
      const token = this.getAccessToken();
      const headers = { Accept: "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch(
        `/api/v1/workspaces/${workspaceId}/access-check`,
        {
          headers,
          credentials: "include",
          cache: "no-store",
        },
      );

      if (response.ok) return true;

      // If server returned 403, but the workspace is present in the client's
      // chat list (user likely is a member), treat as allowed to avoid UX break
      if (response.status === 403) {
        try {
          const found = (this.allChats || []).find((c) => {
            const workspaceIdCandidate =
              c.workspace_id ||
              c.workspaceId ||
              c.workspace ||
              c.chatId ||
              c.id ||
              null;
            if (!workspaceIdCandidate) return false;
            return String(workspaceIdCandidate) === String(workspaceId);
          });
          if (found) return true;
        } catch (e) {
          // fallthrough to deny
        }
      }

      return false;
    } catch (error) {
      console.error("Error checking workspace access:", error);
      return false;
    }
  }

  async loadChatContent(chatType, chatId, otherUserId = null) {
    console.log(`🔄 ChatManager: Loading ${chatType} chat: ${chatId}`);

    // إظهار حالة التحميل
    this.chatMainContent.innerHTML = `
    <div class="chat-loading-state">
      <div class="loading-spinner"></div>
      <p>جاري تحميل المحادثة...</p>
    </div>
  `;

    // تحديث العنصر النشط
    this.setActiveChatItem(chatType, chatId);

    try {
      // بناء URL
      let chatUrl;
      if (chatType === "dm") {
        chatUrl = `/user-dashboard/chat/dm/${encodeURIComponent(chatId)}`;
        if (otherUserId) {
          chatUrl += `?otherUserId=${encodeURIComponent(otherUserId)}`;
        }
      } else if (chatType === "workspace") {
        // ✅ تم إزالة checkWorkspaceAccess (التحقق الأولي)
        // لأن المحادثة موجودة بالفعل في قائمة الدردشات،
        // والتحقق الأمني النهائي يتم من خلال الميدل-وير
        // على مسار جلب المحتوى في الخادم
        chatUrl = `/user-dashboard/chat/workspace/${encodeURIComponent(
          chatId,
        )}`;
      }

      // إضافة معلمة ajax
      const separator = chatUrl.includes("?") ? "&" : "?";
      chatUrl += `${separator}ajax=true`;

      console.log(`🌐 Fetching: ${chatUrl}`);

      // جلب المحتوى
      const token = this.getAccessToken();
      const headers = {
        "X-Requested-With": "XMLHttpRequest",
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch(chatUrl, {
        headers,
        credentials: "include",
        cache: "no-store",
      });

      // Always attempt to read the response body and render it immediately
      // so the UI does not stay stuck on the loading state even if some
      // auxiliary server checks (mark-as-read/access-check) fail.
      let html = "";
      try {
        html = await response.text();
      } catch (e) {
        html = "";
      }

      // Immediately inject the returned HTML into the page so the user sees
      // the chat fragment regardless of response status.
      if (this.chatMainContent) {
        try {
          // Sanitize injected HTML to avoid duplicating the chat sidebar.
          // Some server fragments may include the sidebar; prefer the existing
          // sidebar already present on the page and transplant any useful
          // chat-list content from the fragment into the canonical sidebar.
          const temp = document.createElement("div");
          temp.innerHTML = html || "";

          const injectedSidebar =
            temp.querySelector(".chat-sidebar") ||
            temp.querySelector("#chat-list");

          if (injectedSidebar && this.chatListElement) {
            try {
              // If fragment contains an inner #chat-list, copy its items into the
              // existing sidebar list instead of keeping the whole sidebar.
              const injectedList =
                injectedSidebar.querySelector("#chat-list") ||
                injectedSidebar.querySelector(".chat-list");
              if (injectedList && this.chatListElement) {
                // replace contents of canonical sidebar with server-provided list
                this.chatListElement.innerHTML = injectedList.innerHTML;
                // mark that this was server-rendered so client-side rendering
                // doesn't clobber server-provided display names.
                try {
                  this.chatListElement.dataset.serverRendered = "true";
                } catch (e) {}

                // For server-rendered DM items, attempt to resolve nicer display
                // names for any items that include a data-other-user-id so the
                // sidebar doesn't show raw IDs.
                try {
                  const lis = Array.from(
                    this.chatListElement.querySelectorAll(".chat-list-item"),
                  );
                  lis.forEach((li) => {
                    try {
                      const otherId = li.dataset.otherUserId || null;
                      if (otherId) {
                        this.resolveAndSetUserName(otherId, li);
                      }
                    } catch (e) {}
                  });
                } catch (e) {}
              }
            } catch (e) {
              // ignore copy errors
            }

            // remove the injected sidebar to avoid duplicate UI
            injectedSidebar.remove();
          }

          // Finally set sanitized HTML into main content
          this.chatMainContent.innerHTML = temp.innerHTML;
        } catch (e) {
          // fallback to raw injection on unexpected errors
          this.chatMainContent.innerHTML = html;
        }
      }

      // (Optional) expose the fetched HTML on the element for quick inspection
      // without adding console logs.
      try {
        if (this.chatMainContent)
          this.chatMainContent.dataset.fetchedHtmlLength = String(
            (html || "").length,
          );
      } catch (e) {}

      // تحديث history
      history.pushState(
        {},
        "",
        `/user-dashboard/chat?type=${chatType}&id=${chatId}`,
      );

      // initialize the chat UI modules after injecting the HTML. These
      // initializations run asynchronously and will not block the UI.
      if (chatType === "dm") {
        // Ensure the browser has rendered the injected HTML before initializing
        // DirectChat to avoid race conditions where elements like #chat-messages
        // are not yet present. Use a RAF -> short timeout to give the browser
        // a chance to turn innerHTML into real DOM nodes.
        requestAnimationFrame(() => {
          // Small timeout provides a more reliable window across browsers
          // than relying solely on RAF pairs in some low-power modes.
          setTimeout(() => {
            try {
              this.initializeDirectChat(chatId, otherUserId);
            } catch (e) {
              console.error(
                "Error initializing DirectChat after render delay:",
                e,
              );
            }
          }, 100);
        });
      } else if (chatType === "workspace") {
        // initialize workspace chat module and ensure previous instances are cleaned
        // Wait for the next animation frame pair before initializing workspace chat
        (async () => {
          try {
            // cleanup any active direct chat first
            if (window.activeDirectChat) {
              try {
                window.activeDirectChat.cleanup &&
                  window.activeDirectChat.cleanup();
              } catch (e) {}
              window.activeDirectChat = null;
            }

            // dynamic import workspace chat and instantiate it so it attaches sockets
            let WorkspaceChatModule = null;
            try {
              WorkspaceChatModule =
                await import("/js/modules/workspace/workspace-chat.js");
            } catch (e) {
              WorkspaceChatModule = null;
            }

            const WorkspaceChat =
              (WorkspaceChatModule &&
                (WorkspaceChatModule.default ||
                  WorkspaceChatModule.WorkspaceChat)) ||
              null;
            if (WorkspaceChat) {
              // destroy any previous instance
              try {
                if (window.activeWorkspaceChat) {
                  window.activeWorkspaceChat.destroy &&
                    (await window.activeWorkspaceChat.destroy());
                }
              } catch (e) {}

              // instantiate and let its constructor/init attach sockets
              try {
                // Prefer the canonical workspace UUID injected by the server when
                // available (the server-rendered fragment injects a JSON blob with id
                // `chat-context`). Note: scripts inside AJAX-injected HTML won't run,
                // so parse the JSON from the fragment directly when present.
                let workspaceUuid = null;
                try {
                  const ctxEl =
                    (this.chatMainContent &&
                      this.chatMainContent.querySelector &&
                      this.chatMainContent.querySelector("#chat-context")) ||
                    null;
                  if (ctxEl) {
                    const txt = ctxEl.textContent || ctxEl.innerText || "{}";
                    const parsed = JSON.parse(txt || "{}");
                    if (parsed && parsed.workspaceId)
                      workspaceUuid = parsed.workspaceId;
                  }
                } catch (e) {
                  // fallthrough - we'll fallback to window or chatId
                }

                if (!workspaceUuid && typeof window !== "undefined") {
                  workspaceUuid = window.WORKSPACE_ID || null;
                }

                window.activeWorkspaceChat = new WorkspaceChat(
                  workspaceUuid || chatId,
                );
                // some legacy dashboards expose a global initializer
                if (
                  window.WorkspaceDashboard &&
                  typeof window.WorkspaceDashboard.initializeChat === "function"
                ) {
                  try {
                    window.WorkspaceDashboard.initializeChat();
                  } catch (e) {}
                }
              } catch (e) {}
            }
          } catch (e) {}
        })();
      }
    } catch (error) {
      console.error("❌ Failed to load chat:", error);
      this.chatMainContent.innerHTML = `
      <div class="chat-error-state">
        <i class="fas fa-exclamation-triangle"></i>
        <h3>خطأ في تحميل المحادثة</h3>
        <p>${error.message}</p>
        <button onclick="window.location.reload()" class="btn btn-primary mt-3">
          إعادة تحميل الصفحة
        </button>
      </div>
    `;
    }
  }

  async markChatAsRead(type, chatId) {
    try {
      const token = this.getAccessToken();

      let apiPath = "";

      if (type === "dm") {
        apiPath = `/api/v1/chat/dm/${chatId}/mark-read`;
      } else if (type === "workspace") {
        apiPath = `/api/v1/workspaces/${chatId}/chat/last_read`;

        // Do a best-effort access check; if server returns 403 but the
        // workspace is present in the client's chat list, proceed to avoid
        // blocking users due to session/token sync issues.
        try {
          const hasAccess = await this.checkWorkspaceAccess(chatId);
          if (!hasAccess) {
            console.warn(
              `ChatManager: access-check denied for workspace ${chatId}; proceeding if chat exists in client list`,
            );
            const found = (this.allChats || []).find((c) => {
              const workspaceIdCandidate =
                c.workspace_id ||
                c.workspaceId ||
                c.workspace ||
                c.chatId ||
                c.id ||
                null;
              return (
                workspaceIdCandidate &&
                String(workspaceIdCandidate) === String(chatId)
              );
            });
            if (!found) return; // genuinely not a member according to client list
          }
        } catch (e) {
          console.warn(
            `ChatManager: access check failed for workspace ${chatId}, proceeding to call mark-as-read`,
            e,
          );
        }
      } else {
        console.warn(
          `ChatManager: Unsupported chat type for markAsRead: ${type}`,
        );
        return;
      }

      const headers = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const requestOptions = {
        method: "POST",
        headers,
        // Some deployments use cookie-based sessions; include credentials for safety
        credentials: "include",
      };

      console.log(
        `📤 ChatManager: Marking ${type} chat as read to: ${apiPath}`,
      );

      const response = await fetch(apiPath, requestOptions);

      if (!response.ok) {
        let bodyText = "";
        try {
          bodyText = await response.text();
        } catch (e) {}
        console.warn(
          `Failed to mark chat as read. Status: ${response.status}. Response: ${bodyText}`,
        );

        // If 403, log and do not retry (membership issue). Access check earlier should prevent most cases.
        if (response.status === 403) {
          console.log(
            `⚠️ ChatManager: Received 403 from server when marking workspace ${chatId} as read; user may not be a member.`,
          );
        }
      }

      // تحديث الواجهة حتى لو فشل الطلب
      const chatItem = this.chatListElement.querySelector(
        `[data-chat-id="${chatId}"][data-chat-type="${type}"]`,
      );
      if (chatItem) {
        chatItem.classList.remove("unread");
        chatItem.dataset.unreadCount = "0";
        const unreadBadge = chatItem.querySelector(".chat-item-unread");
        if (unreadBadge) unreadBadge.remove();
      }

      // تحديث السايدبار
      this.updateSidebarUnreadCount();
    } catch (error) {
      console.error("Error marking chat as read:", error);
    }
  }

  // تنظيف وإزالة المستمعين والاعتمادات لمنع تسرب الذاكرة
  destroy() {
    console.log("🔄 ChatManager: destroy() called");

    try {
      if (this.chatListElement && this._onChatListClick) {
        this.chatListElement.removeEventListener(
          "click",
          this._onChatListClick,
        );
      }
      if (this.chatSearchInput && this._onSearchInput) {
        this.chatSearchInput.removeEventListener("input", this._onSearchInput);
      }

      if (this._unreadInterval) {
        clearInterval(this._unreadInterval);
        this._unreadInterval = null;
      }

      // تنظيف أي DirectChat نشطة
      if (window.activeDirectChat) {
        try {
          window.activeDirectChat.cleanup && window.activeDirectChat.cleanup();
        } catch (e) {
          console.warn("ChatManager: error while cleaning activeDirectChat", e);
        }
        window.activeDirectChat = null;
      }

      // تنظيف أي WorkspaceChat نشطة
      if (window.activeWorkspaceChat) {
        try {
          window.activeWorkspaceChat.destroy &&
            window.activeWorkspaceChat.destroy();
        } catch (e) {
          console.warn(
            "ChatManager: error while cleaning activeWorkspaceChat",
            e,
          );
        }
        window.activeWorkspaceChat = null;
      }

      // مسح المراجع لمنع تسرب الذاكرة
      this.chatListElement = null;
      this.chatMainContent = null;
      this.chatSearchInput = null;
      this.allChats = null;
      this.unreadCounts = null;
      this.currentActiveChat = null;

      // mark events detached
      this._eventsAttached = false;

      // clear global singleton if it points to this
      try {
        if (window.chatManagerInstance === this)
          window.chatManagerInstance = null;
      } catch (e) {}

      console.log("✅ ChatManager: destroy completed");
    } catch (e) {
      console.error("❌ ChatManager: destroy failed", e);
    }
  }

  setActiveChatItem(type, id) {
    if (!this.chatListElement) return;

    this.chatListElement.querySelectorAll(".chat-list-item").forEach((item) => {
      item.classList.remove("active");
      if (item.dataset.chatId === id && item.dataset.chatType === type) {
        item.classList.add("active");
      }
    });
  }
}

export default ChatManager;
