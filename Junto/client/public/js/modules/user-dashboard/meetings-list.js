import { t } from "../helpers.js";

export async function initMeetingsList(
  container,
  options = { showUpcoming: true, showPast: true },
) {
  const cfg = { showUpcoming: true, showPast: true, ...options };

  const upcomingContainer = container.querySelector("#upcoming-meetings-list");
  const pastContainer = container.querySelector("#past-meetings-list");
  const loadingEl = container.querySelector("#meetings-loading");

  function renderCard(meeting) {
    const start = meeting.scheduled_start_time
      ? new Date(meeting.scheduled_start_time).toLocaleString()
      : "—";
    const meetingUrl = meeting.meeting_url || meeting.join_url || "#";
    const meetingId = meeting.meeting_id || meeting.room_id || "—";
    const passcode = meeting.passcode || meeting.password || "—";
    const workspaceName = meeting.workspace ? meeting.workspace.name : null;

    const workspaceTag = workspaceName
      ? `<span class="meeting-badge" title="Workspace: ${workspaceName}">${workspaceName}</span>`
      : "";

    return `
      <div class="meeting-card glass">
        <div class="meeting-card-left">
          <h4 class="meeting-title">${
            meeting.title ||
            meeting.room_name ||
            t("user_dashboard.meetings_list.meeting", "Meeting")
          } ${workspaceTag}</h4>
          <div class="meeting-meta">${start} • ${
            meeting.participant_count || 0
          } ${t("user_dashboard.meetings_list.participants", "participants")}</div>
          <div class="meeting-room-details">
            <a href="${meetingUrl}" target="_blank" rel="noopener" class="meeting-link">${t(
              "user_dashboard.meetings_list.join_link",
              "Join Link",
            )}</a>
            <div class="meeting-ids">${t(
              "user_dashboard.meetings_list.id_label",
              "ID:",
            )} <strong>${meetingId}</strong> &nbsp; ${t(
              "user_dashboard.meetings_list.passcode_label",
              "Passcode:",
            )} <strong>${passcode}</strong></div>
          </div>
        </div>
        <div class="meeting-card-right">
          <button class="btn btn-sm btn-primary join-meeting-btn" data-room-id="${
            meeting.room_id
          }">${t("user_dashboard.meetings_list.join_button", "Join")}</button>
        </div>
      </div>
    `;
  }

  function renderEmpty(
    msg = t("user_dashboard.meetings_list.no_meetings", "No meetings"),
  ) {
    return `<div class="empty-state">${msg}</div>`;
  }

  async function fetchAndRender() {
    try {
      if (loadingEl) loadingEl.style.display = "block";
      const res = await fetch("/api/v1/meetings/user", {
        credentials: "include",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const upcoming = data.upcoming || [];
      const past = data.past || [];

      if (cfg.showUpcoming && upcomingContainer) {
        upcomingContainer.innerHTML = upcoming.length
          ? upcoming.map(renderCard).join("")
          : renderEmpty(
              t(
                "user_dashboard.meetings_list.no_upcoming",
                "No upcoming meetings",
              ),
            );
      }

      if (cfg.showPast && pastContainer) {
        pastContainer.innerHTML = past.length
          ? past.map(renderCard).join("")
          : renderEmpty(
              t("user_dashboard.meetings_list.no_past", "No past meetings"),
            );
      }

      // attach join listeners
      container.querySelectorAll(".join-meeting-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          const roomId = btn.dataset.roomId;
          if (
            window.workspaceDashboard &&
            typeof window.workspaceDashboard.joinMeeting === "function"
          ) {
            window.workspaceDashboard.joinMeeting(roomId);
          } else if (roomId) {
            window.location.href = `/room/${roomId}`;
          }
        });
      });
    } catch (err) {
      console.error("Failed to fetch aggregated meetings:", err);
      if (upcomingContainer)
        upcomingContainer.innerHTML = renderEmpty(
          t(
            "user_dashboard.meetings_list.failed_load",
            "Failed to load meetings",
          ),
        );
      if (pastContainer)
        pastContainer.innerHTML = renderEmpty(
          t(
            "user_dashboard.meetings_list.failed_load",
            "Failed to load meetings",
          ),
        );
    } finally {
      if (loadingEl) loadingEl.style.display = "none";
    }
  }

  // initial render placeholders
  if (cfg.showUpcoming && upcomingContainer)
    upcomingContainer.innerHTML = `<div class="empty-state">${t(
      "user_dashboard.meetings_list.loading_upcoming",
      "Loading upcoming meetings...",
    )}</div>`;
  if (cfg.showPast && pastContainer)
    pastContainer.innerHTML = `<div class="empty-state">${t(
      "user_dashboard.meetings_list.loading_past",
      "Loading past meetings...",
    )}</div>`;

  fetchAndRender();

  // Optionally poll every 60s to keep lists fresh
  // const interval = setInterval(fetchAndRender, 60000);
  // return () => clearInterval(interval);
}

export default { initMeetingsList };
