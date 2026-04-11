import verificationStore from "../services/verificationStore.js";
import emailVerificationService from "../services/emailVerificationService.js";
import emailService from "../services/emailService.js";

// Repositories
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import AuthUsersRepository from "../infra/drizzle/repositories/AuthUsersRepository.js";
import SocialAccountsRepository from "../infra/drizzle/repositories/SocialAccountsRepository.js";
import UserProfileRepository from "../infra/drizzle/repositories/UserProfileRepository.js";
import AuthCredentialsRepository from "../infra/drizzle/repositories/AuthCredentialsRepository.js";

// كائن الرسائل متعدد اللغات
const messages = {
  ar: {
    login_error: "خطأ في تسجيل الدخول. تحقق من البريد الإلكتروني وكلمة المرور.",
    login_success: "تم تسجيل الدخول بنجاح!",
    passwords_not_match: "كلمتا المرور غير متطابقتين.",
    registration_success: "تم التسجيل بنجاح!",
    registration_error: "حدث خطأ أثناء التسجيل.",
    check_email_for_verification:
      "يرجى التحقق من بريدك الإلكتروني لإكمال التسجيل.",
    phone_required: "رقم الهاتف مطلوب.",
    otp_sent: "تم إرسال رمز التحقق إلى هاتفك.",
    phone_otp_required: "رقم الهاتف ورمز التحقق مطلوبان.",
    invalid_provider: "مزود مصادقة غير مدعوم.",
    missing_fields: "جميع الحقول مطلوبة.",
    password_short: "كلمة المرور يجب أن تكون 6 أحرف على الأقل.",
    email_required: "البريد الإلكتروني مطلوب.",
    password_required: "كلمتا المرور مطلوبتان.",
    reset_sent: "تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني.",
    email_send_failed:
      "فشل في إرسال رسالة التأكيد. يرجى التحقق من إعدادات البريد الإلكتروني.",
    email_in_use: "هذا البريد الإلكتروني مستخدم بالفعل.",
    password_pwned:
      "تم العثور على كلمة المرور في اختراقات بيانات؛ الرجاء اختيار كلمة مرور أخرى.",
    password_requirements:
      "كلمة المرور يجب أن تكون 8 أحرف على الأقل وتحتوي على حرف كبير وصغير ورقم ورمز.",
    accept_terms_required: "يجب قبول شروط الخدمة وسياسة الخصوصية.",
    reset_success: "تم تحديث كلمة المرور بنجاح.",
    unexpected_error: "حدث خطأ غير متوقع. يرجى المحاولة لاحقاً.",
    verification_success: "تم التحقق من بريدك الإلكتروني بنجاح!",
  },
  en: {
    login_error: "Login error. Please check your email and password.",
    login_success: "Login successful!",
    passwords_not_match: "Passwords do not match.",
    registration_success: "Registration successful!",
    registration_error: "An error occurred during registration.",
    check_email_for_verification:
      "Please check your email to complete verification.",
    phone_required: "Phone number is required.",
    otp_sent: "Verification code has been sent to your phone.",
    phone_otp_required: "Phone number and verification code are required.",
    invalid_provider: "Unsupported authentication provider.",
    missing_fields: "All fields are required.",
    password_short: "Password must be at least 6 characters.",
    email_required: "Email is required.",
    password_required: "Password fields are required.",
    reset_sent: "Password reset link has been sent to your email.",
    email_send_failed:
      "Failed to send confirmation email. Please check your email settings.",
    email_in_use: "This email is already in use.",
    password_pwned:
      "This password has appeared in data breaches; please choose a different password.",
    password_requirements:
      "Password must be at least 8 characters and include uppercase, lowercase, a number and a symbol.",
    accept_terms_required:
      "You must accept the Terms of Service and Privacy Policy.",
    reset_success: "Password updated successfully.",
    unexpected_error: "An unexpected error occurred. Please try again later.",
    verification_success: "Your email has been verified successfully!",
  },
};

// دالة للحصول على الرسائل المترجمة
const getTranslatedMessage = (key, req, res) => {
  try {
    // Prefer i18n provided by middleware if available
    if (res && typeof res.__ === "function") {
      return res.__(key);
    }
  } catch (e) {
    // fall back to inline messages
  }

  const lang = req?.query?.lang || req?.cookies?.lang || "en";
  return messages[lang]?.[key] || messages["en"][key] || key;
};

