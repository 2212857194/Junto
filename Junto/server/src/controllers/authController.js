import passport from "../config/passport.js";
import User from "../models/User.js";
import crypto from "crypto";
import { supabase } from "../config/database.js";
import bcrypt from "bcryptjs";
import emailService from "../services/emailService.js";

// تعريف كائن الرسائل
const messages = {
  // رسائل التسجيل
  email_required: {
    en: "Email address is required",
    ar: "البريد الإلكتروني مطلوب",
  },
  password_required: {
    en: "Password is required",
    ar: "كلمة المرور مطلوبة",
  },
  passwords_not_match: {
    en: "Passwords do not match",
    ar: "كلمات المرور غير متطابقة",
  },
  password_min_length: {
    en: "Password must be at least 6 characters",
    ar: "كلمة المرور يجب أن تكون 6 أحرف على الأقل",
  },
  email_already_used: {
    en: "This email is already in use",
    ar: "هذا البريد الإلكتروني مستخدم بالفعل",
  },
  registration_success: {
    en: "Account created successfully",
    ar: "تم إنشاء الحساب بنجاح",
  },
  registration_error: {
    en: "An error occurred while creating the account. Please try again later.",
    ar: "حدث خطأ أثناء إنشاء الحساب. الرجاء المحاولة لاحقاً.",
  },

  // رسائل تسجيل الدخول
  login_success: {
    en: "Logged in successfully",
    ar: "تم تسجيل الدخول بنجاح",
  },
  invalid_email_password: {
    en: "Invalid email or password",
    ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة",
  },
  google_login_success: {
    en: "Successfully logged in with Google",
    ar: "تم تسجيل الدخول بنجاح عبر Google",
  },
  github_login_success: {
    en: "Successfully logged in with GitHub",
    ar: "تم تسجيل الدخول بنجاح عبر GitHub",
  },
  google_auth_error: {
    en: "An error occurred during Google authentication",
    ar: "حدث خطأ أثناء المصادقة مع Google",
  },
  github_auth_error: {
    en: "An error occurred during GitHub authentication",
    ar: "حدث خطأ أثناء المصادقة مع GitHub",
  },
  auth_failed: {
    en: "Authentication failed. Please check your email and password.",
    ar: "فشل تسجيل الدخول. الرجاء التحقق من البريد الإلكتروني وكلمة المرور.",
  },

  // رسائل نسيان كلمة المرور
  reset_email_sent: {
    en: "If there is an account with this email, a reset link will be sent.",
    ar: "إذا كان هناك حساب بهذا البريد، سيتم إرسال رابط إعادة التعيين.",
  },
  provider_account_message: {
    en: "Your account is registered with {provider}. Please use the {provider} login option.",
    ar: "حسابك مسجل عبر {provider}. الرجاء استخدام خيار تسجيل الدخول عبر {provider}.",
  },
  reset_link_sent: {
    en: "Password reset link has been sent to your email.",
    ar: "تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.",
  },
  request_processing_error: {
    en: "An error occurred while processing your request",
    ar: "حدث خطأ أثناء معالجة طلبك",
  },
  invalid_reset_token: {
    en: "Password reset token is invalid or has expired.",
    ar: "رمز إعادة تعيين كلمة المرور غير صالح أو منتهي الصلاحية.",
  },
  password_reset_success: {
    en: "Password reset successfully. You can now log in with your new password.",
    ar: "تم إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.",
  },
  reset_password_error: {
    en: "An error occurred while resetting the password",
    ar: "حدث خطأ أثناء إعادة تعيين كلمة المرور",
  },
  social_account_error: {
    en: "This account is registered with a social provider. Please use social login.",
    ar: "هذا الحساب مسجل عبر وسيط اجتماعي. الرجاء استخدام تسجيل الدخول الاجتماعي.",
  },
  google_email_error: {
    en: "Cannot access email from Google",
    ar: "لا يمكن الوصول إلى البريد الإلكتروني من Google",
  },
  no_account_found: {
    en: "No account found with this email address",
    ar: "لا يوجد حساب مسجل بهذا البريد الإلكتروني",
  },
  invalid_credentials: {
    en: "Invalid email or password",
    ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة",
  },
  missing_credentials: {
    en: "Email and password are required",
    ar: "البريد الإلكتروني وكلمة المرور مطلوبان",
  },
};

