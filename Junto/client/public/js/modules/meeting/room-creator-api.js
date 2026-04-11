// client/public/js/modules/meeting/room-creator-api.js
// Lightweight initializer for the create-room page. Handles UI interactions & form submit.

export function initializeRoomCreator() {
  try {
    const form = document.getElementById("createRoomForm");
    const attendeeInput = document.getElementById("attendeeSearch");
    const attendeesContainer = document.getElementById("attendeesInput");
    const csvUpload = document.getElementById("csvUpload");

    if (!form) return;

    // Manage simple attendee tags
    const attendees = new Set();

    function renderAttendees() {
      attendeesContainer.innerHTML = "";
      attendees.forEach((email) => {
        const el = document.createElement("span");
        el.className = "attendee-tag";
        el.textContent = email;
        attendeesContainer.appendChild(el);
      });
    }

    function addAttendee(email) {
      if (!email) return;
      const e = String(email).trim();
      if (!e) return;
      attendees.add(e);
      renderAttendees();
    }

    if (attendeeInput) {
      attendeeInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          addAttendee(attendeeInput.value);
          attendeeInput.value = "";
        }
      });
    }

    if (csvUpload) {
      csvUpload.addEventListener("change", (ev) => {
        const f = ev.target.files && ev.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = (e) => {
          const txt = e.target.result || "";
          const emails = txt
            .split(/\r?\n|,|;/)
            .map((s) => s.trim())
            .filter(Boolean);
          emails.forEach(addAttendee);
        };
        reader.readAsText(f);
      });
    }

    // Form submission
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const formData = new FormData(form);
      // Add attendees as CSV if present
      if (attendees.size > 0) {
        formData.set("invited_emails", Array.from(attendees).join(","));
      }

      const body = {};
      for (const [k, v] of formData.entries()) body[k] = v;

      try {
        const res = await fetch("/api/rooms/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(body),
        });

        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          alert(`Failed to create room: ${json.error || res.statusText}`);
          return;
        }

        const json = await res.json();
        if (json && json.redirectUrl) {
          window.location.href = json.redirectUrl;
          return;
        }

        if (json.room && json.room.room_id) {
          window.location.href = `/room/${json.room.room_id}`;
          return;
        }

        alert("Room created but no redirect info returned.");
      } catch (err) {
        console.error("Create room failed:", err);
        alert("Error creating room: " + (err.message || err));
      }
    });

    // Expose a destroy helper in case SPA wants to unmount
    const destroy = () => {
      try {
        form.removeEventListener("submit", () => {});
      } catch (e) {}
    };

    // set a global for compatibility
    window.roomManager = { destroy };
  } catch (e) {
    console.warn("Failed to initialize room creator:", e);
  }
}

export function destroyRoomCreator() {
  if (window.roomManager && typeof window.roomManager.destroy === "function")
    window.roomManager.destroy();
}

export default { initializeRoomCreator, destroyRoomCreator };
