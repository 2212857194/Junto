import express from "express";
import requireAuth from "../middleware/auth/requireAuth.js";

const router = express.Router();
import calendarController from "../controllers/calendarController.js";

// تطبيق المصادقة على جميع routes
router.use(requireAuth);

// 🔥 مسار عرض صفحة التقويم
router.get("/", calendarController.getCalendarPage.bind(calendarController));

// مسار جلب الأحداث
router.get("/events", calendarController.getEvents.bind(calendarController));

// مسار إنشاء حدث
router.post("/events", calendarController.createEvent.bind(calendarController));

// مسار تحديث حدث (personal events)
router.put(
  "/events/:id",
  calendarController.updateEvent.bind(calendarController),
);

// مسار حذف حدث (personal events)
router.delete(
  "/events/:id",
  calendarController.deleteEvent.bind(calendarController),
);

// 🔥 مسارات Google OAuth
router.get(
  "/google/auth",
  calendarController.googleAuth.bind(calendarController),
);
router.get(
  "/google/callback",
  calendarController.googleCallback.bind(calendarController),
);

// Check integration status
router.get(
  "/integration-status",
  calendarController.getIntegrationStatusRoute.bind(calendarController),
);

router.get("/workspaces", (req, res) => {
  import("../controllers/workspacesController.js")
    .then((module) => module.default.getUserWorkspaces(req, res))
    .catch((error) => {
      console.error("Error loading workspaces controller:", error);
      const msg =
        res && typeof res.__ === "function"
          ? res.__("internal_server_error")
          : "Internal server error";
      if (req.accepts("html")) {
        return res
          .status(500)
          .render("pages/errors/500", { user: req.user, message: msg });
      }
      return res.status(500).json({ error: msg });
    });
});

export default router;
