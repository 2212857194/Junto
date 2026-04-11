import BasePage from "../modules/router/base-page.js";

export default class ChatPage extends BasePage {
  constructor() {
    super("chat");
    this.instance = null;
  }

  async mount(container, params = {}) {
    // 1. استدعاء الدالة الأم (BasePage)
    await super.mount(container, params);

    const url = params.url || window.location.pathname;

    try {
      // Only fetch the server-rendered full chat layout when the page
      // doesn't already contain the canonical `.chat-dashboard-container`.
      // This prevents the SPA from duplicating the sidebar when navigating
      // between chats.
      if (!container.querySelector(".chat-dashboard-container")) {
        const res = await fetch(url, {
          headers: { "X-Requested-With": "XMLHttpRequest" },
          credentials: "include",
        });
        const html = await res.text();
        container.innerHTML = html;
      }

      // Initialize ChatManager (idempotent / singleton-aware)
      const module = await import("../modules/chat/chat-manager.js");
      const ChatManager = module.default || module.ChatManager || module;
      if (typeof ChatManager === "function") {
        this.instance = new ChatManager(window.CURRENT_USER_ID || null);
        // ChatManager uses init(), not initialize()
        if (typeof this.instance.init === "function") {
          await this.instance.init();
          window.chatManagerInstance = this.instance;
        }
      } else if (typeof ChatManager.init === "function") {
        await ChatManager.init();
      }
    } catch (err) {
      console.error("Failed to mount chat page:", err);
    }
  }

  async destroy() {
    // destroy chat instance
    try {
      if (this.instance && typeof this.instance.destroy === "function") {
        await this.instance.destroy();
      }
      if (
        window.chatManagerInstance &&
        window.chatManagerInstance === this.instance
      ) {
        window.chatManagerInstance = null;
      }
    } catch (e) {}

    await super.destroy();
  }
}
