const EL = {
  meetingsToday: document.getElementById("meetings-today"),
  meetingsNextWeek: document.getElementById("next-week-count"),
  unreadMessages: document.getElementById("unread-messages"),
  userName: document.getElementById("user-name"),
  dateText: document.getElementById("current-date-text"),
};

let debounceTimer = null;
const debounceFetch = () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => fetchAndUpdateStats(), 400);
};

export async function fetchAndUpdateStats() {
  try {
    const resp = await fetch("/api/v1/dashboard/stats", {
      credentials: "include",
    });

    if (!resp.ok) {
      console.warn(`fetch /api/v1/dashboard/stats returned ${resp.status}`);
      return;
    }

    const ct = resp.headers.get("content-type") || "";
    if (!ct.includes("application/json")) {
      console.warn("fetch /api/v1/dashboard/stats returned non-JSON response");
      return;
    }

    const json = await resp.json();
    if (!json || !json.success) return;

    const { meetingsToday, meetingsNextWeek, totalUnread } = json;

    if (EL.meetingsToday) EL.meetingsToday.textContent = meetingsToday;
    if (EL.meetingsNextWeek) EL.meetingsNextWeek.textContent = meetingsNextWeek;
    if (EL.unreadMessages) EL.unreadMessages.textContent = totalUnread;
  } catch (err) {
    console.error("Failed to fetch dashboard stats:", err);
  }
}

function formatDateDisplay() {
  try {
    const now = new Date();
    const opts = { weekday: "long", month: "long", day: "numeric" };
    if (EL.dateText)
      EL.dateText.textContent = now.toLocaleDateString(undefined, opts);
  } catch (e) {}
}

export async function initDashboardLive() {
  fetchAndUpdateStats();
  formatDateDisplay();
}

if (typeof window !== "undefined") {
  window.addEventListener("DOMContentLoaded", () => {
    initDashboardLive();
  });
}
