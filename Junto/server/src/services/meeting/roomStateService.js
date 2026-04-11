// server/src/services/meeting/roomStateService.js
// Minimal room-state helper used by sockets/tests. Returns basic shape.

const RoomStateService = {
  async getRoomMediaState(roomId) {
    // In a full implementation, fetch participants / last_media_state
    return { participants: [], last_media_state: {} };
  },
};

export default RoomStateService;
