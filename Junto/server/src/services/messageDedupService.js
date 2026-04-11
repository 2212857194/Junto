const recentMap = new Map();
const DEFAULT_TTL_MS = 60 * 1000; // keep entries for 60s

export function setRecent(clientTempId, message) {
  if (!clientTempId) return;
  // store message and timestamp
  recentMap.set(clientTempId, { message, ts: Date.now() });
  // schedule cleanup
  setTimeout(() => {
    const entry = recentMap.get(clientTempId);
    if (entry && Date.now() - entry.ts >= DEFAULT_TTL_MS) {
      recentMap.delete(clientTempId);
    }
  }, DEFAULT_TTL_MS + 1000);
}

export function getRecent(clientTempId) {
  const entry = recentMap.get(clientTempId);
  if (!entry) return null;
  return entry.message || null;
}

export function hasRecent(clientTempId) {
  return recentMap.has(clientTempId);
}

export default { setRecent, getRecent, hasRecent };