// 🔧 إصلاح دالة getCurrentLanguage
const getCurrentLanguage = (req, res = null) => {
  // الأولوية: res.locals -> req.lang -> query parameter -> cookies -> default
  let lang;

  if (res?.locals?.currentLang) {
    lang = res.locals.currentLang;
  } else if (req?.lang) {
    lang = req.lang;
  } else if (req?.query?.lang) {
    lang = req.query.lang;
  } else if (req?.cookies?.lang) {
    lang = req.cookies.lang;
  } else {
    lang = "en";
  }

  return ["en", "ar"].includes(lang) ? lang : "en";
};

// في authController.js، ضمن دالة translateFlashMessage

const translateFlashMessage = (message, lang) => {
  const translations = {
    // =================================================================
    //  الترجمات من الإنجليزية إلى العربية (المفتاح هو النص الإنجليزي)
    // =================================================================

    "Email address is required": {
      en: "Email address is required",
      ar: "البريد الإلكتروني مطلوب",
    },
    "Password is required": {
      en: "Password is required",
      ar: "كلمة المرور مطلوبة",
    },
    "Passwords do not match": {
      en: "Passwords do not match",
      ar: "كلمات المرور غير متطابقة",
    },
    "Password must be at least 6 characters": {
      en: "Password must be at least 6 characters",
      ar: "كلمة المرور يجب أن تكون 6 أحرف على الأقل",
    },
    "This email is already in use": {
      en: "This email is already in use",
      ar: "هذا البريد الإلكتروني مستخدم بالفعل",
    },
    "Account created successfully": {
      en: "Account created successfully",
      ar: "تم إنشاء الحساب بنجاح",
    },
    "An error occurred while creating the account. Please try again later.": {
      en: "An error occurred while creating the account. Please try again later.",
      ar: "حدث خطأ أثناء إنشاء الحساب. الرجاء المحاولة لاحقاً.",
    },
    "Logged in successfully": {
      en: "Logged in successfully",
      ar: "تم تسجيل الدخول بنجاح",
    },
    // الرسالة المصححة (مفتاح invalid_email_password)
    "Invalid email or password": {
      en: "Invalid email or password",
      ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة",
    },
    "Invalid credentials": {
      en: "Invalid credentials",
      ar: "بيانات الاعتماد غير صالحة",
    },
    // الرسالة المصححة (مفتاح missing_credentials)
    "Email and password are required": {
      en: "Email and password are required",
      ar: "البريد الإلكتروني وكلمة المرور مطلوبان",
    },
    "Successfully logged in with Google": {
      en: "Successfully logged in with Google",
      ar: "تم تسجيل الدخول بنجاح باستخدام Google",
    },
    "Successfully logged in with GitHub": {
      en: "Successfully logged in with GitHub",
      ar: "تم تسجيل الدخول بنجاح باستخدام GitHub",
    },
    "An error occurred during Google authentication": {
      en: "An error occurred during Google authentication",
      ar: "حدث خطأ أثناء مصادقة Google",
    },
    "An error occurred during GitHub authentication": {
      en: "An error occurred during GitHub authentication",
      ar: "حدث خطأ أثناء مصادقة GitHub",
    },
    "Authentication failed. Please check your email and password.": {
      en: "Authentication failed. Please check your email and password.",
      ar: "فشلت المصادقة. الرجاء التحقق من البريد الإلكتروني وكلمة المرور.",
    },
    // الرسالة التي أدت إلى الخطأ السابق (social_account_error)
    "This account is registered with a social provider. Please use social login.":
      {
        en: "This account is registered with a social provider. Please use social login.",
        ar: "هذا الحساب مسجل عبر وسيط اجتماعي. الرجاء استخدام تسجيل الدخول الاجتماعي.",
      },
    // الرسالة المصححة (مفتاح google_email_error)
    "Cannot access email from Google": {
      en: "Cannot access email from Google",
      ar: "لا يمكن الوصول إلى البريد الإلكتروني من Google",
    },
    "No account found with this email address": {
      en: "No account found with this email address",
      ar: "لم يتم العثور على حساب بهذا البريد الإلكتروني",
    },
    "If there is an account with this email, a reset link will be sent.": {
      en: "If there is an account with this email, a reset link will be sent.",
      ar: "إذا كان هناك حساب بهذا البريد الإلكتروني، فسيتم إرسال رابط إعادة تعيين كلمة المرور.",
    },
    "Password reset link has been sent to your email.": {
      en: "Password reset link has been sent to your email.",
      ar: "تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.",
    },
    "An error occurred while processing your request": {
      en: "An error occurred while processing your request",
      ar: "حدث خطأ أثناء معالجة طلبك",
    },
    "Password reset token is invalid or has expired.": {
      en: "Password reset token is invalid or has expired.",
      ar: "رمز إعادة تعيين كلمة المرور غير صالح أو انتهت صلاحيته.",
    },
    "Password reset successfully. You can now log in with your new password.": {
      en: "Password reset successfully. You can now log in with your new password.",
      ar: "تم إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.",
    },
    "An error occurred while resetting the password": {
      en: "An error occurred while resetting the password",
      ar: "حدث خطأ أثناء إعادة تعيين كلمة المرور",
    },
    // الرسالة التي تحتوي على متغير (تستخدم الترجمة الجزئية فقط)
    "Your account is registered with {provider}. Please use the {provider} login option.":
      {
        en: "Your account is registered with {provider}. Please use the login option.",
        ar: "حسابك مسجل لدى {provider}. الرجاء استخدام خيار تسجيل الدخول .",
      },

    // =================================================================
    //  الترجمات العكسية (المفتاح هو النص العربي) - مهم لعمل getTranslatedMessage
    // =================================================================

    "البريد الإلكتروني مطلوب": {
      en: "Email address is required",
      ar: "البريد الإلكتروني مطلوب",
    },
    "كلمة المرور مطلوبة": {
      en: "Password is required",
      ar: "كلمة المرور مطلوبة",
    },
    "كلمات المرور غير متطابقة": {
      en: "Passwords do not match",
      ar: "كلمات المرور غير متطابقة",
    },
    "كلمة المرور يجب أن تكون 6 أحرف على الأقل": {
      en: "Password must be at least 6 characters",
      ar: "كلمة المرور يجب أن تكون 6 أحرف على الأقل",
    },
    "هذا البريد الإلكتروني مستخدم بالفعل": {
      en: "This email is already in use",
      ar: "هذا البريد الإلكتروني مستخدم بالفعل",
    },
    "تم إنشاء الحساب بنجاح": {
      en: "Account created successfully",
      ar: "تم إنشاء الحساب بنجاح",
    },
    "حدث خطأ أثناء إنشاء الحساب. الرجاء المحاولة لاحقاً.": {
      en: "An error occurred while creating the account. Please try again later.",
      ar: "حدث خطأ أثناء إنشاء الحساب. الرجاء المحاولة لاحقاً.",
    },
    "تم تسجيل الدخول بنجاح": {
      en: "Logged in successfully",
      ar: "تم تسجيل الدخول بنجاح",
    },
    "البريد الإلكتروني أو كلمة المرور غير صحيحة": {
      en: "Invalid email or password",
      ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة",
    },
    "بيانات الاعتماد غير صالحة": {
      en: "Invalid credentials",
      ar: "بيانات الاعتماد غير صالحة",
    },
    "البريد الإلكتروني وكلمة المرور مطلوبان": {
      en: "Email and password are required",
      ar: "البريد الإلكتروني وكلمة المرور مطلوبان",
    },
    "تم تسجيل الدخول بنجاح باستخدام Google": {
      en: "Successfully logged in with Google",
      ar: "تم تسجيل الدخول بنجاح باستخدام Google",
    },
    "تم تسجيل الدخول بنجاح باستخدام GitHub": {
      en: "Successfully logged in with GitHub",
      ar: "تم تسجيل الدخول بنجاح باستخدام GitHub",
    },
    "حدث خطأ أثناء مصادقة Google": {
      en: "An error occurred during Google authentication",
      ar: "حدث خطأ أثناء مصادقة Google",
    },
    "حدث خطأ أثناء مصادقة GitHub": {
      en: "An error occurred during GitHub authentication",
      ar: "حدث خطأ أثناء مصادقة GitHub",
    },
    "فشلت المصادقة. الرجاء التحقق من البريد الإلكتروني وكلمة المرور.": {
      en: "Authentication failed. Please check your email and password.",
      ar: "فشلت المصادقة. الرجاء التحقق من البريد الإلكتروني وكلمة المرور.",
    },
    "هذا الحساب مسجل عبر وسيط اجتماعي. الرجاء استخدام تسجيل الدخول الاجتماعي.":
      {
        en: "This account is registered with a social provider. Please use social login.",
        ar: "هذا الحساب مسجل عبر وسيط اجتماعي. الرجاء استخدام تسجيل الدخول الاجتماعي.",
      },
    "لا يمكن الوصول إلى البريد الإلكتروني من Google": {
      en: "Cannot access email from Google",
      ar: "لا يمكن الوصول إلى البريد الإلكتروني من Google",
    },
    "لم يتم العثور على حساب بهذا البريد الإلكتروني": {
      en: "No account found with this email address",
      ar: "لم يتم العثور على حساب بهذا البريد الإلكتروني",
    },
    "إذا كان هناك حساب بهذا البريد الإلكتروني، فسيتم إرسال رابط إعادة تعيين كلمة المرور.":
      {
        en: "If there is an account with this email, a reset link will be sent.",
        ar: "إذا كان هناك حساب بهذا البريد الإلكتروني، فسيتم إرسال رابط إعادة تعيين كلمة المرور.",
      },
    "تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.": {
      en: "Password reset link has been sent to your email.",
      ar: "تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.",
    },
    "حدث خطأ أثناء معالجة طلبك": {
      en: "An error occurred while processing your request",
      ar: "حدث خطأ أثناء معالجة طلبك",
    },
    "رمز إعادة تعيين كلمة المرور غير صالح أو انتهت صلاحيته.": {
      en: "Password reset token is invalid or has expired.",
      ar: "رمز إعادة تعيين كلمة المرور غير صالح أو انتهت صلاحيته.",
    },
    "تم إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.":
      {
        en: "Password reset successfully. You can now log in with your new password.",
        ar: "تم إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.",
      },
    "حدث خطأ أثناء إعادة تعيين كلمة المرور": {
      en: "An error occurred while resetting the password",
      ar: "حدث خطأ أثناء إعادة تعيين كلمة المرور",
    },
    // الرسالة التي تحتوي على متغير (تستخدم الترجمة الجزئية فقط)
    "حسابك مسجل لدى {provider}. الرجاء استخدام خيار تسجيل الدخول عبر {provider}.":
      {
        en: "Your account is registered with {provider}. Please use the {provider} login option.",
        ar: "حسابك مسجل لدى {provider}. الرجاء استخدام خيار تسجيل الدخول عبر {provider}.",
      },
  };

  return translations[message]?.[lang] || message;
};

