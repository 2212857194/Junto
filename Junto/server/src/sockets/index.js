// server/src/sockets/index.js
import { Server } from "socket.io";
import chatHandlers from "./chatHandlers.js";
import meetingHandlers from "./meetingHandlers.js";
import workspaceHandlers from "./workspaceHandlers.js";

// Expose a getter for the io instance so routes can broadcast events
let _io = null;
export function getIo() {
  return _io;
}

export default function initializeSocketIO(server) {
  const io = new Server(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
      credentials: true,
    },
    allowEIO3: false,
    pingTimeout: 120000,
    pingInterval: 30000,
  });

  // store instance for other modules to use
  _io = io;

  // Attach handlers that register their own connection listeners
  try {
    chatHandlers(io);
  } catch (e) {
    console.warn("Failed to register chatHandlers:", e?.message || e);
  }

  try {
    translationHandlers(io);
  } catch (e) {}

  try {
    transcriptionHandlers(io);
  } catch (e) {}

  try {
    aiHandlers(io);
  } catch (e) {}

  try {
    meetingHandlers(io);
  } catch (e) {
    console.warn("Failed to register meetingHandlers:", e?.message || e);
  }

  // workspaceHandlers is designed to be called per-connection
  io.on("connection", (socket) => {
    try {
      workspaceHandlers(io, socket);
    } catch (e) {
      console.warn("workspaceHandlers failed on connection:", e?.message || e);
    }
  });

  return io;
}
