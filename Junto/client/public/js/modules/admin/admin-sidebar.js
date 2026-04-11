// Admin sidebar toggle/pin/mobile behavior (Arabic-only, RTL)
document.addEventListener("DOMContentLoaded", () => {
  const wrapper = document.querySelector(".admin-wrapper");
  const sidebar = document.querySelector(".admin-sidebar");
  const toggleBtn = document.getElementById("sidebarToggle");
  const STORAGE_KEY = "admin-sidebar-pinned";

  if (!wrapper || !sidebar || !toggleBtn) return;

  // Initialize state from localStorage (default: open)
  const saved = localStorage.getItem(STORAGE_KEY);
  const isPinned = saved === null ? true : saved === "true";

  function setOpen(open) {
    if (open) {
      wrapper.classList.remove("admin-sidebar-collapsed");
      toggleBtn.setAttribute("aria-expanded", "true");
    } else {
      wrapper.classList.add("admin-sidebar-collapsed");
      toggleBtn.setAttribute("aria-expanded", "false");
    }
    localStorage.setItem(STORAGE_KEY, open ? "true" : "false");
    updateToggleIcon(open);
  }

  function updateToggleIcon(open) {
    const i = toggleBtn.querySelector("i");
    if (!i) return;
    // Use chevrons for collapse indicator; since layout is RTL (sidebar on right), left chevron indicates collapse
    if (open) {
      i.classList.remove("fa-chevron-right");
      i.classList.add("fa-chevron-left");
    } else {
      i.classList.remove("fa-chevron-left");
      i.classList.add("fa-chevron-right");
    }
  }

  // Mobile helpers
  function isMobile() {
    return window.innerWidth <= 768;
  }

  function openMobile() {
    document.body.classList.add("admin-sidebar-mobile-open");
  }

  function closeMobile() {
    document.body.classList.remove("admin-sidebar-mobile-open");
  }

  // Toggle behaviour: on mobile, use it as open/close overlay; on desktop, toggle collapsed state
  toggleBtn.addEventListener("click", (e) => {
    if (isMobile()) {
      if (document.body.classList.contains("admin-sidebar-mobile-open")) {
        closeMobile();
      } else {
        openMobile();
      }
      return;
    }

    const collapsed = wrapper.classList.contains("admin-sidebar-collapsed");
    setOpen(collapsed); // invert
  });

  // Close mobile sidebar when clicking links inside the sidebar (improves UX)
  sidebar.addEventListener("click", (ev) => {
    const a = ev.target.closest("a");
    if (!a) return;
    if (isMobile()) closeMobile();
  });

  // Close mobile overlay on backdrop or escape
  document.addEventListener("click", (ev) => {
    if (!isMobile()) return;
    if (!document.body.classList.contains("admin-sidebar-mobile-open")) return;
    if (ev.target.closest(".admin-sidebar")) return;
    // clicked outside
    closeMobile();
  });

  window.addEventListener("resize", () => {
    // ensure mobile overlay removed when resizing to desktop
    if (!isMobile()) closeMobile();
  });

  // Initialize
  if (isMobile()) {
    // by default keep mobile closed
    closeMobile();
    updateToggleIcon(true);
  } else {
    setOpen(isPinned);
  }
});
