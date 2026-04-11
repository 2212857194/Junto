// Global handlers used by admin engine and other admin scripts
window.handleDocumentClick = function (e) {
  try {
    // Close export dropdown when clicking outside
    const dropdown = document.querySelector(".export-dropdown");
    if (dropdown && dropdown.style.display === "block") {
      if (!dropdown.contains(e.target) && !e.target.matches(".export-btn")) {
        dropdown.style.display = "none";
      }
    }

    // Close modal when clicking on modal background
    const modal = document.getElementById("adminModal");
    if (modal && e.target === modal) {
      const close = document.getElementById("closeModal");
      if (close) close.click();
    }
  } catch (err) {
    console.warn("handleDocumentClick error:", err);
  }
};

window.handleKeyboardShortcuts = function (e) {
  try {
    // Escape closes modal or dropdowns
    if (e.key === "Escape" || e.key === "Esc") {
      const modal = document.getElementById("adminModal");
      if (modal && modal.style.display === "block") {
        const close = document.getElementById("closeModal");
        if (close) close.click();
      }
      const dropdown = document.querySelector(".export-dropdown");
      if (dropdown && dropdown.style.display === "block")
        dropdown.style.display = "none";
    }

    // Ctrl+f focuses admin search
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      const search = document.getElementById("adminSearch");
      if (search) {
        e.preventDefault();
        search.focus();
      }
    }
  } catch (err) {
    console.warn("handleKeyboardShortcuts error:", err);
  }
};

// Admin export helper: toggles the export dropdown in the admin control bar
window.toggleExportDropdown = function (e) {
  try {
    const dropdown = document.querySelector(".export-dropdown");
    if (!dropdown) return;

    const isVisible = dropdown.style.display === "block";
    dropdown.style.display = isVisible ? "none" : "block";

    // Note: don't re-declare global handlers here; use the window-scoped
    // handlers defined above (window.handleDocumentClick and window.handleKeyboardShortcuts)

    // close when clicking outside
    if (!isVisible) {
      const onDocClick = (evt) => {
        if (
          !dropdown.contains(evt.target) &&
          !evt.target.matches(".export-btn")
        ) {
          dropdown.style.display = "none";
          document.removeEventListener("click", onDocClick);
        }
      };
      setTimeout(() => document.addEventListener("click", onDocClick), 0);
    }
  } catch (err) {
    console.warn("toggleExportDropdown error:", err);
  }
};

// Export action handler (example placeholder)
window.handleAdminExport = function (type, params = {}) {
  try {
    // Use query parameter 'type' which the server expects. Allow optional date filters.
    const qs = new URLSearchParams({ type });
    if (params.start_date) qs.set("start_date", params.start_date);
    if (params.end_date) qs.set("end_date", params.end_date);
    const url = `/api/v1/admin/analytics/export?${qs.toString()}`;
    // Trigger navigation/download using same-origin request
    window.location.href = url;
  } catch (e) {
    console.warn("handleAdminExport error:", e);
  }
};

// Provide a sidebar toggle for admin pages (if not already defined globally)
if (!window.toggleSidebar) {
  window.toggleSidebar = function () {
    try {
      const sidebar = document.querySelector(".admin-sidebar");
      const adminMain = document.querySelector(".admin-main");
      const toggleState = localStorage.getItem("adminSidebarOpen");
      const isOpen = toggleState === null ? true : toggleState === "true";

      const newState = !isOpen;
      localStorage.setItem("adminSidebarOpen", newState.toString());

      if (!sidebar) return;

      if (newState) {
        sidebar.classList.remove("sidebar-collapsed");
        sidebar.classList.add("sidebar-expanded");
        if (adminMain) adminMain.classList.add("sidebar-is-open");
      } else {
        sidebar.classList.remove("sidebar-expanded");
        sidebar.classList.add("sidebar-collapsed");
        if (adminMain) adminMain.classList.remove("sidebar-is-open");
      }
    } catch (e) {
      console.warn("admin toggleSidebar error:", e);
    }
  };
}
