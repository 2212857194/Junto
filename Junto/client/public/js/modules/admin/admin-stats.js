// Admin stats widget: provides window.updateStats used by admin-engine
(function () {
  async function updateStats() {
    try {
      const res = await fetch("/api/v1/admin/analytics/summary", {
        method: "GET",
        credentials: "include",
      });

      if (!res.ok) return;
      const json = await res.json();
      if (!json.success || !json.data) return;
      const data = json.data;

      // Update DOM elements if present
      const users = document.getElementById("usersCount");
      const rooms = document.getElementById("roomsCount");
      const workspaces = document.getElementById("workspacesCount");

      if (users) users.textContent = (data.usersTotal || 0).toString();
      if (rooms) rooms.textContent = (data.roomsTotal || 0).toString();
      if (workspaces)
        workspaces.textContent = (data.workspaceCount || 0).toString();

      return data;
    } catch (e) {
      // fail silently
      return null;
    }
  }

  window.updateStats = updateStats;
})();