// 🔧 إصلاح دالة translateFlashMessages
const translateFlashMessages = (req, res, messages) => {
  const currentLang = getCurrentLanguage(req, res);
  const translatedMessages = {};

  if (!messages) return translatedMessages;

  Object.keys(messages).forEach((type) => {
    translatedMessages[type] = messages[type].map((msg) => {
      return translateFlashMessage(msg, currentLang);
    });
  });

  return translatedMessages;
};

// دالة مساعدة لاستخدام translateFlashMessage مباشرة
const getTranslatedMessage = (messageKey, req, res, placeholders = {}) => {
  const currentLang = getCurrentLanguage(req, res);

  // الحصول على الرسالة الإنجليزية من كائن messages
  const englishMessage = messages[messageKey]?.en || messageKey;

  let message = translateFlashMessage(englishMessage, currentLang);

  // استبدال العناصر النائبة إن وجدت
  Object.keys(placeholders).forEach((placeholder) => {
    message = message.replace(`{${placeholder}}`, placeholders[placeholder]);
  });

  return message;
};

const authController = {
  // عرض صفحة تسجيل الدخول
  showLogin: (req, res) => {
    const currentLang = getCurrentLanguage(req, res);
    const flashMessages = req.flash();
    const translatedMessages = translateFlashMessages(req, res, flashMessages);

    res.render("pages/auth/login", {
      title: currentLang === "ar" ? "تسجيل الدخول" : "Login",
      currentLang: currentLang,
      htmlLang: currentLang,
      dir: currentLang === "ar" ? "rtl" : "ltr",
      messages: translatedMessages,
    });
  },

  // عرض صفحة التسجيل
  showRegister: (req, res) => {
    const currentLang = getCurrentLanguage(req, res);
    const flashMessages = req.flash();
    const translatedMessages = translateFlashMessages(req, res, flashMessages);

    res.render("pages/auth/register", {
      title: currentLang === "ar" ? "إنشاء حساب جديد" : "Create New Account",
      currentLang: currentLang,
      dir: currentLang === "ar" ? "rtl" : "ltr",
      messages: translatedMessages,
    });
  },

  // إضافة دالة عرض صفحة نسيان كلمة المرور
  showForgotPassword: (req, res) => {
    const currentLang = getCurrentLanguage(req, res);
    const flashMessages = req.flash();
    const translatedMessages = translateFlashMessages(req, res, flashMessages);

    res.render("pages/auth/forgot-password", {
      title: currentLang === "ar" ? "نسيت كلمة المرور" : "Forgot Password",
      currentLang: currentLang,
      dir: currentLang === "ar" ? "rtl" : "ltr",
      messages: translatedMessages,
    });
  },

  // تحديث دالة showResetPassword
  showResetPassword: async (req, res) => {
    try {
      const currentLang = getCurrentLanguage(req, res);
      const flashMessages = req.flash();
      const translatedMessages = translateFlashMessages(
        req,
        res,
        flashMessages
      );

      const { data: user, error } = await supabase
        .from("users")
        .select("*")
        .eq("resetPasswordToken", req.params.token)
        .gt("resetPasswordExpires", new Date().toISOString())
        .single();

      if (error || !user) {
        req.flash(
          "error",
          getTranslatedMessage("invalid_reset_token", req, res)
        );
        return res.redirect("/auth/forgot-password");
      }

      res.render("pages/auth/reset-password", {
        token: req.params.token,
        currentLang: currentLang,
        dir: currentLang === "ar" ? "rtl" : "ltr",
        messages: translatedMessages,
      });
    } catch (error) {
      console.error("Reset password error:", error);
      req.flash(
        "error",
        getTranslatedMessage("request_processing_error", req, res)
      );
      res.redirect("/auth/forgot-password");
    }
  },

  // معالجة التسجيل مع تسجيل الدخول التلقائي
  register: async (req, res) => {
    try {
      const { name, email, password, confirmPassword } = req.body;
      const currentLang = getCurrentLanguage(req, res);

      // التحقق من الحقول المطلوبة
      if (!email) {
        req.flash("error", getTranslatedMessage("email_required", req, res));
        return res.redirect("/auth/register");
      }

      if (!password) {
        req.flash("error", getTranslatedMessage("password_required", req, res));
        return res.redirect("/auth/register");
      }

      // التحقق من كلمات المرور
      if (password !== confirmPassword) {
        req.flash(
          "error",
          getTranslatedMessage("passwords_not_match", req, res)
        );
        return res.redirect("/auth/register");
      }

      // التحقق من طول كلمة المرور
      if (password.length < 6) {
        req.flash(
          "error",
          getTranslatedMessage("password_min_length", req, res)
        );
        return res.redirect("/auth/register");
      }

      // التحقق من وجود المستخدم
      const existingUser = await User.findByEmail(email);
      if (existingUser) {
        req.flash(
          "error",
          getTranslatedMessage("email_already_used", req, res)
        );
        return res.redirect("/auth/register");
      }

      // إنشاء مستخدم جديد
      const newUser = await User.create({
        name,
        email,
        password,
        user_metadata: { role: "user" },
      });

      req.logIn(newUser, (err) => {
        if (err) throw err;
        req.flash(
          "success",
          getTranslatedMessage("registration_success", req, res)
        );
        res.redirect("/home");
      });
    } catch (error) {
      console.error("Registration error:", error);
      req.flash("error", getTranslatedMessage("registration_error", req, res));
      res.redirect("/auth/register");
    }
  },

  // تسجيل الدخول محلي مع وظيفة Remember Me
  login: (req, res, next) => {
    const currentLang = getCurrentLanguage(req, res);

    passport.authenticate("local", (err, user, info) => {
      if (err) return next(err);
      if (!user) {
        let errorMessageKey = info?.message || "invalid_email_password";
        let errorMessage = getTranslatedMessage(errorMessageKey, req, res);

        // ملاحظة: إذا كنت لا تستخدم info.message كـ key، فيجب عليك إرجاع key من passport.js
        // وليس النص الكامل. في حالتك، أنت تُرجع 'social_account_error' كـ key
        // لذلك هذا الإصلاح مناسب.

        req.flash("error", errorMessage);
        return res.redirect("/auth/login");
      }
      req.logIn(user, (err) => {
        if (err) return next(err);

        if (req.body.remember) {
          req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000;
        } else {
          req.session.cookie.expires = false;
        }

        req.flash("success", getTranslatedMessage("login_success", req, res));

        if (user.user_metadata?.role === "admin") {
          return res.redirect("/admin/dashboard");
        } else {
          return res.redirect("/home");
        }
      });
    })(req, res, next);
  },

  // تسجيل الخروج
  logout: (req, res) => {
    req.logout((err) => {
      if (err) {
        return next(err);
      }
      res.redirect("/");
    });
  },

  // تسجيل الدخول بـ Google
  googleAuth: passport.authenticate("google", {
    scope: ["profile", "email"],
  }),

  // رد الاتصال من Google
  googleCallback: (req, res, next) => {
    const currentLang = getCurrentLanguage(req, res);

    passport.authenticate("google", (err, user, info) => {
      if (err) {
        console.error("Google auth error:", err);
        req.flash("error", getTranslatedMessage("google_auth_error", req, res));
        return res.redirect("/auth/login");
      }
      if (!user) {
        req.flash("error", getTranslatedMessage("auth_failed", req, res));
        return res.redirect("/auth/login");
      }
      req.logIn(user, (err) => {
        if (err) return next(err);
        req.flash(
          "success",
          getTranslatedMessage("google_login_success", req, res)
        );

        if (user.user_metadata?.role === "admin") {
          return res.redirect("/admin/dashboard");
        } else {
          return res.redirect("/home");
        }
      });
    })(req, res, next);
  },

  // تسجيل الدخول بـ GitHub
  githubAuth: passport.authenticate("github", {
    scope: ["user:email"],
  }),

  // رد الاتصال من GitHub
  githubCallback: (req, res, next) => {
    const currentLang = getCurrentLanguage(req, res);

    passport.authenticate("github", (err, user, info) => {
      if (err) {
        console.error("GitHub auth error:", err);
        req.flash("error", getTranslatedMessage("github_auth_error", req, res));
        return res.redirect("/auth/login");
      }
      if (!user) {
        req.flash("error", getTranslatedMessage("auth_failed", req, res));
        return res.redirect("/auth/login");
      }
      req.logIn(user, (err) => {
        if (err) return next(err);
        req.flash(
          "success",
          getTranslatedMessage("github_login_success", req, res)
        );

        const userRole = user.role || user.user_metadata?.role;
        if (userRole === "admin") {
          return res.redirect("/admin/dashboard");
        } else {
          return res.redirect("/home");
        }
      });
    })(req, res, next);
  },

  // وظيفة نسيان كلمة المرور
  forgotPassword: async (req, res) => {
    try {
      const { email } = req.body;
      const currentLang = getCurrentLanguage(req, res);

      // التحقق من وجود البريد الإلكتروني
      if (!email) {
        req.flash("error", getTranslatedMessage("email_required", req, res));
        return res.redirect("/auth/forgot-password");
      }

      const user = await User.findByEmail(email);

      if (!user) {
        req.flash(
          "success",
          getTranslatedMessage("reset_email_sent", req, res)
        );
        return res.redirect("/auth/forgot-password");
      }

      // ✅ الكشف عن نوع الحساب
      if (user.provider !== "local") {
        const providerName =
          user.provider === "google"
            ? "Google"
            : user.provider === "github"
            ? "GitHub"
            : user.provider;
        req.flash(
          "error",
          getTranslatedMessage("provider_account_message", req, res, {
            provider: providerName,
          })
        );
        return res.redirect("/auth/forgot-password");
      }

      // إنشاء رمز إعادة التعيين
      const resetToken = crypto.randomBytes(32).toString("hex");
      const resetTokenExpiry = Date.now() + 3600000; // ساعة واحدة

      // تحديث المستخدم في قاعدة البيانات باستخدام Supabase
      const { error } = await supabase
        .from("users")
        .update({
          resetPasswordToken: resetToken,
          resetPasswordExpires: new Date(resetTokenExpiry).toISOString(),
        })
        .eq("id", user.id);

      if (error) {
        throw error;
      }

      // إرسال البريد الإلكتروني
      const resetUrl = `${req.protocol}://${req.get(
        "host"
      )}/auth/reset-password/${resetToken}`;
      await emailService.sendPasswordReset(email, resetUrl);

      req.flash("success", getTranslatedMessage("reset_link_sent", req, res));
      res.redirect("/auth/forgot-password");
    } catch (error) {
      console.error("Forgot password error:", error);
      req.flash(
        "error",
        getTranslatedMessage("request_processing_error", req, res)
      );
      res.redirect("/auth/forgot-password");
    }
  },

  // معالجة إعادة تعيين كلمة المرور
  resetPassword: async (req, res) => {
    try {
      const currentLang = getCurrentLanguage(req, res);
      const { password, confirmPassword } = req.body;

      // التحقق من تطابق كلمات المرور
      if (password !== confirmPassword) {
        req.flash(
          "error",
          getTranslatedMessage("passwords_not_match", req, res)
        );
        return res.redirect(`/auth/reset-password/${req.params.token}`);
      }

      // التحقق من طول كلمة المرور
      if (password.length < 6) {
        req.flash(
          "error",
          getTranslatedMessage("password_min_length", req, res)
        );
        return res.redirect(`/auth/reset-password/${req.params.token}`);
      }

      const { data: user, error: findError } = await supabase
        .from("users")
        .select("*")
        .eq("resetPasswordToken", req.params.token)
        .gt("resetPasswordExpires", new Date().toISOString())
        .single();

      if (findError || !user) {
        req.flash(
          "error",
          getTranslatedMessage("invalid_reset_token", req, res)
        );
        return res.redirect("/auth/forgot-password");
      }

      // تجزئة كلمة المرور الجديدة
      const hashedPassword = await bcrypt.hash(password, 12);

      // تحديث كلمة المرور وإزالة رمز إعادة التعيين
      const { error: updateError } = await supabase
        .from("users")
        .update({
          password: hashedPassword,
          resetPasswordToken: null,
          resetPasswordExpires: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);

      if (updateError) {
        throw updateError;
      }

      req.flash(
        "success",
        getTranslatedMessage("password_reset_success", req, res)
      );
      res.redirect("/auth/login");
    } catch (error) {
      console.error("Reset password error:", error);
      req.flash(
        "error",
        getTranslatedMessage("reset_password_error", req, res)
      );
      res.redirect("/auth/forgot-password");
    }
  },
};

export default authController;