const authController = {
  // 1. معالجة تسجيل الدخول العادي (البريد الإلكتروني/كلمة المرور)
  // authController.js - inside authController.login:
  login: async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        console.error("❌ [LOGIN ERROR] Missing email or password fields");
        req.flash("error", getTranslatedMessage("missing_fields", req, res));
        return res.redirect("/auth/login");
      }

      // Attempt local authentication using Drizzle repositories
      const user = await AuthUsersRepository.findByEmail(email);
      if (!user) {
        console.error("❌ [LOGIN ERROR] User not found for email:", email);
        req.flash("error", getTranslatedMessage("login_error", req, res));
        return res.redirect("/auth/login");
      }

      const creds = await AuthCredentialsRepository.findByUserId(user.id);
      if (!creds || !creds.password_hash) {
        console.error(
          "❌ [LOGIN ERROR] No local credentials for user:",
          user.id,
        );
        req.flash("error", getTranslatedMessage("login_error", req, res));
        return res.redirect("/auth/login");
      }

      const valid = await bcrypt.compare(password, creds.password_hash);
      if (!valid) {
        console.error("❌ [LOGIN ERROR] Invalid password for:", user.email);
        req.flash("error", getTranslatedMessage("login_error", req, res));
        return res.redirect("/auth/login");
      }

      // Create a local JWT (with required claims) and set it as an httpOnly cookie
      const role =
        user.role ||
        user.user_metadata?.role ||
        user.raw_user_meta_data?.role ||
        "user";
      const accountLevel =
        user.account_level || user.user_metadata?.account_level || "registered";

      const token = jwt.sign(
        { userId: user.id, role: role, account_level: accountLevel },
        process.env.JWT_SECRET || "secret",
        { expiresIn: "7d" },
      );

      // Set canonical access token used across the app (sb-access-token)
      res.cookie("sb-access-token", token, {
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        path: "/",
      });

      // Backward compatibility: also set auth_token for old clients
      res.cookie("auth_token", token, {
        maxAge: 1000 * 60 * 60 * 24 * 7,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        path: "/",
      });

      req.flash("success", getTranslatedMessage("login_success", req, res));

      try {
        // Normalize metadata and build flattened user for session
        const u = user || {};
        const userMeta = u.user_metadata || u.raw_user_meta_data || {};
        const name =
          u.name || userMeta?.full_name || userMeta?.name || u.email || "";
        const flattenedUser = {
          id: u.id,
          name,
          email: u.email,
          avatar:
            userMeta?.avatar_url || userMeta?.picture || u.avatar_url || null,
          isAuthenticated: true,
        };

        try {
          req.session.user = flattenedUser;
        } catch (e) {
          console.warn(
            "Warning: failed to persist user to session:",
            e.message,
          );
        }

        // Create a durable server-side session and set session_id cookie
        try {
          const SessionsRepository =
            await import("../infra/drizzle/repositories/SessionsRepository.js").then(
              (m) => m.default,
            );
          const session = await SessionsRepository.create({
            user_id: u.id,
            data: flattenedUser,
            expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
          });
          if (session && session.id) {
            res.cookie("session_id", session.id, {
              maxAge: 1000 * 60 * 60 * 24 * 7,
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
              path: "/",
            });
            // store sessionId in express-session for compatibility
            try {
              req.session.sessionId = session.id;
            } catch (e) {}
          }
        } catch (e) {
          console.error(
            "[LOGIN ERROR] Failed to persist durable session:",
            e.message || e,
          );
        }

        const isAdmin =
          String(u.role || "").toLowerCase() === "admin" ||
          u.is_super_admin === true ||
          String(userMeta.role || "").toLowerCase() === "admin" ||
          String(userMeta.user_role || "").toLowerCase() === "admin" ||
          userMeta.is_super_admin === true;

        if (isAdmin) return res.redirect("/admin-dashboard");
        return res.redirect("/user-dashboard");
      } catch (e) {
        console.error("❌ [LOGIN ERROR] Role detection error:", e.message);
        return res.redirect("/home");
      }
    } catch (error) {
      console.error("❌ [LOGIN ERROR] Unexpected login error:", error.message);
      req.flash("error", "حدث خطأ غير متوقع أثناء تسجيل الدخول.");
      res.redirect("/auth/login");
    }
  },

  // 2. معالجة التسجيل العادي (البريد الإلكتروني/كلمة المرور) - محدث
  register: async (req, res) => {
    try {
      const { email, password, confirmPassword, name, accept_terms } = req.body;

      if (!email || !password || !confirmPassword || !name) {
        console.error("❌ [REGISTER ERROR] Missing required fields");
        req.flash("error", getTranslatedMessage("missing_fields", req, res));
        return res.redirect("/auth/register");
      }

      // Require explicit acceptance of Terms of Service / Privacy Policy
      if (!accept_terms && accept_terms !== "true" && accept_terms !== true) {
        console.error("❌ [REGISTER ERROR] Terms not accepted");
        req.flash(
          "error",
          getTranslatedMessage("accept_terms_required", req, res) ||
            "You must accept the Terms of Service and Privacy Policy.",
        );
        return res.redirect("/auth/register");
      }

      if (password !== confirmPassword) {
        console.error("❌ [REGISTER ERROR] Passwords do not match");
        req.flash(
          "error",
          getTranslatedMessage("passwords_not_match", req, res),
        );
        return res.redirect("/auth/register");
      }

      // Stronger password policy
      const pwMinLength = 8;
      const hasUpper = /[A-Z]/.test(password);
      const hasLower = /[a-z]/.test(password);
      const hasNumber = /\d/.test(password);
      const hasSymbol = /[^A-Za-z0-9]/.test(password);
      if (
        password.length < pwMinLength ||
        !hasUpper ||
        !hasLower ||
        !hasNumber ||
        !hasSymbol
      ) {
        console.error(
          "❌ [REGISTER ERROR] Password does not meet complexity requirements",
        );
        req.flash(
          "error",
          getTranslatedMessage("password_requirements", req, res) ||
            "Password must be at least 8 characters and include uppercase, lowercase, a number and a symbol.",
        );
        return res.redirect("/auth/register");
      }

      // Local registration: create local user, profile and credentials
      try {
        // Create auth_users record
        const accLevel = "registered";
        const userData = {
          email,
          name,
          role: "user",
          account_level: accLevel,
          is_sso_user: false,
          created_at: new Date(),
          updated_at: new Date(),
        };

        let existingUser = await AuthUsersRepository.findByEmail(email);
        if (existingUser) {
          console.error("❌ [REGISTER ERROR] Email already in use:", email);
          req.flash(
            "error",
            getTranslatedMessage("email_in_use", req, res) ||
              "Email is already in use",
          );
          return res.redirect("/auth/register");
        }

        // Check password against HaveIBeenPwned (k-anonymity) before creating the account
        try {
          const crypto = await import("crypto");
          const sha1 = crypto
            .createHash("sha1")
            .update(password, "utf8")
            .digest("hex")
            .toUpperCase();
          const prefix = sha1.substring(0, 5);
          const suffix = sha1.substring(5);
          const hibpRes = await fetch(
            `https://api.pwnedpasswords.com/range/${prefix}`,
          );
          if (hibpRes.ok) {
            const text = await hibpRes.text();
            const found = text
              .split("\n")
              .some(
                (line) => line.split(":")[0].trim().toUpperCase() === suffix,
              );
            if (found) {
              console.error(
                "❌ [REGISTER ERROR] Password found in HIBP breaches",
              );
              req.flash(
                "error",
                getTranslatedMessage("password_pwned", req, res) ||
                  "This password has appeared in data breaches. Please choose a different password.",
              );
              return res.redirect("/auth/register");
            }
          } else {
            console.warn(
              "⚠️ [REGISTER WARNING] HIBP lookup failed; proceeding with registration",
            );
          }
        } catch (hibpErr) {
          console.warn(
            "⚠️ [REGISTER WARNING] Error checking HIBP:",
            hibpErr.message || hibpErr,
          );
        }

        const createdUser = await AuthUsersRepository.create(userData);

        // Create user profile
        try {
          await UserProfileRepository.create({
            user_id: createdUser.id,
            full_name: name,
            email: email,
            created_at: new Date(),
            updated_at: new Date(),
          });
        } catch (profileErr) {
          console.warn(
            "⚠️ [REGISTER WARNING] Profile creation warning:",
            profileErr.message,
          );
        }

        // Create credentials (password hash)
        try {
          const hash = await bcrypt.hash(password, 12);
          const existingCred = await AuthCredentialsRepository.findByUserId(
            createdUser.id,
          );
          if (existingCred) {
            await AuthCredentialsRepository.updateByUserId(createdUser.id, {
              password_hash: hash,
            });
          } else {
            await AuthCredentialsRepository.create({
              user_id: createdUser.id,
              password_hash: hash,
              created_at: new Date(),
              updated_at: new Date(),
            });
          }
        } catch (credErr) {
          console.error(
            "❌ [REGISTER ERROR] Failed to create credentials:",
            credErr.message,
          );
          req.flash(
            "error",
            getTranslatedMessage("registration_error", req, res),
          );
          return res.redirect("/auth/register");
        }

        // Instead of immediate auto-login, require email verification.
        try {
          // ensure updated_at is set on the newly created user (no 'unverified' enum in schema)
          await AuthUsersRepository.update(createdUser.id, {
            updated_at: new Date(),
          });

          const tokenRecord = await verificationStore.createToken(
            createdUser.id,
            email,
            24 * 60, // 24 hours
          );

          const verificationUrl = `${
            process.env.BASE_URL || `${req.protocol}://${req.get("host")}`
          }/auth/verify-email?token=${tokenRecord.token}`;

          const sent = await emailVerificationService.sendVerificationEmail(
            email,
            verificationUrl,
            name,
            req.query.lang || req.cookies?.lang || "en",
          );

          if (!sent) {
            console.warn(
              "⚠️ [REGISTER WARNING] Failed to send verification email",
            );
            req.flash(
              "info",
              getTranslatedMessage("check_email_for_verification", req, res),
            );
            return res.redirect("/auth/login");
          }

          req.flash(
            "success",
            getTranslatedMessage("check_email_for_verification", req, res),
          );
          return res.redirect("/auth/login");
        } catch (e) {
          console.error(
            "❌ [REGISTER ERROR] Failed during verification flow:",
            e && e.message,
          );
          req.flash(
            "error",
            getTranslatedMessage("registration_error", req, res),
          );
          return res.redirect("/auth/register");
        }
      } catch (err) {
        console.error(
          "❌ [REGISTER ERROR] Unexpected registration error:",
          err.message,
        );
        req.flash(
          "error",
          getTranslatedMessage("registration_error", req, res),
        );
        return res.redirect("/auth/register");
      }

      req.flash(
        "success",
        getTranslatedMessage("registration_success", req, res),
      );
      res.redirect("/user-dashboard");
    } catch (error) {
      console.error(
        "❌ [REGISTER ERROR] Unexpected registration error:",
        error.message,
      );
      req.flash("error", getTranslatedMessage("registration_error", req, res));
      res.redirect("/auth/register");
    }
  },

  // 3. دالة موحدة لبدء المصادقة الاجتماعية (OAuth Providers)
  socialLogin: async (req, res) => {
    const { provider } = req.params;
    const allowedProviders = ["google", "github", "discord"];

    if (!allowedProviders.includes(provider)) {
      console.error("❌ [SOCIAL LOGIN ERROR] Invalid provider:", provider);
      req.flash("error", getTranslatedMessage("invalid_provider", req, res));
      return res.redirect("/auth/login");
    }

    // Build provider URL using the same server-side helper logic as `/auth-accounts`
    try {
      const frontendBase =
        process.env.FRONTEND_URL || `${req.protocol}://${req.get("host")}`;
      const redirectTo = `${frontendBase.replace(/\/$/, "")}/auth/accounts`;

      let url = null;
      if (provider === "google") {
        const params = new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID,
          redirect_uri: process.env.GOOGLE_REDIRECT_URI,
          response_type: "code",
          scope: "openid email profile",
          access_type: "offline",
          prompt: "consent",
        });
        url = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
      } else if (provider === "github") {
        const params = new URLSearchParams({
          client_id: process.env.GITHUB_CLIENT_ID,
          redirect_uri: process.env.GITHUB_REDIRECT_URI,
          scope: "read:user user:email",
          allow_signup: "true",
        });
        url = `https://github.com/login/oauth/authorize?${params.toString()}`;
      } else if (provider === "discord") {
        const params = new URLSearchParams({
          client_id: process.env.DISCORD_CLIENT_ID,
          redirect_uri: process.env.DISCORD_REDIRECT_URI,
          response_type: "code",
          scope: "identify email",
        });
        url = `https://discord.com/api/oauth2/authorize?${params.toString()}`;
      }

      if (!url) {
        req.flash("error", getTranslatedMessage("invalid_provider", req, res));
        return res.redirect("/auth/login");
      }

      return res.redirect(url);
    } catch (error) {
      console.error(
        "❌ [SOCIAL LOGIN ERROR] Unexpected OAuth error:",
        error.message,
      );
      req.flash("error", getTranslatedMessage("unexpected_error", req, res));
      res.redirect("/auth/login");
    }
  },

  // 4. معالجة callback من المصادقة الاجتماعية
  handleCallback: async (req, res) => {
    try {
      // Expect server-side OAuth flow to set `auth_token` cookie.
      const token =
        req.cookies && (req.cookies.auth_token || req.cookies["auth_token"]);
      if (!token) {
        console.error(
          "❌ [CALLBACK ERROR] No auth token present after OAuth callback",
        );
        req.flash("error", "فشل في المصادقة الاجتماعية.");
        return res.redirect("/auth/login");
      }

      let payload;
      try {
        payload = jwt.verify(token, process.env.JWT_SECRET || "secret");
      } catch (e) {
        console.error("❌ [CALLBACK ERROR] Invalid auth token:", e.message);
        req.flash("error", "فشل في المصادقة الاجتماعية.");
        return res.redirect("/auth/login");
      }

      const userId = payload.id || payload.sub || payload.user_id;
      if (!userId) {
        req.flash("error", "فشل في المصادقة الاجتماعية.");
        return res.redirect("/auth/login");
      }

      // Load user from local DB and sync basic details
      const user = await AuthUsersRepository.findById(userId);
      if (!user) {
        req.flash("error", "فشل في المصادقة الاجتماعية.");
        return res.redirect("/auth/login");
      }

      // Build flattened user for session
      let userMeta = user.user_metadata || user.raw_user_meta_data || {};
      if (typeof userMeta === "string") {
        try {
          userMeta = JSON.parse(userMeta);
        } catch (e) {
          userMeta = {};
        }
      }

      const flattenedUser = {
        id: user.id,
        name:
          user.name ||
          userMeta?.full_name ||
          userMeta?.name ||
          user.email ||
          "",
        email: user.email,
        avatar:
          userMeta?.avatar_url || userMeta?.picture || user.avatar_url || null,
        isAuthenticated: true,
      };

      try {
        req.session.user = flattenedUser;
      } catch (e) {
        console.warn("Warning: failed to persist user to session:", e.message);
      }

      // Ensure profile exists
      const profile = await UserProfileRepository.findByUserId(user.id);
      if (!profile) {
        await UserProfileRepository.create({
          user_id: user.id,
          full_name: flattenedUser.name,
          email: flattenedUser.email,
          avatar_url: flattenedUser.avatar,
          created_at: new Date(),
          updated_at: new Date(),
        });
      }

      const isAdmin =
        String(user.role || "").toLowerCase() === "admin" ||
        user.is_super_admin === true ||
        String(userMeta.role || "").toLowerCase() === "admin" ||
        String(userMeta.user_role || "").toLowerCase() === "admin" ||
        userMeta.is_super_admin === true;

      req.flash("success", "تم تسجيل الدخول بنجاح!");

      if (isAdmin) {
        return res.redirect("/admin-dashboard");
      }

      return res.redirect("/home");
    } catch (error) {
      console.error(
        "❌ [CALLBACK ERROR] Unexpected callback error:",
        error.message,
      );
      req.flash("error", "حدث خطأ أثناء معالجة المصادقة.");
      res.redirect("/auth/login");
    }
  },

  // 8. معالجة تسجيل الخروج - محدث
  logout: async (req, res) => {
    try {
      // Clear local auth token cookie and destroy session
      res.clearCookie("auth_token");
      try {
        req.session.destroy((err) => {
          if (err) {
            console.error(
              "❌ [LOGOUT ERROR] Session destruction error:",
              err.message,
            );
          }
          res.redirect("/");
        });
      } catch (e) {
        console.error(
          "❌ [LOGOUT ERROR] Session destroy exception:",
          e.message,
        );
        return res.redirect("/");
      }
    } catch (error) {
      console.error(
        "❌ [LOGOUT ERROR] Unexpected logout error:",
        error.message,
      );
      res.redirect("/");
    }
  },

  // 8b. تسجيل الخروج من جميع الأجهزة (حذف جميع الجلسات المرتبطة بالمستخدم)
  logoutAll: async (req, res) => {
    try {
      let userId = req.user?.id || null;
      if (!userId) {
        // try to obtain from jwt cookie as fallback
        const token =
          req.cookies["sb-access-token"] || req.cookies["auth_token"];
        if (token) {
          try {
            const payload = jwt.verify(
              token,
              process.env.JWT_SECRET || "secret",
            );
            userId = payload.userId || payload.id || null;
          } catch (e) {}
        }
      }

      if (!userId) {
        req.flash("error", "غير مصرح");
        return res.redirect("/");
      }

      try {
        const SessionsRepository =
          await import("../infra/drizzle/repositories/SessionsRepository.js").then(
            (m) => m.default,
          );
        await SessionsRepository.deleteByUserId(userId);
      } catch (e) {
        console.warn("[LOGOUT ALL] Failed to remove sessions:", e && e.message);
      }

      // Clear cookies and destroy express session
      res.clearCookie("sb-access-token");
      res.clearCookie("auth_token");
      res.clearCookie("sb-refresh-token");
      res.clearCookie("session_id");

      try {
        req.session.destroy(() => {});
      } catch (e) {}

      req.flash("success", "تم تسجيل الخروج من جميع الأجهزة.");
      return res.redirect("/");
    } catch (error) {
      console.error("❌ [LOGOUT ALL ERROR]", error && error.message);
      return res.redirect("/");
    }
  },

  // 14. حذف الحساب بشكل دائم (يتطلب التحقق بكلمة المرور المحلية)
  deleteAccount: async (req, res) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        req.flash("error", "غير مصرح");
        return res.redirect("/auth/login");
      }

      const { password } = req.body;
      const creds = await AuthCredentialsRepository.findByUserId(userId);
      if (!creds || !creds.password_hash) {
        // For SSO-only accounts we refuse deletion without contacting support
        req.flash(
          "error",
          "لا يمكن حذف الحساب المرتبط بحساب خارجي دون التحقق. يرجى إزالة الحساب المرتبط أولاً أو الاتصال بالدعم.",
        );
        return res.redirect("/user-dashboard/settings");
      }

      const valid = await bcrypt.compare(password || "", creds.password_hash);
      if (!valid) {
        req.flash("error", getTranslatedMessage("login_error", req, res));
        return res.redirect("/user-dashboard/settings");
      }

      // Delete related records via repositories
      try {
        const SessionsRepository =
          await import("../infra/drizzle/repositories/SessionsRepository.js").then(
            (m) => m.default,
          );
        const SocialAccountsRepository =
          await import("../infra/drizzle/repositories/SocialAccountsRepository.js").then(
            (m) => m.default,
          );
        const UserProfileRepository =
          await import("../infra/drizzle/repositories/UserProfileRepository.js").then(
            (m) => m.default,
          );

        await SessionsRepository.deleteByUserId(userId);
        const social = await SocialAccountsRepository.findByUserId(userId);
        if (Array.isArray(social)) {
          for (const s of social) {
            try {
              await SocialAccountsRepository.delete(s.id);
            } catch (e) {}
          }
        }
        const profile = await UserProfileRepository.findByUserId(userId);
        if (profile && profile.profile_id) {
          await UserProfileRepository.delete(profile.profile_id);
        }

        // delete credentials and the auth user
        await AuthCredentialsRepository.deleteByUserId(userId);
        await AuthUsersRepository.delete(userId);
      } catch (err) {
        console.error(
          "❌ [DELETE ACCOUNT ERROR] Failed to remove related data:",
          err && err.message,
        );
        req.flash("error", "فشل في حذف الحساب. حاول مرة أخرى لاحقاً.");
        return res.redirect("/user-dashboard/settings");
      }

      // clear cookies and session
      res.clearCookie("sb-access-token");
      res.clearCookie("auth_token");
      res.clearCookie("sb-refresh-token");
      res.clearCookie("session_id");
      try {
        req.session.destroy(() => {});
      } catch (e) {}

      req.flash("success", "تم حذف الحساب بنجاح.");
      return res.redirect("/");
    } catch (error) {
      console.error("❌ [DELETE ACCOUNT ERROR]", error && error.message);
      req.flash("error", getTranslatedMessage("unexpected_error", req, res));
      return res.redirect("/user-dashboard/settings");
    }
  },

  // 9. استعادة كلمة المرور - محدث
  forgotPassword: async (req, res) => {
    try {
      const { email } = req.body;

      if (!email) {
        console.error("❌ [FORGOT PASSWORD ERROR] Email required");
        req.flash("error", getTranslatedMessage("email_required", req, res));
        return res.redirect("/auth/forgot-password");
      }

      try {
        // Create a password reset token using our verification store and send reset URL
        const user = await AuthUsersRepository.findByEmail(email);
        // Always show the generic message regardless of whether the user exists
        const genericMsg = getTranslatedMessage("reset_sent", req, res);

        if (!user) {
          console.log(
            "ℹ️ [FORGOT PASSWORD] User not found, showing generic message",
          );
          req.flash("info", genericMsg);
          return res.render("pages/auth/forgot-password", {
            messages: {
              error: req.flash("error"),
              info: req.flash("info"),
              success: req.flash("success"),
            },
            currentLang: req.query.lang || req.cookies?.lang || "en",
            htmlLang: req.query.lang || req.cookies?.lang || "en",
            dir:
              (req.query.lang || req.cookies?.lang || "en") === "ar"
                ? "rtl"
                : "ltr",
          });
        }

        const tokenRecord = await verificationStore.createToken(
          user.id,
          email,
          60, // expiry in minutes
        );

        const resetUrl = `${
          process.env.BASE_URL || `${req.protocol}://${req.get("host")}`
        }/auth/reset-password?token=${tokenRecord.token}`;

        await emailService.sendPasswordReset(
          email,
          resetUrl,
          req.query.lang || req.cookies?.lang || "en",
        );

        console.log("✅ [FORGOT PASSWORD] Reset email sent via local flow");
        req.flash("info", genericMsg);
        return res.render("pages/auth/forgot-password", {
          messages: {
            error: req.flash("error"),
            info: req.flash("info"),
            success: req.flash("success"),
          },
          currentLang: req.query.lang || req.cookies?.lang || "en",
          htmlLang: req.query.lang || req.cookies?.lang || "en",
          dir:
            (req.query.lang || req.cookies?.lang || "en") === "ar"
              ? "rtl"
              : "ltr",
        });
      } catch (error) {
        console.error(
          "❌ [FORGOT PASSWORD ERROR] Unexpected error:",
          error.message,
        );
        req.flash(
          "info",
          "تم استلام طلبك. إذا كان البريد الإلكتروني مسجلاً، فسيتم إرسال رابط الاستعادة.",
        );
        return res.render("pages/auth/forgot-password", {
          messages: {
            error: req.flash("error"),
            info: req.flash("info"),
            success: req.flash("success"),
          },
          currentLang: req.query.lang || req.cookies?.lang || "en",
          htmlLang: req.query.lang || req.cookies?.lang || "en",
          dir:
            (req.query.lang || req.cookies?.lang || "en") === "ar"
              ? "rtl"
              : "ltr",
        });
      }
    } catch (error) {
      console.error(
        "❌ [FORGOT PASSWORD ERROR] Unexpected error:",
        error.message,
      );
      req.flash(
        "info",
        "تم استلام طلبك. إذا كان البريد الإلكتروني مسجلاً، فسيتم إرسال رابط الاستعادة.",
      );
      return res.render("pages/auth/forgot-password", {
        messages: {
          error: req.flash("error"),
          info: req.flash("info"),
          success: req.flash("success"),
        },
        currentLang: req.query.lang || req.cookies?.lang || "en",
        htmlLang: req.query.lang || req.cookies?.lang || "en",
        dir:
          (req.query.lang || req.cookies?.lang || "en") === "ar"
            ? "rtl"
            : "ltr",
      });
    }
  },

  // 10. تحديث كلمة المرور
  resetPassword: async (req, res) => {
    try {
      const { password, confirmPassword } = req.body;

      if (!password || !confirmPassword) {
        console.error("❌ [RESET PASSWORD ERROR] Password fields required");
        req.flash("error", getTranslatedMessage("password_required", req, res));
        return res.redirect("/auth/reset-password");
      }

      if (password !== confirmPassword) {
        console.error("❌ [RESET PASSWORD ERROR] Passwords do not match");
        req.flash(
          "error",
          getTranslatedMessage("passwords_not_match", req, res),
        );
        return res.redirect("/auth/reset-password");
      }

      try {
        // If user is authenticated, update their password.
        let userId = req.user?.id || null;

        // If not authenticated, expect a token param (from verificationStore)
        const token = req.query.token || req.body.token;
        if (!userId && !token) {
          req.flash(
            "error",
            getTranslatedMessage("unexpected_error", req, res),
          );
          return res.redirect("/auth/reset-password");
        }

        if (!userId) {
          const { data, error } = await verificationStore.findByToken(token);
          if (error || !data) {
            req.flash(
              "error",
              getTranslatedMessage("unexpected_error", req, res),
            );
            return res.redirect("/auth/reset-password");
          }

          if (new Date(data.expires_at) < new Date()) {
            req.flash("error", "رابط الاستعادة منتهي الصلاحية.");
            return res.redirect("/auth/reset-password");
          }

          userId = data.user_id;

          // remove token after use
          await verificationStore.deleteById(data.id);
        }

        const hash = await bcrypt.hash(password, 12);
        const existing = await AuthCredentialsRepository.findByUserId(userId);
        if (existing) {
          await AuthCredentialsRepository.updateByUserId(userId, {
            password_hash: hash,
          });
        } else {
          await AuthCredentialsRepository.create({
            user_id: userId,
            password_hash: hash,
            created_at: new Date(),
            updated_at: new Date(),
          });
        }

        console.log("✅ [RESET PASSWORD] Password updated successfully");
        // Auto-login the user by issuing a new JWT
        try {
          const accUser = await AuthUsersRepository.findById(userId);
          const role = accUser?.role || accUser?.user_metadata?.role || "user";
          const accountLevel = accUser?.account_level || "registered";
          const token = jwt.sign(
            { userId: userId, role: role, account_level: accountLevel },
            process.env.JWT_SECRET || "secret",
            { expiresIn: "7d" },
          );

          res.cookie("sb-access-token", token, {
            maxAge: 1000 * 60 * 60 * 24 * 7,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
            path: "/",
          });

          // Backward compatibility
          res.cookie("auth_token", token, {
            maxAge: 1000 * 60 * 60 * 24 * 7,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
            path: "/",
          });
        } catch (e) {
          console.error(
            "❌ [RESET PASSWORD] Failed to issue token after reset:",
            e.message,
          );
        }

        req.flash("success", getTranslatedMessage("reset_success", req, res));
        return res.redirect("/user-dashboard");
      } catch (error) {
        console.error(
          "❌ [RESET PASSWORD ERROR] Unexpected error:",
          error.message,
        );
        req.flash("error", getTranslatedMessage("unexpected_error", req, res));
        return res.redirect("/auth/reset-password");
      }
    } catch (error) {
      console.error(
        "❌ [RESET PASSWORD ERROR] Unexpected error:",
        error.message,
      );
      req.flash("error", getTranslatedMessage("unexpected_error", req, res));
      res.redirect("/auth/reset-password");
    }
  },

  // 11. عرض صفحة حسابات المصادقة
  showAuthAccounts: (req, res) => {
    try {
      res.render("pages/auth/auth-accounts", {
        messages: {
          error: req.flash("error"),
          success: req.flash("success"),
          info: req.flash("info"),
        },
        currentLang: req.query.lang || req.cookies?.lang || "en",
        htmlLang: req.query.lang || req.cookies?.lang || "en",
        dir:
          (req.query.lang || req.cookies?.lang || "en") === "ar"
            ? "rtl"
            : "ltr",
      });
    } catch (error) {
      console.error(
        "❌ [SHOW AUTH ACCOUNTS ERROR] Rendering error:",
        error.message,
      );
      res.redirect("/auth/login");
    }
  },

  // 12. التحقق من البريد الإلكتروني عبر رمز - محدث
  verifyEmail: async (req, res) => {
    try {
      const { token } = req.query;
      if (!token) {
        console.error("❌ [VERIFY EMAIL ERROR] Token required");
        req.flash("error", getTranslatedMessage("invalid_provider", req, res));
        return res.redirect("/auth/login");
      }

      const { data, error } = await verificationStore.findByToken(token);
      if (error || !data) {
        console.error("❌ [VERIFY EMAIL ERROR] Token not found or invalid");
        req.flash("error", getTranslatedMessage("unexpected_error", req, res));
        return res.redirect("/auth/login");
      }

      // check expiration
      if (new Date(data.expires_at) < new Date()) {
        console.error("❌ [VERIFY EMAIL ERROR] Token expired");
        req.flash("error", "رابط التحقق منتهي الصلاحية. يرجى طلب رابط جديد.");
        return res.redirect("/auth/login");
      }

      // Mark user email as confirmed in local DB
      await AuthUsersRepository.confirmEmail(data.user_id);

      // remove token
      await verificationStore.deleteById(data.id);

      // Sync local auth_users account_level
      try {
        const accUser = await AuthUsersRepository.findById(data.user_id);
        if (accUser) {
          await AuthUsersRepository.update(data.user_id, {
            account_level: "verified_email",
            updated_at: new Date(),
          });
        }
      } catch (syncErr) {
        console.error(
          "⚠️ [VERIFY EMAIL WARNING] Failed to update local account_level:",
          syncErr.message,
        );
      }

      console.log("✅ [VERIFY EMAIL] Email verified successfully");
      req.flash(
        "success",
        getTranslatedMessage("verification_success", req, res),
      );
      return res.redirect("/");
    } catch (error) {
      console.error("❌ [VERIFY EMAIL ERROR] Unexpected error:", error.message);
      req.flash("error", getTranslatedMessage("unexpected_error", req, res));
      return res.redirect("/auth/login");
    }
  },

  // Verify a password reset token (used by client to pre-validate token)
  verifyResetToken: async (req, res) => {
    try {
      const { token } = req.query;
      if (!token)
        return res
          .status(400)
          .json({ success: false, error: "Token required" });

      const { data, error } = await verificationStore.findByToken(token);
      if (error || !data)
        return res
          .status(404)
          .json({ success: false, error: "Token not found" });

      if (new Date(data.expires_at) < new Date())
        return res.status(410).json({ success: false, error: "Token expired" });

      return res.json({ success: true, message: "Token valid" });
    } catch (err) {
      console.error("❌ [VERIFY RESET TOKEN ERROR]", err && err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // 13. Issue short-lived email verification code for sensitive operations
  issueEmailVerification: async (req, res) => {
    try {
      // Expect authenticateToken middleware to set req.user
      const user = req.user;
      if (!user)
        return res.status(401).json({ success: false, error: "Unauthorized" });

      const { email } = req.body;
      const targetEmail = email || user.email;

      const tokenRecord = await verificationStore.createToken(
        user.id,
        targetEmail,
        15,
      ); // 15 minutes

      if (!tokenRecord) {
        return res.status(500).json({
          success: false,
          error: "Failed to create verification token",
        });
      }

      const verificationUrl = `${req.protocol}://${req.get(
        "host",
      )}/auth/verify-email?token=${tokenRecord.token}`;

      const fullname =
        user.user_metadata?.full_name ||
        user.user_metadata?.fullName ||
        user.email;
      const sent = await emailVerificationService.sendVerificationEmail(
        targetEmail,
        verificationUrl,
        fullname,
        req.query.lang || req.cookies?.lang || "en",
      );

      if (!sent) {
        return res
          .status(500)
          .json({ success: false, error: "Failed to send verification email" });
      }

      return res.json({ success: true, message: "Verification email sent" });
    } catch (error) {
      console.error("❌ [ISSUE EMAIL VERIFICATION ERROR]", error.message);
      return res.status(500).json({ success: false, error: error.message });
    }
  },
};

export default authController;
