// server/src/routes/personal-room.js
import express from "express";
import { personalRoomController } from "../controllers/personalRoomController.js";
import { authenticateToken } from "../middleware/auth/authMiddleware.js";

// Inline guest-or-auth middleware: supports guestName (body/query) or authenticated users
const guestOrAuth = (req, res, next) => {
  try {
    if (req.body?.guestName || req.query?.guestName) {
      req.isGuest = true;
      req.guestName = req.body?.guestName || req.query?.guestName;
      console.log("[guestOrAuth] Guest join requested:", req.guestName);
      return next();
    }

    // Allow if already authenticated
    if (req.user && req.user.id) return next();

    // If unauthenticated, respond with JSON 401 for API calls or redirect for HTML
    const isApi =
      (req.originalUrl || "").startsWith("/api/") ||
      req.xhr ||
      (req.get && (req.get("accept") || "").includes("application/json"));
    if (isApi)
      return res.status(401).json({
        success: false,
        error: "Authentication required or provide guestName",
      });
    req.flash && req.flash("error", "يرجى تسجيل الدخول أو تقديم اسم ضيف");
    return res.redirect("/auth/login");
  } catch (e) {
    console.error("[guestOrAuth] middleware error:", e && (e.message || e));
    return res.status(500).json({ success: false, error: "Middleware error" });
  }
};
import {
  getPersonalRoomContent,
  toggleRoomActivity,
  getPersonalRoomData,
} from "../controllers/personalRoomController.js";

const router = express.Router();

// 📍 مسار الانضمام إلى الغرفة الشخصية
router.post(
  "/personal-room/join",
  guestOrAuth,
  personalRoomController.joinPersonalRoom
);

// ✅ جميع مسارات API تتطلب المصادقة
router.use(authenticateToken);

// 📍 مسارات بيانات الغرفة الشخصية
router.get("/personal-room", personalRoomController.getPersonalRoom);
router.get("/personal-room/status", personalRoomController.getRoomStatus);
router.get("/personal-room/data", personalRoomController.getPersonalRoom);
// Allow explicit creation endpoint used by client fallbacks
router.post("/personal-room/create", personalRoomController.createOrGetRoom);

// 📍 مسارات إعدادات الغرفة الشخصية
router.put(
  "/personal-room/settings",
  personalRoomController.updateRoomSettings
);

// ✅ ADD THIS MISSING ROUTE - FIX FOR 404 ERROR
router.put(
  "/personal-room/update-setting",
  personalRoomController.updateSingleSetting
);

// 📍 مسارات التحقق والأمان
router.post(
  "/personal-room/verify-password",
  personalRoomController.verifyRoomPassword
);

// 📍 مسارات إدارة حالة الغرفة والمشاركين
router.put(
  "/personal-room/activity",
  personalRoomController.updateRoomActivity
);
router.put(
  "/personal-room/participant-count",
  personalRoomController.updateParticipantCount
);

// 📍 مسار إنشاء دعوة للغرفة الشخصية
router.post(
  "/personal-room/invitation",
  personalRoomController.createInvitation
);

// 📍 مسار الحصول على إحصائيات الغرفة
router.get("/personal-room/stats", personalRoomController.getRoomStats);

// ✅ Also add routes for the exported functions
router.get("/personal-room/content", getPersonalRoomContent);
router.post("/personal-room/toggle-activity", toggleRoomActivity);
router.get("/personal-room/full-data", getPersonalRoomData);

export default router;
