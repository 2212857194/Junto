import BasePage from "../modules/router/base-page.js";

export default class WorkspaceListPage extends BasePage {
  constructor() {
    super("workspace");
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

      // initialize workspace manager if present
      try {
        if (
          window.workspaceManager &&
          typeof window.workspaceManager.init === "function"
        ) {
          window.workspaceManager.init();
        } else {
          await import("../modules/workspace/workspace-manager.js");
          if (
            window.workspaceManager &&
            typeof window.workspaceManager.init === "function"
          )
            window.workspaceManager.init();
        }
      } catch (e) {
        console.warn("Workspace manager init failed", e);
      }

      this.setTitle("Workspaces - Junto");
    } catch (err) {
      console.error("WorkspaceListPage.mount failed", err);
      container.innerHTML = `<div class="empty-state"><h3>Error loading workspaces</h3><p>${err.message}</p></div>`;
    }
  }

  async destroy() {
    try {
      if (
        window.workspaceManager &&
        typeof window.workspaceManager.destroy === "function"
      ) {
        window.workspaceManager.destroy();
        window.workspaceManager = null;
      }
    } catch (e) {
      console.warn("WorkspaceListPage destroy cleanup failed", e);
    }

    await super.destroy();
  }
}
