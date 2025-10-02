import express from "express";
const router = express.Router();
import ensureAuthenticated from "../../server/src/middleware/auth/ensureAuth.js";
import { redirectBasedOnRole } from "../../server/src/middleware/roleMiddleware.js";

// تطبيق middleware التوجيه بناءً على الدور على جميع المسارات
router.use(redirectBasedOnRole);

// Public routes
router.get("/", (req, res) => {
  if (req.isAuthenticated()) {
    const userRole = req.user.role || req.user.user_metadata?.role;

    if (userRole === "admin") {
      return res.redirect("/admin/dashboard");
    } else {
      return res.redirect("/home");
    }
  }

  res.render("pages/home", { title: "Junto - Home", user: req.user });
});

// الصفحة الرئيسية للمستخدم العادي
router.get("/home", ensureAuthenticated, (req, res) => {
  const userRole = req.user.role || req.user.user_metadata?.role;

  if (userRole === "admin") {
    return res.redirect("/admin/dashboard");
  }

  res.render("pages/home", {
    title: "Junto - الصفحة الرئيسية",
    user: req.user,
    isAuthenticated: true,
  });
});

// مسارات المصادقة
router.get("/auth/login", (req, res) => {
  res.render("pages/auth/login", { messages: req.flash() });
});

router.get("/auth/register", (req, res) => {
  res.render("pages/auth/register", { messages: req.flash() });
});

// مسارات الصفحات الجديدة
router.get("/auth/terms", (req, res) => {
  res.render("pages/auth/terms", {
    messages: req.flash(),
  });
});

router.get("/auth/privacy", (req, res) => {
  res.render("pages/auth/privacy", {
    messages: req.flash(),
  });
});

router.get("/auth/forgot-password", (req, res) => {
  res.render("pages/auth/forgot-password", {
    messages: req.flash(),
  });
});

// مسار لوحة التحكم
router.get("/dashboard", ensureAuthenticated, (req, res) => {
  const userRole = req.user.role || req.user.user_metadata?.role;

  if (userRole === "admin") {
    return res.redirect("/admin/dashboard");
  }

  return res.redirect("/home");
});

// مسارات الفريق
router.get("/team", ensureAuthenticated, (req, res) => {
  res.render("pages/team/workspace");
});

router.get("/team/schedule", ensureAuthenticated, (req, res) => {
  res.render("pages/team/schedule");
});

router.get("/team/files", ensureAuthenticated, (req, res) => {
  res.render("pages/team/files");
});

// مسارات الاجتماعات
router.get("/meeting/:id", ensureAuthenticated, (req, res) => {
  res.render("pages/meeting/room");
});

router.get("/quick-room", ensureAuthenticated, (req, res) => {
  res.render("pages/meeting/quick-room");
});

router.get("/whiteboard/:id", ensureAuthenticated, (req, res) => {
  res.render("pages/meeting/whiteboard");
});

// مسارات الملف الشخصي
router.get("/profile/settings", ensureAuthenticated, (req, res) => {
  res.render("pages/profile/settings", {
    user: req.user,
    messages: req.flash(),
  });
});

router.get("/profile/security", ensureAuthenticated, (req, res) => {
  res.render("pages/profile/security");
});

router.get("/profile/devices", ensureAuthenticated, (req, res) => {
  res.render("pages/profile/devices");
});

// Error pages
router.get("/404", (req, res) => {
  res.render("pages/errors/404");
});

export default router;
