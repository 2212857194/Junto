// server/src/routes/users.js
import express from "express";
const router = express.Router();
import userController, {
  getCurrentUserProfile,
  updateUserSettings,
  getUserSettings,
  deleteAccount,
} from "../controllers/userController.js";
import requireAuth from "../middleware/auth/requireAuth.js";
import {
  updateProfileValidation,
  updateSettingsValidation,
} from "../middleware/validation/userValidation.js";
import { upload } from "../controllers/userController.js";

router.delete("/profile", requireAuth, deleteAccount);

// Delete a specific device
router.delete("/devices/:id", requireAuth, userController.deleteDevice);

// Sign out from all devices/sessions
router.post("/signout-all", requireAuth, userController.signoutAll);

// ✅ مسار جلب الملف الشخصي الحالي
router.get("/current", requireAuth, getCurrentUserProfile);

// ✅ مسار جلب إعدادات المستخدم
router.get("/settings", requireAuth, getUserSettings);

// ✅ مسار تحديث إعدادات المستخدم
router.put("/settings", requireAuth, updateUserSettings);

// مسار رفع صورة الملف الشخصي
router.post(
  "/upload-avatar",
  requireAuth,
  upload.single("avatar"),
  userController.uploadAvatar,
);

// مسار رفع صورة البانر
router.post(
  "/upload-banner",
  requireAuth,
  upload.single("banner"),
  userController.uploadBanner,
);

// مسار طلب حذف الحساب
router.post(
  "/request-deletion",
  requireAuth,
  userController.requestAccountDeletion,
);

// مسار إلغاء حذف الحساب
router.post(
  "/cancel-deletion",
  requireAuth,
  userController.cancelAccountDeletion,
);

// مسارات الملف الشخصي الكاملة
router.get("/profile", requireAuth, userController.getProfile);
// Public: fetch minimal public profile for a user by id (used by client to resolve display names)
router.get("/:id", async (req, res) => {
  try {
    const userId = req.params.id;
    if (!userId)
      return res.status(400).json({ success: false, error: "invalid_id" });

    // Use controller helper which relies on repositories to assemble profile/auth data
    const data = await userController.fetchProfileAndIdentityData(userId);
    const profile = data.profile || {};
    const authUser = data.auth_user || {};

    const name =
      profile.full_name ||
      authUser.name ||
      (authUser.email || "").split("@")[0] ||
      "مستخدم";

    return res.json({
      success: true,
      id: userId,
      name,
      avatar_url: profile.avatar_url || null,
    });
  } catch (error) {
    console.error("Error fetching public user profile:", error);
    return res.status(500).json({ success: false, error: "server_error" });
  }
});
router.put(
  "/profile",
  requireAuth,
  updateProfileValidation,
  userController.updateProfile,
);

// مسار الحسابات المرتبطة
router.get(
  "/connected-accounts",
  requireAuth,
  userController.getConnectedAccounts,
);

export default router;
