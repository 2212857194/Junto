import { PageManager } from "../router/page-manager.js";
// import IndexPage from "../../pages/index-page.js";
import ChatPage from "../../pages/chat-page.js";
import { t } from "../helpers.js";

const sidebar = document.getElementById("sidebar");
const pinToggle = document.getElementById("pin-toggle");
const pinIcon = document.getElementById("pin-icon");
const dashboardContainer = document.querySelector(".dashboard-container");
const settingsToggle = document.getElementById("settings-toggle");
const settingsArrow = document.getElementById("settings-arrow");
const settingsSubmenu = document.getElementById("settings-submenu");
const newMeetingBtn = document.getElementById("new-meeting-btn");
const newMeetingDropdown = document.getElementById("new-meeting-dropdown");
const notificationsBtn = document.getElementById("notifications-btn");
const notificationsDropdown = document.getElementById("notifications-dropdown");
const profileBtn = document.getElementById("profile-btn");
const profileDropdown = document.getElementById("profile-dropdown");
const fabButton = document.getElementById("chatbot-fab-button");
const chatWindow = document.getElementById("chatbot-window");
const closeChat = document.getElementById("chatbot-close");
const chatBackdrop = document.getElementById("chatbot-backdrop");
const chatInput = document.getElementById("chatbot-input");
const sendMessage = document.getElementById("chatbot-send");
const chatMessages = document.getElementById("chatbot-messages");
const greeting = document.getElementById("greeting");
const currentDate = document.getElementById("current-date");
const mobileToggle = document.getElementById("mobile-sidebar-toggle");
const sidebarBackdrop = document.getElementById("sidebar-backdrop");

// State variables
let sidebarOpen = true;
let settingsExpanded = false;
let chatOpen = false;
let messageId = 1;

/**
 * 🧹 تنظيف المكونات القديمة لمنع تضارب الأكواد وتسرب الذاكرة
 */
function cleanupCurrentComponent() {
  // 1. تنظيف PersonalRoomManager (من ملف personal-room.js)
  if (
    window.personalRoomManager &&
    typeof window.personalRoomManager.destroy === "function"
  ) {
    console.log("🧹 Cleaning up PersonalRoomManager...");
    window.personalRoomManager.destroy();
    window.personalRoomManager = null;
  }

  // 2. تنظيف WorkspaceManager (من ملف workspace-manager.js)
  if (
    window.workspaceManager &&
    typeof window.workspaceManager.destroy === "function"
  ) {
    console.log("🧹 Cleaning up WorkspaceManager...");
    window.workspaceManager.destroy();
    window.workspaceManager = null;
  }

  // 3. تنظيف ChatManager (من ملف chat-manager.js)
  if (
    window.chatManagerInstance &&
    typeof window.chatManagerInstance.destroy === "function"
  ) {
    console.log("🧹 Cleaning up ChatManager...");
    window.chatManagerInstance.destroy();
    window.chatManagerInstance = null;
  }

  // 3. (مهم جداً) إزالة أي سكربتات تم تحميلها ديناميكياً في المرة السابقة
  document.querySelectorAll("[data-loaded-script]").forEach((script) => {
    script.remove();
  });

  // 3b. Remove event listeners by replacing interactive elements with clones (cheap way to drop listeners)
  const interactiveSelectors = [
    "#pin-toggle",
    "#new-meeting-btn",
    "#notifications-btn",
    "#profile-btn",
    ".header-join-meeting-btn",
    "#chatbot-fab-button",
    "#chatbot-close",
    "#chatbot-backdrop",
    "#mobile-sidebar-toggle",
    "#sidebar-backdrop",
    "#chatbot-send",
    "#chatbot-input",
  ];

  interactiveSelectors.forEach((sel) => {
    const el = document.querySelector(sel);
    if (el && el.parentNode) {
      const clone = el.cloneNode(true);
      el.parentNode.replaceChild(clone, el);
    }
  });

  // Remove document-level handlers we installed
  try {
    document.removeEventListener("click", closeAllDropdowns);
  } catch (e) {}

  // 4. If PageManager is active, ask it to destroy the current page (if any)
  if (window.pageManager && window.pageManager.current) {
    try {
      if (typeof window.pageManager.current.destroy === "function") {
        window.pageManager.current.destroy();
      }
      window.pageManager.current = null;
    } catch (e) {
      console.warn("Error while destroying pageManager.current", e);
    }
  }
}

