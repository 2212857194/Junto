// server/src/middleware/auth/authMiddleware.js
import jwt from "jsonwebtoken";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";

export const authenticateToken = async (req, res, next) => {
  try {
    // If a previous middleware (e.g. session-based auth) already set req.user,
    // allow that through instead of forcing JWT-based auth.
    if (req.user && req.user.id) {
      return next();
    }
    // Use local JWT-only authentication for all requests handled by dashboard
    const token = req.cookies["auth_token"];

    if (!token) {
      if (req.accepts("html")) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("login_required")
            : "يرجى تسجيل الدخول للوصول لهذه الصفحة.";
        req.flash("error", msg);
        if (req.originalUrl !== "/auth/login") {
          req.session.returnTo = req.originalUrl;
        }
        return res.redirect("/auth/login");
      }

      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "secret");
      const u = await AuthUsersRepository.findById(decoded.id);
      if (!u) throw new Error("User not found");

      req.user = {
        id: u.id,
        email: u.email,
        name: u.name,
        user_metadata: u.raw_user_meta_data || {},
      };

      return next();
    } catch (e) {
      console.error("Local token verify error:", e.message);
      if (req.accepts("html")) {
        req.flash(
          "error",
          res && typeof res.__ === "function"
            ? res.__("unexpected_auth_error")
            : "حدث خطأ غير متوقع في المصادقة."
        );
        return res.redirect("/auth/login");
      }

      return res.status(401).json({ error: "Invalid token" });
    }
  } catch (error) {
    console.error("Authentication error:", error);
    if (req.accepts("html")) {
      return res
        .status(500)
        .render("pages/errors/500", { user: req.user, message: error.message });
    }
    return res.status(500).json({ error: "Authentication error" });
  }
};

export default authenticateToken;
