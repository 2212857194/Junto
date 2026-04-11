import SessionsRepository from "../../infra/drizzle/repositories/SessionsRepository.js";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import jwt from "jsonwebtoken";

const isApiRequest = (req) =>
  (req.originalUrl && req.originalUrl.includes("/api/")) ||
  req.xhr ||
  (req.headers.accept || "").includes("application/json") ||
  (req.headers["x-requested-with"] || "") === "XMLHttpRequest";

const debugAuth = false;

const handleUnauthorized = (req, res, reason = null) => {
  console.warn(
    `[requireAuth] 401 Unauthorized. Reason: ${reason} | URL: ${req.originalUrl}`,
  );

  if (isApiRequest(req)) {
    return res.status(401).json({
      error: "Unauthorized",
      reason: reason,
      message: "Authentication failed",
    });
  }

  const lang = req.cookies?.lang || "ar";
  return res.redirect(
    lang === "ar" ? "/auth/login?lang=ar" : "/auth/login?lang=en",
  );
};

const requireAuth = async (req, res, next) => {
  try {
    // 1. استخراج التوكن من كل المصادر الممكنة
    let token = null;

    // البحث في Header
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith("Bearer ")
    ) {
      token = req.headers.authorization.split(" ")[1];
    }
    // البحث في الكوكيز (الأسماء التي أكدتها أنت)
    else if (req.cookies) {
      token = req.cookies["sb-access-token"] || req.cookies["auth_token"];
    }

    // 2. التحقق من وجود Session ID في الكوكيز
    const sessionId = req.cookies?.session_id;

    // sanitize token values that may be stringified 'null'/'undefined' from clients
    if (typeof token === "string") {
      token = token.trim();
      if (token === "null" || token === "undefined" || token === "") {
        token = null;
      }
    }

    // إذا لم يوجد توكن ولا جلسة، ارفض فوراً
    if (!token && !sessionId) {
      return handleUnauthorized(
        req,
        res,
        "No credentials found (token or session_id)",
      );
    }

    let user = null;

    // 3. Attempt strict JWT verification first
    if (token) {
      try {
        const secret = process.env.JWT_SECRET;
        if (!secret) {
          // No secret configured — cannot verify token
          throw new Error("JWT_SECRET not configured");
        }

        const verified = jwt.verify(token, secret);
        const userId = verified.userId || verified.sub || verified.id;
        if (userId) {
          user = await AuthUsersRepository.findById(userId);
        }
      } catch (err) {
        // verification failed; log and fall back to session lookup instead of
        // immediately returning a 401. This allows clients using session cookies
        // to still authenticate when an access token is expired or malformed.
        console.warn("[requireAuth] token verification failed:", err.message);
        token = null;
      }
    }

    // 4. محاولة التحقق عبر قاعدة بيانات الجلسات (Fallback)
    if (!user && sessionId) {
      try {
        const session = await SessionsRepository.findById(sessionId);
        if (session && session.user_id) {
          user = await AuthUsersRepository.findById(session.user_id);
        }
      } catch (dbErr) {
        console.error("❌ Session DB Lookup error:", dbErr.message);
      }
    }

    // 5. التحقق النهائي من وجود المستخدم
    if (!user) {
      return handleUnauthorized(
        req,
        res,
        "User not found in database or session expired",
      );
    }

    // 6. بناء كائن المستخدم وتمريره
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name || user.email.split("@")[0],
      role: user.role || "user",
      user_metadata: user.raw_user_meta_data || user.user_metadata || {},
      full_name:
        user.name ||
        (user.raw_user_meta_data &&
          (user.raw_user_meta_data.full_name ||
            user.raw_user_meta_data.name)) ||
        null,
      avatar:
        user.avatar_url ||
        (user.raw_user_meta_data &&
          (user.raw_user_meta_data.avatar_url ||
            user.raw_user_meta_data.picture)) ||
        null,
      isAuthenticated: true,
    };

    req.isAdmin = String(user.role || "").toLowerCase() === "admin";

    // تأمين الجلسة في الذاكرة
    if (req.session) {
      req.session.user = req.user;
    }

    return next();
  } catch (error) {
    console.error("🔥 Critical Auth Middleware Error:", error);
    return handleUnauthorized(req, res, "Internal Server Error during auth");
  }
};

export default requireAuth;
