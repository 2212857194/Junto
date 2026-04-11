import BasePage from "../modules/router/base-page.js";

export default class CreateRoomPage extends BasePage {
  constructor() {
    super("create-room");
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
      // strip any scripts from server fragment for safety
      Array.from(temp.querySelectorAll("script")).forEach((s) => s.remove());

      // Move any server-side config (page-config placeholder) into window.APP_CONFIG
      const pageConfigEl = temp.querySelector("#page-config");
      if (pageConfigEl) {
        window.APP_CONFIG = window.APP_CONFIG || {};
        const autoDelete = pageConfigEl.dataset.autoDeleteHours;
        const grace = pageConfigEl.dataset.gracePeriod;
        const baseUrl = pageConfigEl.dataset.baseUrl;
        if (autoDelete)
          window.APP_CONFIG.AUTO_DELETE_ROOMS_AFTER_HOURS = autoDelete;
        if (grace) window.APP_CONFIG.GRACE_PERIOD_SECONDS = grace;
        if (baseUrl) window.APP_CONFIG.BASE_URL = baseUrl;
        // remove placeholder element
        pageConfigEl.remove();
      }

      container.innerHTML = temp.innerHTML;

      // Ensure sensible defaults for datetime fields (was previously inlined in EJS)
      try {
        const startEl = container.querySelector("#startTime");
        const endEl = container.querySelector("#endTime");
        if (startEl || endEl) {
          const now = new Date();
          const future = new Date(now.getTime() + 60 * 60 * 1000);
          const formatDateTimeLocal = (date) => {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const day = String(date.getDate()).padStart(2, "0");
            const hours = String(date.getHours()).padStart(2, "0");
            const minutes = String(date.getMinutes()).padStart(2, "0");
            return `${year}-${month}-${day}T${hours}:${minutes}`;
          };
          if (startEl) startEl.value = formatDateTimeLocal(now);
          if (endEl) endEl.value = formatDateTimeLocal(future);
        }
      } catch (e) {
        console.warn("CreateRoomPage: could not set default datetimes", e);
      }

      // load room creator API and initialize explicitly
      try {
        // load optional external libs if needed (moved from EJS)
        // toast-notifications (component) may be used by room creator; ensure it's available
        try {
          await import("/js/components/ui/toast-notifications.mjs");
        } catch (e) {
          // not fatal
        }

        const api = await import("../modules/meeting/room-creator-api.js");
        if (api && typeof api.initializeRoomCreator === "function") {
          api.initializeRoomCreator();
        } else {
          // fallback to legacy direct module (will not auto-init)
          await import("../modules/meeting/room-creator-manage.js");
        }
      } catch (e) {
        console.warn("CreateRoomPage: failed to initialize room creator", e);
      }

      this.setTitle("Create Room - Junto");
    } catch (err) {
      console.error("CreateRoomPage.mount failed", err);
      container.innerHTML = `<div class="empty-state"><h3>Error loading create room</h3><p>${err.message}</p></div>`;
    }
  }

  async destroy() {
    // explicit destroy via compatibility API if available
    try {
      const api = await import("../modules/meeting/room-creator-api.js");
      if (api && typeof api.destroyRoomCreator === "function") {
        api.destroyRoomCreator();
      } else {
        if (
          window.roomManager &&
          typeof window.roomManager.destroy === "function"
        )
          window.roomManager.destroy();
        window.roomManager = null;
      }
    } catch (e) {
      try {
        if (
          window.roomManager &&
          typeof window.roomManager.destroy === "function"
        )
          window.roomManager.destroy();
        window.roomManager = null;
      } catch (ee) {}
    }

    await super.destroy();
  }
}
