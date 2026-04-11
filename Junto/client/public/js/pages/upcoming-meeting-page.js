import BasePage from "../modules/router/base-page.js";

export default class UpcomingMeetingPage extends BasePage {
  constructor() {
    super("upcoming-meeting");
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

      // initialize meetings list behavior (fetch + render)
      try {
        const module = await import(
          "../modules/user-dashboard/meetings-list.js"
        );
        if (module && typeof module.initMeetingsList === "function") {
          module.initMeetingsList(container);
        }
      } catch (e) {
        console.warn("Failed to initialize meetings list module:", e);
      }

      this.setTitle("Upcoming Meetings - Junto");
    } catch (err) {
      console.error("UpcomingMeetingPage.mount failed", err);
      container.innerHTML = `<div class="empty-state"><h3>Error loading upcoming meetings</h3><p>${err.message}</p></div>`;
    }
  }
}
