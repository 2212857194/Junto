import BasePage from "../modules/router/base-page.js";

export default class WorkspaceDashboardPage extends BasePage {
  constructor() {
    super("workspace-dashboard");
    this.instance = null;
    this.workspaceId = null;
  }

  async mount(container, params = {}) {
    await super.mount(container, params);

    const url = params.url || window.location.pathname;

    // Extract workspace id from URL (supports /user-dashboard/workspace/:id and /workspace/:id/dashboard)
    // Allow UUIDs with hyphens so we don't truncate the id (previously used \w which stops at '-')
    const m1 = url.match(/workspace\/([0-9a-zA-Z\-]+)\/?(dashboard)?/i);
    const m2 = url.match(/user-dashboard\/workspace\/([0-9a-zA-Z\-]+)/i);
    this.workspaceId = (m2 && m2[1]) || (m1 && m1[1]) || params.workspaceId;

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

      // Ensure the workspace dashboard module is loaded (it attaches class to window.WorkspaceDashboard)
      if (typeof window.WorkspaceDashboard === "undefined") {
        await import("../modules/workspace/workspace-dashboard.js");
      }

      // create instance
      window.workspaceDashboard = new window.WorkspaceDashboard();
      window.workspaceDashboard.workspaceId = this.workspaceId;
      if (typeof window.workspaceDashboard.init === "function") {
        await window.workspaceDashboard.init(this.workspaceId);
      }

      this.setTitle("Workspace - Junto");
    } catch (err) {
      console.error("WorkspaceDashboardPage.mount failed", err);
      container.innerHTML = `<div class="empty-state"><h3>Error loading workspace</h3><p>${err.message}</p></div>`;
    }
  }

  async destroy() {
    try {
      if (
        window.workspaceDashboard &&
        typeof window.workspaceDashboard.destroy === "function"
      ) {
        window.workspaceDashboard.destroy();
      }
      window.workspaceDashboard = null;
    } catch (e) {}
    await super.destroy();
  }
}
