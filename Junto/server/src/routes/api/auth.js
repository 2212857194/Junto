import express from "express";
const router = express.Router();

// Supabase removed from auth routes; rely on local JWT and Drizzle repositories
import jwt from "jsonwebtoken";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import SessionsRepository from "../../infra/drizzle/repositories/SessionsRepository.js";
import authController from "../../controllers/authController.js";
import authenticateToken from "../../middleware/auth/authMiddleware.js";
import dns from "dns/promises";

// A simple blacklist of known disposable email domains (extend as needed)
const DISPOSABLE_DOMAINS = new Set([
  "10minutemail.com",
  "temp-mail.org",
  "tempmail.com",
  "mailinator.com",
  "guerrillamail.com",
  "yopmail.com",
  "trashmail.com",
]);

async function hasMxRecords(domain) {
  if (!domain) return false;
  try {
    const records = await dns.resolveMx(domain);
    return Array.isArray(records) && records.length > 0;
  } catch (e) {
    return false;
  }
}

// Parse urlencoded form bodies for these endpoints (forms submit as urlencoded)
router.use(express.urlencoded({ extended: true }));

// POST /api/v1/auth/login
router.post("/login", authController.login);

// POST /api/v1/auth/register
router.post("/register", authController.register);

// POST /api/v1/auth/forgot-password
router.post("/forgot-password", authController.forgotPassword);

// POST /api/v1/auth/reset-password
router.post("/reset-password", authController.resetPassword);

// GET /api/v1/auth/verify-reset-token - optional endpoint to validate a reset token before showing form
router.get("/verify-reset-token", authController.verifyResetToken);

// POST /api/v1/auth/logout (optional)
router.post("/logout", authController.logout);

// POST /api/v1/auth/logout-all - revoke sessions on all devices
router.post("/logout-all", authenticateToken, authController.logoutAll);

// POST /api/v1/auth/delete-account - delete authenticated user's account (requires password)
router.post("/delete-account", authenticateToken, authController.deleteAccount);

// POST /api/v1/auth/issue-verification - send short-lived verification email
router.post(
  "/issue-verification",
  authenticateToken,
  authController.issueEmailVerification,
);

router.get("/auth/accounts", (req, res) => {
  // Render accounts page without exposing Supabase variables when Supabase is disabled
  res.render("pages/auth/auth-accounts", {});
});

// GET /api/v1/auth/me - return current user info based on local JWT (sb-access-token or auth_token cookie)
router.get("/me", async (req, res) => {
  try {
    // Try to obtain a token (JWT) first
    const token =
      req.cookies["sb-access-token"] ||
      req.cookies["auth_token"] ||
      (req.headers["authorization"] || "").replace(/^Bearer\s+/, "") ||
      null;

    // If token present, attempt JWT verification and lookup
    if (token) {
      let decoded;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET || "secret");
      } catch (e) {
        return res.status(401).json({ user: null, error: "Invalid token" });
      }

      const id = decoded.userId || decoded.id;
      const user = await AuthUsersRepository.findById(id);
      if (!user)
        return res.status(401).json({ user: null, error: "User not found" });

      return res.json({
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          account_level: user.account_level,
          user_metadata: user.raw_user_meta_data || {},
        },
      });
    }

    // No JWT token — check for session_id cookie (session-based auth)
    const sessionId = req.cookies?.session_id;
    if (sessionId) {
      try {
        const session = await SessionsRepository.findById(sessionId);
        if (session && session.user_id) {
          const user = await AuthUsersRepository.findById(session.user_id);
          if (user) {
            return res.json({
              user: {
                id: user.id,
                email: user.email,
                role: user.role,
                account_level: user.account_level,
                user_metadata: user.raw_user_meta_data || {},
              },
            });
          }
        }
      } catch (e) {
        console.error("/api/v1/auth/me session lookup error:", e);
        return res.status(500).json({ user: null, error: e.message });
      }
    }

    // No credentials found
    return res.json({ user: null });
  } catch (err) {
    return res.status(500).json({ user: null, error: err.message });
  }
});

// GET /api/v1/auth/check-email?email=foo - availability check + disposable detection
router.get("/check-email", async (req, res) => {
  try {
    // Diagnostic log to help debug HTML/redirect responses
    console.debug("[check-email] request", {
      ip: req.ip,
      email: req.query.email,
      accept: req.headers.accept,
      cookies: Object.keys(req.cookies || {}),
      url: req.originalUrl,
    });

    const email = (req.query.email || "").trim().toLowerCase();
    if (!email)
      return res
        .status(400)
        .type("application/json")
        .json({ success: false, message: "Email is required" });

    const domain = email.split("@")[1] || "";

    if (DISPOSABLE_DOMAINS.has(domain)) {
      return res.type("application/json").json({
        success: true,
        available: false,
        disposable: true,
        message: "Temporary emails are not allowed",
      });
    }

    // Basic MX check: reject domains without MX records (simple anti-disposable heuristic)
    const mxOk = await hasMxRecords(domain);
    if (!mxOk) {
      return res.type("application/json").json({
        success: true,
        available: false,
        disposable: true,
        message: "Email domain has no MX records",
      });
    }

    const user = await AuthUsersRepository.findByEmail(email);
    return res.type("application/json").json({
      success: true,
      available: !Boolean(user),
      disposable: false,
    });
  } catch (err) {
    console.error(
      "[check-email] error",
      err && (err.stack || err.message || err),
    );
    return res
      .status(500)
      .type("application/json")
      .json({ success: false, message: err.message });
  }
});

// GET /api/v1/auth/check-password-pwned?prefix=ABCDE (first 5 hex chars of SHA1)
router.get("/check-password-pwned", async (req, res) => {
  try {
    const prefix = (req.query.prefix || "").trim().toUpperCase();
    if (!/^[A-F0-9]{5}$/.test(prefix)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid prefix" });
    }

    const fetchRes = await fetch(
      `https://api.pwnedpasswords.com/range/${prefix}`,
    );
    if (!fetchRes.ok) {
      return res
        .status(502)
        .json({ success: false, message: "Failed to query HIBP" });
    }

    const text = await fetchRes.text();
    const matches = text.split("\n").map((line) => line.trim());
    return res.json({ success: true, matches });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
