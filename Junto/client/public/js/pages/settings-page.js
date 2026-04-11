import BasePage from "../modules/router/base-page.js";

export default class SettingsPage extends BasePage {
  constructor() {
    super("settings");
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
      Array.from(temp.querySelectorAll("script")).forEach((s) => s.remove());
      container.innerHTML = temp.innerHTML;

      // initialize settings module
      try {
        const { initializeSettingsPage } = await import(
          "/js/modules/settings.js"
        );
        if (typeof initializeSettingsPage === "function")
          initializeSettingsPage();
      } catch (e) {
        console.warn("Settings init failed", e);
      }

      this.setTitle("Settings - Junto");
    } catch (err) {
      console.error("SettingsPage.mount failed", err);
      container.innerHTML = `<div class="empty-state"><h3>Error loading settings</h3><p>${err.message}</p></div>`;
    }
  }

  async destroy() {
    try {
      const settings = await import("/js/modules/settings.js");
      if (settings && typeof settings.destroySettingsPage === "function") {
        settings.destroySettingsPage();
      }
    } catch (e) {
      console.warn("SettingsPage destroy cleanup failed", e);
    }

    await super.destroy();
  }
}