// Make cleanup available globally for PageManager to call
window.cleanupCurrentComponent = cleanupCurrentComponent;

// تحديث دالة initApp لإضافة تحميل مساحات العمل
function initApp() {
  // قراءة حالة الشريط الجانبي من localStorage
  const savedSidebarState = localStorage.getItem("sidebarOpen");
  if (savedSidebarState !== null) {
    sidebarOpen = savedSidebarState === "true";
  }

  if (greeting) updateGreeting();
  if (currentDate) updateDate();

  // تطبيق حالة الشريط الجانبي المخزنة
  applySidebarState();

  setupEventListeners();

  // تحميل مساحات العمل الأكثر استخداماً
  loadMostUsedWorkspaces();
}

// تطبيق حالة الشريط الجانبي
function applySidebarState() {
  const sidebarEl = document.getElementById("sidebar");
  const dashboardEl = document.querySelector(".dashboard-container");
  const pinIconEl = document.getElementById("pin-icon");
  if (!sidebarEl) return;

  if (sidebarOpen) {
    sidebarEl.classList.remove("sidebar-collapsed");
    sidebarEl.classList.add("sidebar-expanded");
    if (dashboardEl) dashboardEl.classList.add("sidebar-is-open");
    if (pinIconEl)
      pinIconEl.className = "sidebar-pin-icon fa-solid fa-chevron-left";
  } else {
    sidebarEl.classList.remove("sidebar-expanded");
    sidebarEl.classList.add("sidebar-collapsed");
    if (dashboardEl) dashboardEl.classList.remove("sidebar-is-open");
    if (pinIconEl)
      pinIconEl.className = "sidebar-pin-icon fa-solid fa-chevron-right";
  }
}

// Update greeting based on time of day
function updateGreeting() {
  const hour = new Date().getHours();
  let timeGreeting = t(
    "user_dashboard.user_dashboard.greeting.morning",
    "Good morning",
  );

  if (hour >= 12 && hour < 18) {
    timeGreeting = t(
      "user_dashboard.user_dashboard.greeting.afternoon",
      "Good afternoon",
    );
  } else if (hour >= 18) {
    timeGreeting = t(
      "user_dashboard.user_dashboard.greeting.evening",
      "Good evening",
    );
  }

  // keep username dynamic
  const username = window?.user?.name || "";
  const greetingEl = document.getElementById("greeting");
  if (greetingEl)
    greetingEl.textContent = `${timeGreeting}${username ? `, ${username}` : ""}`;
}

// Update current date
function updateDate() {
  const options = {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  };
  const today = new Date().toLocaleDateString("en-US", options);
  const currentDateEl = document.getElementById("current-date");
  if (currentDateEl)
    currentDateEl.textContent = `${t("user_dashboard.user_dashboard.today_is", "Today is")} ${today}`;
}

