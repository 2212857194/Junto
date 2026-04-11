import AuthUsersRepository from "../infra/drizzle/repositories/AuthUsersRepository.js";
import UserProfileRepository from "../infra/drizzle/repositories/UserProfileRepository.js";

function safeParseJwt(token) {
  try {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const payload = Buffer.from(parts[1], "base64").toString("utf8");
    return JSON.parse(payload);
  } catch (e) {
    return null;
  }
}

/**
 * Resolve a user from a JWT-like token using only local DB (drizzle repositories).
 * Attempts to decode the token payload and find a matching user by id (sub) or email.
 * Returns { user, profile } or null.
 */
async function resolveUserFromToken(token) {
  try {
    const payload = safeParseJwt(token);
    if (!payload) return null;

    const userId = payload.sub || payload.user_id || payload.uid || null;
    const email = payload.email || (payload.user && payload.user.email) || null;

    if (userId) {
      const user = await AuthUsersRepository.findById(userId);
      if (user) {
        const profile = await UserProfileRepository.findByUserId(user.id);
        return { user, profile, payload };
      }
    }

    if (email) {
      const user = await AuthUsersRepository.findByEmail(email);
      if (user) {
        const profile = await UserProfileRepository.findByUserId(user.id);
        return { user, profile, payload };
      }
    }

    // Nothing found
    return null;
  } catch (e) {
    console.warn("authService: resolveUserFromToken failed:", e.message || e);
    return null;
  }
}

export { resolveUserFromToken, safeParseJwt };
