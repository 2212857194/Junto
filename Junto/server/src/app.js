// app.js
import express from "express";
import path from "path";
import cookieParser from "cookie-parser";
import session from "express-session";
import flash from "connect-flash";
import { fileURLToPath } from "url";
import { dirname } from "path";
import languageMiddleware from "./middleware/language.js";
import loadAppSettings from "./middleware/settingsMiddleware.js";
import "dotenv/config";
import cors from "cors";
import allRoutes from "./routes/index.js";
import frontendRoutes from "../../client/routes/frontend-routes.js";
import quickRoomCleanupService from "./services/meeting/quickRoomCleanupService.js";
import jwt from "jsonwebtoken";
import AuthUsersRepository from "./infra/drizzle/repositories/AuthUsersRepository.js";
import InvitationAccessService from "./services/meeting/invitationAccessService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();

// Expose application name to all EJS templates and set sensible defaults
app.locals.appName = process.env.APP_NAME || process.env.APP_URL || "Junto";
app.use((req, res, next) => {
  // Make available in templates rendered via res.render
  res.locals.appName = app.locals.appName;
  // also expose baseUrl for templates
  res.locals.baseUrl = process.env.BASE_URL || process.env.APP_URL || "/";
  next();
});

// --- Middleware الأساسي ---
app.use(cookieParser(process.env.SESSION_SECRET));
// Ensure raw body handling for Socket.IO polling endpoints to avoid JSON body parser errors
app.use("/socket.io", express.raw({ type: "*/*", limit: "2mb" }));
// Increase default JSON/urlencoded body size to allow image uploads (whiteboard PNGs)
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: false, limit: "10mb" }));

// تشغيل خدمة تنظيف الغرف السريعة
if (process.env.NODE_ENV !== "test") {
  quickRoomCleanupService.start();
  console.log("✅ تم تفعيل خدمة تنظيف الغرف السريعة");
}

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 60 * 60 * 24 * 7, // أسبوع
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    },
    name: "meeting.sid",
  }),
);

app.use(flash());

app.use(
  cors({
    origin: "http://localhost:3000",
    credentials: true,
  }),
);

app.use("/api/v1/calendar/google/auth", (req, res, next) => {
  res.header("Access-Control-Allow-Origin", "http://localhost:3000");
  res.header("Access-Control-Allow-Credentials", "true");
  next();
});

// --- إعدادات العرض والملفات الثابتة ---
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "../../client/views"));
app.use(express.static(path.join(__dirname, "../../client/public")));
app.use(
  "/assets/uploads",
  express.static(path.join(__dirname, "../../client/public/assets/uploads")),
);

// --- Middleware للمصادقة ---
app.use(async (req, res, next) => {
  req.user = null;
  req.isAuthenticated = () => !!req.user;
  res.locals.isAuthenticated = false;
  res.locals.user = null;

  try {
    // Prefer durable server session if present (session_id cookie)
    const sessionId = req.cookies["session_id"];
    if (sessionId) {
      try {
        const SessionsRepository = (
          await import("./infra/drizzle/repositories/SessionsRepository.js")
        ).default;
        const s = await SessionsRepository.findById(sessionId);
        if (s && (!s.expires_at || new Date(s.expires_at) > new Date())) {
          req.session = req.session || {};
          req.session.user = { ...s.data, isAuthenticated: true };
          req.session.sessionId = s.id;
          req.session._serverSessionLoaded = true;
          req.user = {
            id: s.data.id,
            email: s.data.email,
            name: s.data.name,
            user_metadata: s.data.user_metadata || {},
            type: "authenticated",
          };
          res.locals.isAuthenticated = true;
          res.locals.user = req.user;
        }
      } catch (err) {
        console.error(
          "Error loading server session (session_id):",
          err.message || err,
        );
      }
    }

    // Prefer local JWT cookie (auth_token) for session identity
    const localToken = req.cookies["auth_token"];
    if (!req.user && localToken) {
      try {
        const decoded = jwt.verify(
          localToken,
          process.env.JWT_SECRET || "secret",
        );
        const u = await AuthUsersRepository.findById(decoded.id);
        if (u) {
          req.user = {
            id: u.id,
            email: u.email,
            name: u.name,
            user_metadata: u.raw_user_meta_data || {},
          };
          res.locals.isAuthenticated = true;
          res.locals.user = req.user;
        } else {
          // token valid but user does not exist - clear stale cookie
          try {
            res.clearCookie("auth_token");
            console.error(
              "Local token verify error: User not found - cleared auth_token cookie",
            );
          } catch (e) {
            console.error("Local token verify error: User not found");
          }
        }
      } catch (err) {
        console.error("Local auth verify error (app middleware):", err.message);
        // silently continue without user set
      }
    }

    // If still not authenticated, check server express-session user (e.g., set after OAuth callback)
    if (
      !req.user &&
      req.session &&
      req.session.user &&
      req.session.user.isAuthenticated
    ) {
      try {
        const s = req.session.user;
        let user_metadata = s.user_metadata || {};
        if (typeof user_metadata === "string") {
          try {
            user_metadata = JSON.parse(user_metadata);
          } catch (e) {
            user_metadata = {};
          }
        }
        req.user = {
          id: s.id,
          email: s.email,
          name: s.name,
          user_metadata,
          type: "authenticated",
        };
        res.locals.isAuthenticated = true;
        res.locals.user = req.user;
      } catch (e) {
        console.warn(
          "Warning: failed to initialize user from session:",
          e.message,
        );
      }
    }

    return next();
  } catch (err) {
    console.error("App middleware auth error:", err);
    return next();
  }
});