// Setup event listeners
function setupEventListeners() {
  // Pin toggle (query at runtime to attach to current DOM element)
  const pinToggleEl = document.getElementById("pin-toggle");
  if (pinToggleEl) pinToggleEl.addEventListener("click", toggleSidebar);

  // Settings toggle
  if (settingsToggle) {
    settingsToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      // Only toggle the submenu if it exists in the current DOM
      if (settingsSubmenu) {
        toggleSettings();
      } else {
        // If there's no submenu in the current page, treat this as navigation
        const anchor = e.target.closest("a, button");
        if (anchor && anchor.href) {
          e.preventDefault();
          window.loadContent(anchor.href);
        }
      }
    });
  }

  // New meeting dropdown
  if (newMeetingBtn) {
    newMeetingBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleDropdown(newMeetingDropdown);
    });
  }

  // Notifications dropdown
  if (notificationsBtn) {
    notificationsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleDropdown(notificationsDropdown);
    });
  }

  // Profile dropdown
  if (profileBtn) {
    profileBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleDropdown(profileDropdown);
    });
  }

  // Chat functionality
  if (fabButton) fabButton.addEventListener("click", toggleChat);
  if (closeChat) closeChat.addEventListener("click", toggleChat);
  if (chatBackdrop) chatBackdrop.addEventListener("click", toggleChat);

  // Mobile sidebar toggle (attach to current elements)
  const mobileToggleEl = document.getElementById("mobile-sidebar-toggle");
  if (mobileToggleEl) {
    mobileToggleEl.addEventListener("click", (e) => {
      e.stopPropagation();
      document.body.classList.toggle("sidebar-mobile-open");
    });
  }

  const sidebarBackdropEl = document.getElementById("sidebar-backdrop");
  if (sidebarBackdropEl) {
    sidebarBackdropEl.addEventListener("click", (e) => {
      document.body.classList.remove("sidebar-mobile-open");
    });
  }

  // Send message
  if (sendMessage && chatInput) {
    sendMessage.addEventListener("click", handleSendMessage);
    chatInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        handleSendMessage();
      }
    });
  }

  // Sidebar internal navigation (delegated)
  const sidebarNav = document.querySelector(".sidebar-nav");
  if (sidebarNav) {
    sidebarNav.addEventListener("click", async (e) => {
      try {
        // If the click has already been handled by an inline handler, skip (prevents double navigation)
        if (e.defaultPrevented) return;

        const anchor = e.target.closest('a[href^="/user-dashboard"]');
        if (anchor) {
          e.preventDefault();
          // Use centralized loader which calls PageManager and cleanup hooks
          const ok = await window.loadContent(anchor.href);
          if (ok) {
            document
              .querySelectorAll(".sidebar-menu-item.sidebar-menu-item-active")
              .forEach((el) => el.classList.remove("sidebar-menu-item-active"));
            anchor.classList.add("sidebar-menu-item-active");
          }
        }
      } catch (err) {
        console.error("Sidebar navigation handler failed", err);
      }
    });
  }

  // Close dropdowns when clicking outside
  document.addEventListener("click", closeAllDropdowns);
}

// Function to toggle the sidebar open/close state
function toggleSidebar() {
  // Query elements freshly since they may have been replaced/cloned
  const sidebarEl = document.getElementById("sidebar");
  const dashboardEl = document.querySelector(".dashboard-container");
  const pinIconEl = document.getElementById("pin-icon");
  const settingsSubmenuEl = document.getElementById("settings-submenu");
  const settingsArrowEl = document.getElementById("settings-arrow");

  sidebarOpen = !sidebarOpen;
  localStorage.setItem("sidebarOpen", sidebarOpen.toString());

  if (sidebarOpen) {
    if (sidebarEl) {
      sidebarEl.classList.remove("sidebar-collapsed");
      sidebarEl.classList.add("sidebar-expanded");
    }
    if (dashboardEl) dashboardEl.classList.add("sidebar-is-open");

    if (pinIconEl) {
      pinIconEl.className = "sidebar-pin-icon fa-solid fa-chevron-left";
    }
  } else {
    if (sidebarEl) {
      sidebarEl.classList.remove("sidebar-expanded");
      sidebarEl.classList.add("sidebar-collapsed");
    }
    if (dashboardEl) dashboardEl.classList.remove("sidebar-is-open");

    if (settingsSubmenuEl) settingsSubmenuEl.classList.add("hidden");
    settingsExpanded = false;
    if (settingsArrowEl) settingsArrowEl.style.transform = "rotate(0deg)";

    if (pinIconEl) {
      pinIconEl.className = "sidebar-pin-icon fa-solid fa-chevron-right";
    }
  }
}

function toggleSettings() {
  if (!settingsSubmenu) return; // guard when submenu isn't present on page

  const isVisible = !settingsSubmenu.classList.contains("hidden");

  // إغلاق جميع القوائم الأخرى أولاً
  if (newMeetingDropdown) newMeetingDropdown.classList.add("hidden");
  if (notificationsDropdown) notificationsDropdown.classList.add("hidden");
  if (profileDropdown) profileDropdown.classList.add("hidden");

  if (isVisible) {
    settingsSubmenu.classList.add("hidden");
    if (settingsArrow) settingsArrow.style.transform = "rotate(0deg)";
    settingsExpanded = false;
  } else {
    settingsSubmenu.classList.remove("hidden");
    if (settingsArrow) settingsArrow.style.transform = "rotate(90deg)";
    settingsExpanded = true;
  }
}

function toggleDropdown(dropdown) {
  const isVisible = !dropdown.classList.contains("hidden");
  closeAllDropdowns();

  if (!isVisible) {
    dropdown.classList.remove("hidden");
  }
}

