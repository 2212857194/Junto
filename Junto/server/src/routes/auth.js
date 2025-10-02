import express from "express";
import authController from "../controllers/authController.js";
import validation from "../middleware/validation.js";
import ensureAuthenticated from "../middleware/auth/ensureAuth.js";
import languageMiddleware from "../middleware/language.js";
import ensureGuest from "../middleware/auth/ensureGuest.js";

const router = express.Router();

// تطبيق languageMiddleware على جميع routes
router.use(languageMiddleware);

// Registration routes
router.get("/register", ensureGuest, authController.showRegister);
router.post(
  "/register",
  ensureGuest,
  validation.validateRegistration,
  authController.register
);

// Login routes
router.get("/login", ensureGuest, authController.showLogin);
router.post(
  "/login",
  ensureGuest,
  validation.validateLogin,
  authController.login
);

// Logout route
router.get("/logout", ensureAuthenticated, authController.logout);

// Google OAuth routes
router.get("/google", ensureGuest, authController.googleAuth);
router.get("/google/callback", ensureGuest, authController.googleCallback);

// GitHub OAuth routes
router.get("/github", ensureGuest, authController.githubAuth);
router.get("/github/callback", ensureGuest, authController.githubCallback);

// Password reset routes
router.get("/forgot-password", ensureGuest, authController.showForgotPassword);
router.post(
  "/forgot-password",
  ensureGuest,
  validation.validateForgotPassword,
  authController.forgotPassword
);

router.get(
  "/reset-password/:token",
  ensureGuest,
  authController.showResetPassword
);
router.post(
  "/reset-password/:token",
  ensureGuest,
  validation.validateResetPassword,
  authController.resetPassword
);

export default router;
