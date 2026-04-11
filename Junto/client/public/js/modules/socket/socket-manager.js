export async function initializeGlobalSocket() {
  // no-op for environments without a central socket manager
  return Promise.resolve();
}

export function getSocketManager() {
  // return a minimal manager that allows .initializeSocket() to be called
  return {
    async initializeSocket(auth) {
      // If socket.io client is available, initialize with auth when possible
      if (typeof io !== "undefined") {
        try {
          const opts = {
            // prefer polling transport to avoid WebSocket handshake failures behind proxies
            transports: ["polling"],
            upgrade: false,
          };

          if (auth && auth.token) {
            opts.auth = { token: auth.token };
          }

          return io(opts);
        } catch (e) {
          // fallthrough to default io() below
        }
        try {
          // final fallback
          return io({ transports: ["polling"], upgrade: false });
        } catch (e) {
          return null;
        }
      }
      return null;
    },
  };
}

// Backwards-compatible window exports for legacy scripts
window.initializeGlobalSocket = initializeGlobalSocket;
window.getSocketManager = getSocketManager;
window.SocketManager = {
  initialize: initializeGlobalSocket,
  get: getSocketManager,
};