function closeAllDropdowns() {
  if (newMeetingDropdown) newMeetingDropdown.classList.add("hidden");
  if (notificationsDropdown) notificationsDropdown.classList.add("hidden");
  if (profileDropdown) profileDropdown.classList.add("hidden");
}

function toggleChat() {
  chatOpen = !chatOpen;

  if (chatOpen) {
    if (chatWindow) chatWindow.classList.remove("hidden");
    if (chatBackdrop) chatBackdrop.classList.remove("hidden");
    if (chatWindow) chatWindow.style.animation = "slideUp 0.4s ease-out";
  } else {
    if (chatWindow) chatWindow.classList.add("hidden");
    if (chatBackdrop) chatBackdrop.classList.add("hidden");
  }
}

function handleSendMessage() {
  const messageText = chatInput.value.trim();
  if (!messageText) return;

  addMessage(messageText, "user");
  chatInput.value = "";

  setTimeout(() => {
    addMessage(
      t(
        "user_dashboard.user_dashboard.ai_reply",
        "I understand you need help. Let me assist you with that.",
      ),
      "ai",
    );
  }, 1000);
}

function addMessage(text, sender) {
  messageId++;
  const timestamp = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const messageDiv = document.createElement("div");
  messageDiv.className = `flex gap-3 ${
    sender === "user" ? "flex-row-reverse" : "flex-row"
  }`;

  messageDiv.innerHTML = `
            <div class="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0" 
                style="background-color: ${
                  sender === "user"
                    ? "var(--orange-color)"
                    : "var(--primary-color)"
                }">
                <i class="fas ${
                  sender === "user" ? "fa-user" : "fa-robot"
                } text-white text-xs"></i>
            </div>
            <div class="flex-1 ${
              sender === "user" ? "text-right" : "text-left"
            }">
                <div class="inline-block glass px-4 py-2 rounded-2xl max-w-[80%]" 
                    style="border-color: ${
                      sender === "user"
                        ? "var(--orange-color)"
                        : "var(--primary-color)"
                    }; border-width: 1px">
                    <p class="text-sm" style="color: var(--text-primary)">
                        ${text}
                    </p>
                </div>
                <p class="text-xs mt-1" style="color: var(--text-light)">
                    ${timestamp}
                </p>
            </div>
        `;

  if (chatMessages) {
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }
}

async function handleNewMeetingAction(action) {
  switch (action) {
    case t("user_dashboard.actions.start_instant", "Start Instant Meeting"):
      if (window.loadContent) {
        window.loadContent("/user-dashboard/create-room", "create-room");
      } else {
        window.location.href = "/user-dashboard/create-room";
      }
      break;
    case t("user_dashboard.actions.schedule", "Schedule Meeting"):
      if (window.loadContent) {
        window.loadContent("/user-dashboard/calendar", "calendar");
      } else {
        window.location.href = "/user-dashboard/calendar";
      }
      break;
    case t("user_dashboard.actions.go_personal", "Go to Personal Room"):
      await openPersonalRoom();
      break;
  }
}

async function openPersonalRoom() {
  try {
    const response = await fetch("/api/v1/personal-room/data", {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      credentials: "include",
    });

    const ct = response.headers.get("content-type") || "";
    if (!ct.includes("application/json")) {
      const text = await response.text();
      console.error("openPersonalRoom: expected JSON but received:", text);
      alert(
        t(
          "user_dashboard.personal_room.access_failed",
          "فشل الوصول للغرفة الشخصية. يرجى تسجيل الدخول أو إعادة المحاولة.",
        ),
      );
      return;
    }

    if (!response.ok) {
      const err = await response.json().catch(() => null);
      alert(
        err?.message ||
          t(
            "user_dashboard.personal_room.not_found",
            "فشل الوصول للغرفة الشخصية",
          ),
      );
      return;
    }

    const result = await response.json();

    if (result.success && result.personalRoom) {
      window.location.href = `/room/${result.personalRoom.room_slug}`;
    } else {
      alert(
        t("user_dashboard.personal_room.not_found", "Personal room not found"),
      );
    }
  } catch (error) {
    console.error("Personal room error:", error);
    alert(
      t(
        "user_dashboard.personal_room.error_accessing",
        "Error accessing personal room",
      ),
    );
  }
}

