import BasePage from "../modules/router/base-page.js";

export default class ProfilePage extends BasePage {
  constructor() {
    super("profile");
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

      // initialize profile module
      try {
        const { initProfilePage } = await import("/js/modules/profile.js");
        if (typeof initProfilePage === "function") initProfilePage();
      } catch (e) {
        console.warn("Profile init failed", e);
      }

      this.setTitle("Profile - Junto");
    } catch (err) {
      console.error("ProfilePage.mount failed", err);
      container.innerHTML = `<div class="empty-state"><h3>Error loading profile</h3><p>${err.message}</p></div>`;
    }
  }

  async destroy() {
    try {
      try {
        const mod = await import("/js/modules/profile.js");
        if (mod.destroyProfilePage) mod.destroyProfilePage();
      } catch (e) {
        // Fallback to legacy global if present
        try {
          window.personalProfileCleanup && window.personalProfileCleanup();
        } catch (ee) {}
      }
    } catch (e) {}

    await super.destroy();
  }
}
