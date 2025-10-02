import express from "express";
const router = express.Router();
import { ensureAdmin } from "../middleware/roleMiddleware.js";
import ensureAuthenticated from "../middleware/auth/ensureAuth.js";

// مسارات خاصة بالمسؤولين فقط
router.get("/dashboard", ensureAuthenticated, ensureAdmin, (req, res) => {
  res.render("pages/admin/dashboard", {
    user: req.user,
    title: "لوحة التحكم - الأدمن",
  });
});

// إضافة مسارات إضافية للأدمن إذا لزم الأمر
router.get("/users", ensureAuthenticated, ensureAdmin, (req, res) => {
  res.render("pages/admin/users", {
    user: req.user,
    title: "إدارة المستخدمين",
  });
});

export default router;