import pageManager from "../router/page-manager.js";

// Centralized mapping from path regex -> registered page name so we can
// infer component names from URLs for SPA navigation (used by loadContent
// and the initial navigation detection).
const NAV_MAP = [
  { re: /^\/user-dashboard\/?$/, name: "index" },
  { re: /^\/user-dashboard\/chat/, name: "chat" },
  { re: /^\/user-dashboard\/calendar/, name: "calendar" },
  { re: /^\/user-dashboard\/create-room/, name: "create-room" },
  { re: /^\/user-dashboard\/profile/, name: "profile" },
  { re: /^\/user-dashboard\/personal-room/, name: "personal-room" },
  { re: /^\/user-dashboard\/previous-meeting/, name: "previous-meeting" },
  { re: /^\/user-dashboard\/settings/, name: "settings" },
  { re: /^\/user-dashboard\/upcoming-meeting/, name: "upcoming-meeting" },
  { re: /^\/user-dashboard\/workspace\//, name: "workspace-dashboard" },
  { re: /^\/workspace\/(\w+)\/dashboard/, name: "workspace-dashboard" },
  { re: /^\/user-dashboard\/workspace$/, name: "workspace" },
  { re: /^\/$/, name: "index" },
];

// Backwards-compatible loader: delegate to PageManager when possible
window.loadContent = async function (
  url,
  componentName,
  replaceContent = false,
) {
  try {
    // If caller didn't provide a componentName, attempt to infer it from the URL
    // using NAV_MAP so we call the registered PageClass (and run mount())
    if (!componentName) {
      try {
        const targetPath = new URL(url, window.location.href).pathname;
        for (const m of NAV_MAP) {
          if (m.re.test(targetPath) && pageManager.registered.has(m.name)) {
            componentName = m.name;
            break;
          }
        }
      } catch (e) {
        // ignore malformed URL
      }
    }

    if (componentName) {
      console.log(
        "loadContent: inferred componentName:",
        componentName,
        "for URL:",
        url,
      );
    }

    let ok = false;

    if (componentName && pageManager.registered.has(componentName)) {
      const page = await pageManager.navigate(componentName, {
        url,
        replace: replaceContent,
      });
      ok = !!page;
    } else {
      // If we don't have a registered page, let PageManager handle legacy fetch
      ok = !!(await pageManager.navigateByUrl(url, {
        url,
        componentName,
        replace: replaceContent,
      }));
    }

    if (ok) {
      try {
        // Update active state for sidebar items centrally
        const targetPath = new URL(url, window.location.href).pathname;
        document
          .querySelectorAll(".sidebar-menu-item.sidebar-menu-item-active")
          .forEach((el) => el.classList.remove("sidebar-menu-item-active"));
        const match = Array.from(
          document.querySelectorAll(".sidebar-menu-item a, .sidebar-menu-item"),
        ).find((el) => {
          const href = el.getAttribute ? el.getAttribute("href") : null;
          if (!href) return false;
          try {
            return new URL(href, window.location.href).pathname === targetPath;
          } catch (e) {
            return href === url || href === targetPath;
          }
        });
        if (match) {
          match.classList.add("sidebar-menu-item-active");
        }
      } catch (e) {
        console.warn("Failed to update active sidebar item", e);
      }
    }

    return !!ok;
  } catch (err) {
    console.error("loadContent -> PageManager failed", err);
    return false;
  }
};

// تحديث عدد الرسائل غير المقروءة في السايدبار
async function updateChatUnreadCount() {
  try {
    const response = await fetch("/api/v1/chat/unread-count", {
      credentials: "include",
    });

    if (!response.ok) return;

    // Guard: ensure response is JSON
    const ct = response.headers.get("content-type") || "";
    if (!ct.includes("application/json")) {
      console.error(
        "updateChatUnreadCount: non-JSON response from server:",
        await response.text(),
      );
      return;
    }

    const data = await response.json();
    if (data.success) {
      const chatBadge = document.getElementById("chat-unread-badge");
      if (chatBadge) {
        chatBadge.textContent =
          data.totalUnread > 99 ? "99+" : data.totalUnread;
        chatBadge.style.display = data.totalUnread > 0 ? "flex" : "none";
      }
    }
  } catch (error) {
    console.error("Error updating chat unread count:", error);
  }
}

// تحديث كل 30 ثانية
setInterval(updateChatUnreadCount, 30000);

// Initialize the app when DOM is loaded

document.addEventListener("DOMContentLoaded", async function () {
  initApp();

  // Ensure pageManager is initialized and has a main container
  try {
    if (!window.pageManager) window.pageManager = new PageManager();
    const main = window.pageManager.getMainContainer();
    if (!main)
      console.warn("User Dashboard: no main container found for PageManager");
  } catch (e) {
    console.warn("Failed to initialize PageManager:", e);
  }

  // initialize global utilities (explicit init functions)
  try {
    const gs = await import("./global-search.js");
    if (gs && typeof gs.initializeEnhancedSearch === "function")
      gs.initializeEnhancedSearch();
  } catch (e) {
    console.warn("Failed to initialize enhanced search:", e);
  }

  try {
    const cb = await import("../chatbot.js");
    if (cb && typeof cb.initializeChatbot === "function")
      cb.initializeChatbot();
  } catch (e) {
    console.warn("Failed to initialize chatbot:", e);
  }

  setTimeout(updateChatUnreadCount, 1000);

  // Register core pages for SPA navigation
  try {
    if (!window.__userDashboardInitialized) {
      if (window.pageManager) {
        // window.pageManager.register("index", IndexPage);
        window.pageManager.register("chat", ChatPage);

        // register new pages
        let CalendarPage;
        try {
          CalendarPage = (await import("../../pages/calendar-page.js")).default;
        } catch (err) {
          console.error("Failed to import CalendarPage module:", err);
        }

        let WorkspaceDashboardPage;
        try {
          WorkspaceDashboardPage = (
            await import("../../pages/workspace-dashboard-page.js")
          ).default;
        } catch (err) {
          console.error("Failed to import WorkspaceDashboardPage module:", err);
        }

        let CreateRoomPage;
        try {
          CreateRoomPage = (await import("../../pages/create-room-page.js"))
            .default;
          console.log("Registered CreateRoomPage module");
        } catch (err) {
          console.error("Failed to import CreateRoomPage module:", err);
        }
        const ProfilePage = (await import("../../pages/profile-page.js"))
          .default;
        const PersonalRoomPage = (
          await import("../../pages/personal-room-page.js")
        ).default;
        const PreviousMeetingPage = (
          await import("../../pages/previous-meeting-page.js")
        ).default;
        const SettingsPage = (await import("../../pages/settings-page.js"))
          .default;
        const UpcomingMeetingPage = (
          await import("../../pages/upcoming-meeting-page.js")
        ).default;
        const WorkspaceListPage = (
          await import("../../pages/workspace-page.js")
        ).default;

        window.pageManager.register("calendar", CalendarPage);
        window.pageManager.register(
          "workspace-dashboard",
          WorkspaceDashboardPage,
        );
        window.pageManager.register("create-room", CreateRoomPage);

        window.pageManager.register("profile", ProfilePage);
        window.pageManager.register("personal-room", PersonalRoomPage);
        window.pageManager.register("previous-meeting", PreviousMeetingPage);
        window.pageManager.register("settings", SettingsPage);
        window.pageManager.register("upcoming-meeting", UpcomingMeetingPage);
        window.pageManager.register("workspace", WorkspaceListPage);
        window.__userDashboardInitialized = true;
      }
    }

    // Simple path -> page mapping for initial navigation support
    const path = window.location.pathname;

    console.log("Initial path detected:", path);
    console.log(
      "Registered page keys:",
      Array.from(window.pageManager.registered.keys()),
    );

    for (const m of NAV_MAP) {
      if (m.re.test(path)) {
        console.log("NavMap matching entry:", m);
        const navResult = await window.pageManager.navigate(m.name, {
          url: path,
          replace: true,
        });
        console.log("Navigate result for", m.name, ":", navResult);
        break;
      }
    }
  } catch (err) {
    console.warn("Page registration/navigation failed:", err);
  }
});

// دالة لجلب مساحات العمل الأكثر استخداماً
async function loadMostUsedWorkspaces() {
  try {
    const token = localStorage.getItem("sb-access-token");
    const headers = {
      Accept: "application/json",
    };

    // ✅ التعديل الجوهري: لا تضف الهيدر إذا كان التوكن غير موجود
    if (
      token &&
      token !== "null" &&
      token !== "undefined" &&
      token.trim() !== ""
    ) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const response = await fetch("/api/v1/workspaces/most-used", {
      credentials: "include",
      // headers: headers,
    });

    if (!response.ok) {
      if (response.status === 401) {
        console.warn("loadMostUsedWorkspaces: unauthenticated (401)");
      }
      return;
    }

    const ct = response.headers.get("content-type") || "";
    if (!ct.includes("application/json")) {
      showNoWorkspacesMessage();
      return;
    }

    const data = await response.json();
    if (data.success && data.workspaces && data.workspaces.length > 0) {
      displayMostUsedWorkspaces(data.workspaces);
    } else {
      showNoWorkspacesMessage();
    }
  } catch (error) {
    console.error("Error loading most used workspaces:", error);
    showNoWorkspacesMessage();
  }
}

// دالة لعرض مساحات العمل
function displayMostUsedWorkspaces(workspaces) {
  const container = document.getElementById("most-used-workspaces");
  if (!container) return;

  // تقليل العدد إلى 5 فقط
  const mostUsed = workspaces.slice(0, 5);

  container.innerHTML = "";

  const colors = [
    { bg: "var(--color-primary)", text: "var(--color-white)" },
    { bg: "var(--color-blue)", text: "var(--color-white)" },
    { bg: "var(--color-success)", text: "var(--color-white)" },
    { bg: "var(--color-warning)", text: "var(--color-text-primary)" },
    { bg: "var(--color-purple)", text: "var(--color-white)" },
  ];

  mostUsed.forEach((workspace, index) => {
    const color = colors[index % colors.length];
    const usagePercentage = workspace.usage_count
      ? Math.min(Math.round((workspace.usage_count / 10) * 100), 100)
      : 0;

    const workspaceItem = document.createElement("a");
    workspaceItem.className = "workspace-item";
    workspaceItem.href = `/user-dashboard/workspace/${workspace.workspace_id}`;
    workspaceItem.title = workspace.name;

    workspaceItem.innerHTML = `
      <div class="workspace-icon" style="background: ${color.bg}; color: ${
        color.text
      };">
        ${workspace.name.charAt(0).toUpperCase()}
      </div>
      <span class="workspace-name">${workspace.name}</span>
      <span class="workspace-usage">${usagePercentage}%</span>
    `;

    // إضافة حدث للنقر لتحميل المحتوى ديناميكياً
    workspaceItem.addEventListener("click", (e) => {
      e.preventDefault();
      if (window.loadContent) {
        window.loadContent(workspaceItem.href, "workspace-dashboard");
      } else {
        window.location.href = workspaceItem.href;
      }
    });

    container.appendChild(workspaceItem);
  });
}

// دالة لعرض رسالة عدم وجود مساحات
function showNoWorkspacesMessage() {
  const container = document.getElementById("most-used-workspaces");
  if (!container) return;

  const msgElement = container.querySelector(".no-workspaces-msg");
  if (msgElement) {
    msgElement.style.display = "block";
  }
}

document.addEventListener("DOMContentLoaded", function () {
  const joinMeetingBtn = document.querySelector(".header-join-meeting-btn");
  if (joinMeetingBtn) {
    joinMeetingBtn.addEventListener("click", function () {
      const roomId = prompt(
        t("user_dashboard.prompt.enter_meeting", "Enter meeting ID or link:"),
      );
      if (roomId) {
        window.location.href = `/room/${roomId}/join`;
      }
    });
  }

  const newMeetingBtn = document.getElementById("new-meeting-btn");
  const newMeetingDropdown = document.getElementById("new-meeting-dropdown");

  if (newMeetingBtn && newMeetingDropdown) {
    newMeetingBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      newMeetingDropdown.classList.toggle("show");
    });

    document.addEventListener("click", function (e) {
      if (
        !newMeetingBtn.contains(e.target) &&
        !newMeetingDropdown.contains(e.target)
      ) {
        newMeetingDropdown.classList.remove("show");
      }
    });

    const dropdownItems = newMeetingDropdown.querySelectorAll(
      ".header-dropdown-item",
    );
    dropdownItems.forEach((item) => {
      item.addEventListener("click", function () {
        const action = this.textContent.trim();
        handleNewMeetingAction(action);
        newMeetingDropdown.classList.remove("show");
      });
    });
  }
});
