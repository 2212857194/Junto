import { getIo } from "../sockets/index.js";

// Broadcast helper used by controllers to emit socket events to a workspace
export function broadcastToWorkspace(workspaceId, event, payload) {
  try {
    const io = getIo();
    if (!io) {
      console.warn("socketEmitter: io instance not available yet");
      return false;
    }
    // emit to room matching workspaceId
    io.to(`workspace:${workspaceId}`).emit(event, payload);
    return true;
  } catch (e) {
    console.error("socketEmitter.broadcastToWorkspace error:", e);
    return false;
  }
}

export default { broadcastToWorkspace };

export function broadcastToRoom(roomId, event, payload) {
  try {
    const io = getIo();
    if (!io) {
      console.warn("socketEmitter: io instance not available yet");
      return false;
    }
    // emit to a room-specific channel; listeners should join `room:${roomId}`
    io.to(`room:${roomId}`).emit(event, payload);
    return true;
  } catch (e) {
    console.error("socketEmitter.broadcastToRoom error:", e);
    return false;
  }
}