app.use((req, res, next) => {
  res.locals.user = req.user
    ? {
        id: req.user.id,
        name:
          req.user.name ||
          req.user.user_metadata?.full_name ||
          req.user.email?.split("@")[0] ||
          "مستخدم",
        email: req.user.email,
        avatar: req.user.user_metadata?.avatar_url,
        isAuthenticated: true,
        type: "authenticated",
        user_id: req.user.id,
        userEmail: req.user.email,
      }
    : {
        id: req.session?.guestSessionId || `guest-${Date.now()}`,
        name: req.session?.guestName || "ضيف",
        isAuthenticated: false,
        type: "guest",
      };

  next();
});

// في middleware المصادقة، إضافة دعم للمستخدمين المؤقتين
app.use(async (req, res, next) => {
  // Only add invitation/guest support without overwriting an already-authenticated user
  try {
    req.isAuthenticated = () => !!req.user;
    res.locals.isAuthenticated = res.locals.isAuthenticated || false;
    res.locals.user = res.locals.user || req.user || null;

    // Invitation session support
    if (!req.user && req.session?.inviteSessionId) {
      const validation =
        await InvitationAccessService.validateInvitationSession(
          req.session.inviteSessionId,
        );

      if (validation && validation.valid) {
        req.user = {
          id: validation.user.id,
          email: validation.user.email,
          name: validation.user.name,
          type: "invited",
          isAuthenticated: false,
          isTemporary: validation.user.isTemporary,
        };
        res.locals.user = req.user;
        res.locals.isAuthenticated = false;
      }
    }

    // Guest session support
    if (!req.user && req.session?.guestSessionId) {
      req.user = {
        id: req.session.guestSessionId,
        name: req.session.guestName || "ضيف",
        type: "guest",
        isGuest: true,
        isAuthenticated: false,
      };
      res.locals.user = req.user;
      res.locals.isAuthenticated = false;
    }
  } catch (error) {
    console.error("❌ خطأ في invitation/guest middleware:", error.message);
  }

  next();
});
// تحميل إعدادات التطبيق (system defaults + user settings) ووضعها في res.locals.appSettings
app.use(loadAppSettings);

// Language middleware must run after loadAppSettings so it can read DB-provided settings
app.use(languageMiddleware);

app.get("/__test_workspace_upcoming", (req, res) => {
  res.status(200).send("test-ok");
});

// Temporary debug route to inspect cookies and current user (do NOT deploy to production)
app.get("/__debug_session", (req, res) => {
  try {
    res.json({
      cookies: req.cookies || {},
      headers_cookie: req.headers.cookie || null,
      user: req.user || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ✅ استخدام جميع الروترات من ملف واحد
app.use(allRoutes);

// ✅ مسار current-user
app.get("/api/auth/current-user", async (req, res) => {
  try {
    console.debug("[debug/current-user] cookies:", req.cookies || {});
    console.debug(
      "[debug/current-user] headers.cookie:",
      req.headers.cookie || null,
    );
    console.debug("[debug/current-user] req.user:", !!req.user);

    // Prefer explicitly-set session user (set after OAuth callback)
    if (req.session && req.session.user && req.session.user.isAuthenticated) {
      const s = req.session.user;
      return res.json({
        id: s.id,
        name: s.name || s.email?.split("@")[0] || "مستخدم",
        email: s.email,
        type: "authenticated",
        isGuest: false,
        isAuthenticated: true,
        avatar: s.avatar || null,
      });
    }

    if (req.user) {
      res.json({
        id: req.user.id,
        name:
          req.user.name ||
          req.user.user_metadata?.full_name ||
          req.user.email?.split("@")[0] ||
          "مستخدم",
        email: req.user.email,
        type: req.user.type || "authenticated",
        isGuest: req.user.type === "guest",
        avatar: req.user.user_metadata?.avatar_url,
      });
    } else if (req.session?.guestSessionId) {
      res.json({
        id: req.session.guestSessionId,
        name: req.session.guestName || "ضيف",
        type: "guest",
        isGuest: true,
      });
    } else {
      res.status(200).json({
        id: null,
        name: "ضيف",
        type: "guest",
        isGuest: true,
        isAuthenticated: false,
      });
    }
  } catch (error) {
    console.error("❌ Error in /api/auth/current-user:", error);
    res.status(500).json({
      error: "خطأ في الخادم",
      message: error.message,
    });
  }
});

// ✅ مسارات الواجهة الأمامية
app.use("/", frontendRoutes);

// Global express error handler — ensure unexpected route-level errors are logged and do not crash the process
app.use((err, req, res, next) => {
  console.error("Unhandled express error:", err && (err.stack || err));
  try {
    if (!res.headersSent) {
      res.status(500).send("Internal server error");
    } else {
      next(err);
    }
  } catch (e) {
    console.error("Error while handling express error:", e && (e.stack || e));
  }
});

export default app;
