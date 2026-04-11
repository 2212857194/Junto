import requireAuth from "./auth/requireAuth.js";
import AdminUsersRepository from "../infra/drizzle/repositories/AdminUsersRepository.js";

// Middleware to enforce admin-only access for API routes
export async function ensureAdmin(req, res, next) {
  try {
    // run authentication first
    await requireAuth(req, res, () => {});
  } catch (e) {
    // requireAuth will handle responses
  }

  if (!req.user || !req.user.id) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const admins = await AdminUsersRepository.findByUserId(req.user.id);
  if (!admins || admins.length === 0) {
    return res
      .status(403)
      .json({ success: false, message: "Admin access required" });
  }

  // attach admin meta
  req.admin = admins[0];
  return next();
}

export default { ensureAdmin };
