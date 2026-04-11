// Lightweight admin socket helpers — uses socket initialized by admin-engine if present
(function () {
  function getSocket() {
    return (
      window.adminSocket ||
      (window._adminSocketInitialized ? window._adminSocket : null)
    );
  }

  // Subscribe to room-level updates for an admin panel (e.g., to monitor active rooms)
  function subscribeToRoom(roomId, handlers = {}) {
    try {
      const socket = getSocket();
      if (!socket) return null;
      // join a special admin-room channel by asking server via namespace event (best-effort)
      // many servers emit events to the room id directly
      if (typeof handlers.participantsUpdated === "function") {
        socket.on("participants-updated", (data) => {
          try {
            handlers.participantsUpdated(roomId, data);
          } catch (e) {}
        });
      }

      if (typeof handlers.meetingEnded === "function") {
        socket.on("meeting:ended_by_admin", (data) => {
          try {
            handlers.meetingEnded(data);
          } catch (e) {}
        });
      }

      if (typeof handlers.roomParticipants === "function") {
        socket.on("room-participants-update", (data) => {
          try {
            handlers.roomParticipants(roomId, data);
          } catch (e) {}
        });
      }

      return socket;
    } catch (e) {
      return null;
    }
  }

  // Allow admin UI to broadcast a simple admin intent via socket (best-effort)
  function emit(event, payload = {}) {
    try {
      const socket = getSocket();
      if (!socket) return false;
      socket.emit(event, payload);
      return true;
    } catch (e) {
      return false;
    }
  }

  window.adminSocketHelpers = {
    subscribeToRoom,
    emit,
  };
})();
