// server/src/middleware/roleMiddleware.js

import AdminUsersRepository from "../infra/drizzle/repositories/AdminUsersRepository.js";

// Helper: robust admin detection that checks several possible places
const isUserAdmin = async (user) => {
  if (!user) return false;

  // 1. Check user_metadata first
  if (user.user_metadata && user.user_metadata.role === "admin") {
    return true;
  }

  // 2. Check raw_user_meta_data
  if (user.raw_user_meta_data && user.raw_user_meta_data.role === "admin") {
    return true;
  }

  // 3. Check app_metadata (for Supabase specific)
  if (user.app_metadata && user.app_metadata.role === "admin") {
    return true;
  }

  // 4. Check extensions.admin_users table directly (via repository)
  try {
    if (user.id) {
      const admins = await AdminUsersRepository.findByUserId(user.id);
      if (admins && admins.length > 0) return true;
    }
  } catch (dbErr) {}

  // 5. Check for super admin flags
  if (user.is_super_admin === true) {
    return true;
  }
  return false;
};

const redirectBasedOnRole = async (req, res, next) => {
  if (
    req.path.startsWith("/auth/") ||
    req.path.startsWith("/css/") ||
    req.path.startsWith("/js/") ||
    req.path.startsWith("/assets/")
  ) {
    return next();
  }

  if (!req.user) {
    return next();
  }

  // only allow admin-dashboard paths here; /admin is deprecated
  if (req.path.startsWith("/admin-dashboard")) {
    return next();
  }

  if (req.path === "/profile" || req.path.startsWith("/room/")) {
    return next();
  }

  try {
    const isAdmin = await isUserAdmin(req.user);

    if (isAdmin) {
      if (req.path === "/" || req.path === "/dashboard") {
        return res.redirect("/admin-dashboard");
      }
    } else {
      if (req.path === "/" || req.path === "/dashboard") {
        return res.redirect("/user-dashboard");
      }
    }
  } catch (error) {}

  next();
};

const ensureAdmin = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).redirect("/401");
  }

  const isAdmin = await isUserAdmin(req.user);

  if (isAdmin) {
    return next();
  } else {
    req.flash(
      "error",
      res && typeof res.__ === "function"
        ? res.__("access_denied_page")
        : "ليس لديك صلاحية الوصول لهذه الصفحة."
    );
    return res.redirect("/403");
  }
};

export { redirectBasedOnRole, ensureAdmin, isUserAdmin };
