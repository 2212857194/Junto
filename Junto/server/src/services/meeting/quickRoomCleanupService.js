// server/src/services/meeting/quickRoomCleanupService.js
// Minimal stubbed service so app can start even if the real implementation is missing.

const DEFAULT_INTERVAL_MS = 1000 * 60 * 5; // 5 minutes

let _interval = null;

const quickRoomCleanupService = {
  start() {
    if (_interval) return;
    console.log("quickRoomCleanupService: starting (stub)");
    _interval = setInterval(() => {
      // noop: in a full implementation we would find stale rooms and clean them up
      console.debug("quickRoomCleanupService: tick (noop)");
    }, DEFAULT_INTERVAL_MS);
  },
  stop() {
    if (_interval) {
      clearInterval(_interval);
      _interval = null;
    }
    console.log("quickRoomCleanupService: stopped");
  },
};

export default quickRoomCleanupService;
