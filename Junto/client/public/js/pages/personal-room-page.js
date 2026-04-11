import BasePage from "../modules/router/base-page.js";

export default class PersonalRoomPage extends BasePage {
  constructor() {
    super("personal-room");
  }

  async mount(container, params = {}) {
    await super.mount(container, params);

    const url = params.url || window.location.pathname;

    try {
      const res = await fetch(url, {
        headers: { "X-Requested-With": "XMLHttpRequest" },
        credentials: "include",
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const html = await res.text();
      const temp = document.createElement("div");
      temp.innerHTML = html;
      // strip any scripts from server fragment
      Array.from(temp.querySelectorAll("script")).forEach((s) => s.remove());

      // apply any server-side page config placeholder into window.APP_CONFIG
      const pageConfigEl = temp.querySelector("#page-config");
      if (pageConfigEl) {
        window.APP_CONFIG = window.APP_CONFIG || {};
        if (pageConfigEl.dataset.supabaseUrl)
          window.APP_CONFIG.SUPABASE_URL = pageConfigEl.dataset.supabaseUrl;
        if (pageConfigEl.dataset.supabaseAnonKey)
          window.APP_CONFIG.SUPABASE_ANON_KEY =
            pageConfigEl.dataset.supabaseAnonKey;
        pageConfigEl.remove();
      }

      container.innerHTML = temp.innerHTML;

      // initialize personal room module
      try {
        const { initializePersonalRoom } = await import(
          "/js/modules/user-dashboard/personal-room.js"
        );
        if (typeof initializePersonalRoom === "function")
          initializePersonalRoom();
      } catch (e) {
        console.warn("Personal room init failed", e);
      }

      this.setTitle("Personal Room - Junto");
    } catch (err) {
      console.error("PersonalRoomPage.mount failed", err);
      container.innerHTML = `<div class="empty-state"><h3>Error loading personal room</h3><p>${err.message}</p></div>`;
    }
  }

  async destroy() {
    try {
      try {
        const mod = await import("/js/modules/user-dashboard/personal-room.js");
        if (mod.destroyPersonalRoom) mod.destroyPersonalRoom();
      } catch (e) {
        // Fallback to legacy global
        try {
          if (
            window.personalRoomManager &&
            typeof window.personalRoomManager.destroy === "function"
          ) {
            window.personalRoomManager.destroy();
          }
          window.personalRoomManager = null;
        } catch (ee) {}
      }
    } catch (e) {}

    await super.destroy();
  }
}
