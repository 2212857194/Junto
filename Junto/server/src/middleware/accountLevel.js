import AuthUsersRepository from "../infra/drizzle/repositories/AuthUsersRepository.js";

const LEVELS = ["guest", "registered", "verified_email", "trusted"];

function compareLevels(userLevel, requiredLevel) {
  const u = LEVELS.indexOf(userLevel || "registered");
  const r = LEVELS.indexOf(requiredLevel);
  if (u === -1) return false;
  return u >= r;
}

async function resolveAccountLevel(req) {
  // Unauthenticated user
  if (!req.user) return "guest";

  // Try local DB first
  try {
    const local = await AuthUsersRepository.findById(req.user.id);
    if (local && local.account_level) return local.account_level;
  } catch (e) {
    // ignore and fallback
  }

  // Fallback to Supabase user flags
  const u = req.user;
  if (u.email_confirmed_at || u.confirmed_at) return "verified_email";
  if (u.email) return "registered";
  return "guest";
}

export function requireAccountLevel(requiredLevel) {
  return async (req, res, next) => {
    try {
      const userLevel = await resolveAccountLevel(req);
      if (compareLevels(userLevel, requiredLevel)) return next();

      // Not enough privileges
      const message = "email_verification_required";

      if (req.accepts("html")) {
        req.flash(
          "info",
          "This action requires a verified email address. Please verify to continue."
        );
        return res.redirect("/user-dashboard/settings?verify=true");
      }

      return res.status(403).json({ success: false, error: message });
    } catch (err) {
      console.error("[requireAccountLevel] Error:", err.message);
      return res.status(500).json({ success: false, error: "internal_error" });
    }
  };
}

// Conditional middleware for creating workspaces that are private
export function requireVerifiedForPrivateWorkspace() {
  const middleware = requireAccountLevel("verified_email");
  return async (req, res, next) => {
    try {
      const privacy =
        req.body?.privacy_setting ||
        req.body?.access_mode ||
        req.body?.privacy ||
        "private";
      if (
        String(privacy).toLowerCase() === "private" ||
        String(privacy).toLowerCase() === "password_protected"
      ) {
        return middleware(req, res, next);
      }
      return next();
    } catch (err) {
      console.error("[requireVerifiedForPrivateWorkspace] Error:", err.message);
      return res.status(500).json({ success: false, error: "internal_error" });
    }
  };
}

export default { requireAccountLevel, requireVerifiedForPrivateWorkspace };
