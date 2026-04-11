import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { fileURLToPath } from "url";
import { dirname } from "path";

// Repositories (infrastructure) — controllers depend on repository interfaces only
import {
  UserProfileRepository,
  UserSettingsRepository,
  UserDevicesRepository,
  AuthUsersRepository,
  PersonalRoomsRepository,
  RoomParticipantsRepository,
  DirectMessagesRepository,
  ChatsRepository,
  RoomsRepository,
  UserCalendarEventsRepository,
  SessionsRepository,
  MediaSessionsRepository,
} from "../infra/drizzle/repositories/index.js";
import {
  SocialAccountsRepository,
  AuthCredentialsRepository,
} from "../infra/drizzle/repositories/index.js";

/**
 * Resolve a display name from multiple sources: user profile, auth user row, social identities.
 * Returns a best-effort human name or falls back to email prefix or 'User'.
 */
function resolveDisplayName(profile = {}, authUser = {}, socialAccounts = []) {
  if (profile && profile.full_name) return profile.full_name;
  if (authUser && authUser.name) return authUser.name;

  const meta = authUser?.raw_user_meta_data || authUser?.user_metadata || {};
  if (meta && (meta.full_name || meta.name)) return meta.full_name || meta.name;

  // Some auth providers store identities array with display info
  const identities = authUser?.identities || meta?.identities || [];
  if (Array.isArray(identities) && identities.length > 0) {
    const id = identities[0];
    if (id && (id.full_name || id.name)) return id.full_name || id.name;
  }

  // Try social_accounts list (no rich metadata usually, but include provider id as fallback)
  if (Array.isArray(socialAccounts) && socialAccounts.length > 0) {
    const s = socialAccounts[0];
    if (s && s.provider_user_id) return `${s.provider}_${s.provider_user_id}`;
  }

  if (authUser && authUser.email) return authUser.email.split("@")[0];
  return "User";
}

/**
 * Resolve an avatar URL from multiple sources. Returns null when none found so caller
 * can render initials instead of a default image.
 */
function resolveAvatarUrl(profile = {}, authUser = {}, socialAccounts = []) {
  if (profile && profile.avatar_url) return profile.avatar_url;
  if (authUser && authUser.avatar_url) return authUser.avatar_url;

  const meta = authUser?.raw_user_meta_data || authUser?.user_metadata || {};
  if (meta && (meta.avatar_url || meta.picture))
    return meta.avatar_url || meta.picture;

  // Identities inside meta/authUser sometimes include picture/avatar
  const identities = authUser?.identities || meta?.identities || [];
  if (Array.isArray(identities) && identities.length > 0) {
    const id = identities[0];
    if (id && (id.avatar_url || id.picture)) return id.avatar_url || id.picture;
  }

  // Best-effort for some known providers: build GitHub avatar URL from provider_user_id
  if (Array.isArray(socialAccounts) && socialAccounts.length > 0) {
    const s = socialAccounts[0];
    if (s && s.provider === "github" && s.provider_user_id) {
      return `https://avatars.githubusercontent.com/${s.provider_user_id}`;
    }
  }

  return null;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// تكوين multer لرفع الصور
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadPath = path.join(
      __dirname,
      "../../client/public/assets/uploads/",
    );
    try {
      await fs.mkdir(uploadPath, { recursive: true });
      cb(null, uploadPath);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(
      null,
      file.fieldname + "-" + uniqueSuffix + path.extname(file.originalname),
    );
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|webp/;
  const extname = allowedTypes.test(
    path.extname(file.originalname).toLowerCase(),
  );
  const mimetype = allowedTypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    const errMsg = "يُسمح فقط بملفات الصور (jpeg, jpg, png, gif, webp)";
    cb(new Error(errMsg));
  }
};

export const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: fileFilter,
});

const userController = {
  async getProfile(req, res) {
    const userId = req.user.id;

    try {
      const {
        profile,
        connected_accounts,
        auth_user,
        auth_credentials,
        social_accounts,
      } = await userController.fetchProfileAndIdentityData(userId);

      res.json({
        success: true,
        profile: profile,
        connected_accounts: connected_accounts,
        auth_user: auth_user,
        auth_credentials: auth_credentials,
        social_accounts: social_accounts,
      });
    } catch (error) {
      console.error("Error fetching user profile:", error.message);
      const msg = "فشل في جلب الملف الشخصي.";
      if (req.accepts("html")) {
        return res.status(500).render("pages/errors/500", {
          user: req.user,
          message: msg,
        });
      }
      return res.status(500).json({
        success: false,
        profile: {},
        connected_accounts: [],
        message: msg,
      });
    }
  },

  async uploadAvatar(req, res) {
    try {
      if (!req.file) {
        const msg = "لم يتم اختيار ملف";
        if (req.accepts("html")) {
          return res.status(400).render("pages/errors/400", {
            user: req.user,
            message: msg,
          });
        }
        return res.status(400).json({ success: false, message: msg });
      }

      const userId = req.user.id;
      const avatarUrl = `/assets/uploads/${req.file.filename}`;

      // Find existing profile
      const existing = await UserProfileRepository.findByUserId(userId);

      if (existing) {
        await UserProfileRepository.update(existing.profile_id, {
          avatar_url: avatarUrl,
        });
      } else {
        await UserProfileRepository.create({
          user_id: userId,
          avatar_url: avatarUrl,
        });
      }

      res.json({
        success: true,
        message: "تم تحديث صورة الملف الشخصي بنجاح",
        avatar_url: avatarUrl,
      });
    } catch (error) {
      console.error("Error uploading avatar:", error);
      const msg = "فشل في تحميل الصورة";
      if (req.accepts("html")) {
        return res.status(500).render("pages/errors/500", {
          user: req.user,
          message: msg,
        });
      }
      return res.status(500).json({ success: false, message: msg });
    }
  },

  async uploadBanner(req, res) {
    try {
      if (!req.file) {
        const msg = "لم يتم اختيار ملف";
        if (req.accepts("html")) {
          return res.status(400).render("pages/errors/400", {
            user: req.user,
            message: msg,
          });
        }
        return res.status(400).json({ success: false, message: msg });
      }

      const userId = req.user.id;
      const bannerUrl = `/assets/uploads/${req.file.filename}`;
      const fullBannerUrl = bannerUrl;

      const existing = await UserProfileRepository.findByUserId(userId);

      if (existing) {
        await UserProfileRepository.update(existing.profile_id, {
          banner_url: bannerUrl,
        });
      } else {
        await UserProfileRepository.create({
          user_id: userId,
          banner_url: bannerUrl,
        });
      }

      res.json({
        success: true,
        message: "تم تحديث صورة البانر بنجاح",
        banner_url: bannerUrl,
        full_banner_url: fullBannerUrl,
      });
    } catch (error) {
      console.error("Error uploading banner:", error);
      const msg = "فشل في تحميل صورة البانر";
      if (req.accepts("html")) {
        return res.status(500).render("pages/errors/500", {
          user: req.user,
          message: msg,
        });
      }
      return res.status(500).json({ success: false, message: msg });
    }
  },

  async requestAccountDeletion(req, res) {
    try {
      const userId = req.user.id;
      const deletionDate = new Date();
      deletionDate.setDate(deletionDate.getDate() + 30);

      const existing = await UserProfileRepository.findByUserId(userId);

      if (existing) {
        await UserProfileRepository.update(existing.profile_id, {
          account_deletion_requested: true,
          deletion_scheduled_date: deletionDate.toISOString(),
        });
      } else {
        await UserProfileRepository.create({
          user_id: userId,
          account_deletion_requested: true,
          deletion_scheduled_date: deletionDate.toISOString(),
        });
      }

      const msg = "تم جدولة حذف الحساب بعد 30 يوماً";
      if (req.accepts("html")) {
        return res.render(
          "pages/user-dashboard/pages/settings/account-deletion",
          {
            user: req.user,
            message: msg,
            deletion_date: deletionDate,
          },
        );
      }
      return res.json({
        success: true,
        message: msg,
        deletion_date: deletionDate,
      });
    } catch (error) {
      console.error("Error requesting account deletion:", error);
      const msg = "فشل في جدولة حذف الحساب";
      if (req.accepts("html")) {
        return res.status(500).render("pages/errors/500", {
          user: req.user,
          message: msg,
        });
      }
      return res.status(500).json({ success: false, message: msg });
    }
  },

  async cancelAccountDeletion(req, res) {
    try {
      const userId = req.user.id;

      const existing = await UserProfileRepository.findByUserId(userId);

      if (existing) {
        await UserProfileRepository.update(existing.profile_id, {
          account_deletion_requested: false,
          deletion_scheduled_date: null,
        });
      }

      const msg = "تم إلغاء طلب حذف الحساب بنجاح";
      if (req.accepts("html")) {
        return res.render(
          "pages/user-dashboard/pages/settings/account-deletion",
          {
            user: req.user,
            message: msg,
          },
        );
      }
      return res.json({ success: true, message: msg });
    } catch (error) {
      console.error("Error canceling account deletion:", error);
      const msg = "فشل في إلغاء طلب حذف الحساب";
      if (req.accepts("html")) {
        return res.status(500).render("pages/errors/500", {
          user: req.user,
          message: msg,
        });
      }
      return res.status(500).json({ success: false, message: msg });
    }
  },

  async updateProfile(req, res) {
    try {
      const userId = req.user.id;
      const updates = req.body;

      delete updates.user_id;
      delete updates.profile_id;

      // إصلاح: التحقق من أن الطلب هو AJAX/JSON
      // Find or create profile
      let existing = await UserProfileRepository.findByUserId(userId);

      if (!existing) {
        const created = await UserProfileRepository.create({ user_id: userId });
        existing = created;
      }

      const updatedProfile = await UserProfileRepository.update(
        existing.profile_id,
        updates,
      );

      if (req.accepts("json")) {
        const msg = "تم تحديث الملف الشخصي بنجاح.";
        return res.json({
          success: true,
          message: msg,
          profile: updatedProfile,
        });
      }

      const msg = "تم تحديث الملف الشخصي بنجاح.";
      return res.render("pages/user-dashboard/pages/profile", {
        user: req.user,
        message: msg,
        profile: updatedProfile,
      });
    } catch (error) {
      console.error("Error updating user profile:", error.message);
      const msg = "فشل في تحديث الملف الشخصي.";

      if (req.accepts("json")) {
        return res.status(500).json({
          success: false,
          message: msg,
          error: error.message,
        });
      }

      return res.status(500).render("pages/errors/500", {
        user: req.user,
        message: msg,
      });
    }
  },

  async getConnectedAccounts(req, res) {
    try {
      const userId = req.user.id;

      const authRow = await AuthUsersRepository.findById(userId);
      const authData = authRow || {};
      const identities = authData.identities || [];

      res.json({
        success: true,
        connected_accounts: identities.map((identity) => ({
          provider: identity.provider,
          created_at: identity.created_at,
        })),
      });
    } catch (error) {
      console.error("Error fetching connected accounts:", error.message);
      const msg = "فشل في جلب الحسابات المرتبطة.";
      if (req.accepts("html")) {
        return res.status(500).render("pages/errors/500", {
          user: req.user,
          message: msg,
        });
      }
      return res.status(500).json({ success: false, message: msg });
    }
  },

  async deleteAccount(req, res) {
    const userId = req.user.id;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "معرف المستخدم غير موجود",
      });
    }

    try {
      console.log(`🗑️ Starting account deletion for user: ${userId}`);

      // إصلاح: ترتيب جديد لحذف الجداول مع تجنب القيود
      const deletionOrder = [
        // 1. حذف البيانات من الجداول التي لا تحتوي على قيود خارجية
        {
          table: "user_calendar_events",
          column: "user_id",
          repo: UserCalendarEventsRepository,
        },
        {
          table: "direct_messages",
          column: "sender_id",
          repo: DirectMessagesRepository,
        },
        {
          table: "direct_messages",
          column: "recipient_id",
          repo: DirectMessagesRepository,
        },
        {
          table: "room_participants",
          column: "user_id",
          repo: RoomParticipantsRepository,
        },

        // 2. تحديث الجداول التي تحتوي على قيود
        // تحديث الجداول بدلاً من الحذف لتجنب القيود
        {
          table: "chats",
          column: "created_by",
          action: "update",
          set: { created_by: null },
          repo: ChatsRepository,
        },
        {
          table: "rooms",
          column: "created_by",
          action: "update",
          set: { created_by: null, is_active: false },
          repo: RoomsRepository,
        },

        // 3. حذف البيانات الشخصية
        {
          table: "user_devices",
          column: "user_id",
          repo: UserDevicesRepository,
        },
        {
          table: "user_settings",
          column: "user_id",
          repo: UserSettingsRepository,
        },
        {
          table: "sessions",
          column: "user_id",
          repo: SessionsRepository,
        },
        {
          table: "social_accounts",
          column: "user_id",
          repo: SocialAccountsRepository,
        },
        {
          table: "auth_credentials",
          column: "user_id",
          repo: AuthCredentialsRepository,
        },
        {
          table: "personal_rooms",
          column: "user_id",
          repo: PersonalRoomsRepository,
        },
        {
          table: "user_profile",
          column: "user_id",
          repo: UserProfileRepository,
        },
      ];

      for (const {
        table,
        column,
        action = "delete",
        set = {},
        repo,
      } of deletionOrder) {
        console.log(`🗑️ Processing ${table} for user ${userId}`);

        try {
          if (!repo) {
            console.warn(`No repository defined for table ${table}, skipping`);
            continue;
          }

          // Prefer a findByUserId helper if available on the repository
          let rows;
          if (typeof repo.findByUserId === "function") {
            const r = await repo.findByUserId(userId);
            rows = Array.isArray(r) ? r : r ? [r] : [];
          } else if (typeof repo.findMany === "function") {
            rows = await repo.findMany({
              where: { [column]: userId },
              limit: 1000,
            });
          } else {
            rows = [];
          }

          if (action === "update") {
            for (const row of rows) {
              // infer primary key field name (common patterns)
              const idKey = Object.keys(row).find(
                (k) =>
                  k.endsWith("_id") ||
                  k === "id" ||
                  k === "chat_id" ||
                  k === "room_id",
              );
              if (idKey && typeof repo.update === "function") {
                await repo.update(row[idKey], set);
              }
            }
          } else {
            for (const row of rows) {
              const idKey = Object.keys(row).find(
                (k) =>
                  k.endsWith("_id") ||
                  k === "id" ||
                  k === "message_id" ||
                  k === "device_id",
              );
              if (idKey && typeof repo.delete === "function") {
                await repo.delete(row[idKey]);
              }
            }
          }
        } catch (err) {
          console.warn(`⚠️ Could not process ${table}:`, err?.message || err);
        }
      }

      // حذف المستخدم من نظام المصادقة
      try {
        await AuthUsersRepository.delete(userId);
      } catch (authError) {
        console.error("❌ Error deleting user from auth:", authError);
      }

      // مسح الكوكيز وجلسة المستخدم
      res.clearCookie("sb-access-token");
      res.clearCookie("sb-refresh-token");
      res.clearCookie("sb-access-token.0");
      res.clearCookie("sb-refresh-token.0");
      res.clearCookie("meeting.sid");

      console.log(`✅ Account deletion completed for user: ${userId}`);

      res.json({
        success: true,
        message: "تم حذف حسابك وجميع بياناتك بنجاح",
        redirect: "/",
      });
    } catch (error) {
      console.error("❌ Error in deleteAccount function:", error);
      res.status(500).json({
        success: false,
        message: "حدث خطأ أثناء حذف الحساب",
      });
    }
  },

  async fetchProfileAndIdentityData(userId) {
    let profile = {};
    let identities = [];
    let authUser = null;
    let credentials = null;
    let socialAccounts = [];

    try {
      // Auth user (from auth_users table)
      const authRow = await AuthUsersRepository.findById(userId);
      authUser = authRow || null;
      const userEmail = authUser?.email || null;

      // Profile (ensure exists)
      const existingProfile = await UserProfileRepository.findByUserId(userId);
      if (!existingProfile) {
        const newProfile = await UserProfileRepository.create({
          user_id: userId,
          email: userEmail,
          full_name: "",
          status: "متاح",
          privacy_setting: "public",
          user_role: "user",
        });
        profile = newProfile || {};
      } else {
        profile = existingProfile;
        if (!profile.email && userEmail) profile.email = userEmail;
      }

      // Identities: prefer explicit social_accounts table mappings
      socialAccounts = await SocialAccountsRepository.findByUserId(userId);
      identities = (authUser?.identities || [])
        .map((identity) => ({
          provider: identity.provider,
          created_at: identity.created_at,
        }))
        .concat(
          (socialAccounts || []).map((s) => ({
            provider: s.provider,
            created_at: s.created_at,
          })),
        );

      // Credentials row (if any)
      credentials = await AuthCredentialsRepository.findByUserId(userId);
      // Ensure profile contains a display name and avatar when missing
      try {
        const resolvedName = resolveDisplayName(
          profile,
          authUser,
          socialAccounts,
        );
        const resolvedAvatar = resolveAvatarUrl(
          profile,
          authUser,
          socialAccounts,
        );
        if (!profile.full_name && resolvedName)
          profile.full_name = resolvedName;
        if (!profile.avatar_url && resolvedAvatar)
          profile.avatar_url = resolvedAvatar;
      } catch (e) {
        // ignore
      }
    } catch (error) {
      console.error("❌ Critical error in fetchProfileAndIdentityData:", error);
    }

    return {
      profile: profile || {},
      connected_accounts: identities,
      auth_user: authUser,
      auth_credentials: credentials,
      social_accounts: socialAccounts || [],
    };
  },

  async checkRoomAccessAndDetermineRole(userId, roomId) {
    try {
      const roomOwner = await PersonalRoomsRepository.findById(roomId);

      if (roomOwner && roomOwner.user_id === userId) {
        console.log(
          `🎯 Access decision: JOIN_IMMEDIATELY { userType: 'host' }`,
        );
        return "host";
      } else {
        return "participant";
      }
    } catch (error) {
      console.error("Error in checkRoomAccessAndDetermineRole:", error);
      return "guest";
    }
  },

  async getUserSettings(req, res) {
    try {
      const userId = req.user.id;

      const { profile, userSettings, userDevices } =
        await fetchAllUserSettingsData(userId);

      res.json({
        success: true,
        settings: {
          ...userSettings,
          privacy_setting: profile.privacy_setting || "public",
        },
        profile: profile,
        devices: userDevices,
      });
    } catch (error) {
      console.error("Error getting user settings:", error);
      res.status(500).json({
        success: false,
        message: "فشل في جلب إعدادات المستخدم",
      });
    }
  },

  // Delete a single device (and associated media sessions). Also invalidate matching user sessions if possible.
  async deleteDevice(req, res) {
    try {
      const userId = req.user.id;
      const deviceId = req.params.id;

      if (!deviceId) {
        return res
          .status(400)
          .json({ success: false, message: "invalid_device_id" });
      }

      const device = await UserDevicesRepository.findById(deviceId);
      if (!device || String(device.user_id) !== String(userId)) {
        return res
          .status(404)
          .json({ success: false, message: "device_not_found" });
      }

      // Delete related media sessions that reference this device
      try {
        const mediaSessions = await MediaSessionsRepository.findMany({
          device_id: deviceId,
        });
        if (Array.isArray(mediaSessions) && mediaSessions.length > 0) {
          for (const ms of mediaSessions) {
            if (ms && ms.session_id) {
              await MediaSessionsRepository.delete(ms.session_id);
            }
          }
        }
      } catch (e) {
        // proceed even if media sessions cleanup fails
      }

      // Invalidate server-side sessions that belong to user and reference this device in session.data
      try {
        const sessions = await SessionsRepository.findByUserId(userId);
        if (Array.isArray(sessions)) {
          for (const s of sessions) {
            try {
              const data = s.data || {};
              if (
                data &&
                data.device_id &&
                String(data.device_id) === String(deviceId)
              ) {
                await SessionsRepository.delete(s.id);
              }
            } catch (e) {
              // ignore per-session errors
            }
          }
        }
      } catch (e) {
        // ignore sessions cleanup errors
      }

      // Finally remove the device record
      await UserDevicesRepository.delete(deviceId);

      return res.json({ success: true, message: "device_removed" });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "failed_remove_device" });
    }
  },

  // Sign out from all devices: remove device records, media sessions and server sessions for current user
  async signoutAll(req, res) {
    try {
      const userId = req.user.id;

      // Delete media sessions for this user
      try {
        const mediaSessions = await MediaSessionsRepository.findMany({
          user_id: userId,
        });
        if (Array.isArray(mediaSessions)) {
          for (const ms of mediaSessions) {
            if (ms && ms.session_id)
              await MediaSessionsRepository.delete(ms.session_id);
          }
        }
      } catch (e) {
        // continue even if cleanup fails
      }

      // Delete user devices
      try {
        const devices = await UserDevicesRepository.findByUserId(userId);
        if (Array.isArray(devices)) {
          for (const d of devices) {
            if (d && d.device_id)
              await UserDevicesRepository.delete(d.device_id);
          }
        }
      } catch (e) {
        // ignore device deletion errors
      }

      // Delete durable server sessions
      try {
        await SessionsRepository.deleteByUserId(userId);
      } catch (e) {
        // ignore
      }

      // Clear auth cookies for the current response
      try {
        res.clearCookie("sb-access-token");
        res.clearCookie("sb-refresh-token");
        res.clearCookie("session_id");
      } catch (e) {
        // ignore
      }

      return res.json({ success: true, message: "signed_out_all" });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "failed_signout_all" });
    }
  },
};

export const getCurrentUserProfile = async (req, res) => {
  try {
    const user = req.user;

    if (!user) {
      return res.status(401).json({
        success: false,
        error: "لم يتم العثور على بيانات المستخدم",
      });
    }

    // gather profile + auth + social info to pick best name/avatar
    const {
      profile: fetchedProfile,
      auth_user,
      social_accounts,
    } = await userController.fetchProfileAndIdentityData(user.id);

    const resolvedName = resolveDisplayName(
      fetchedProfile,
      auth_user,
      social_accounts,
    );
    const resolvedAvatar = resolveAvatarUrl(
      fetchedProfile,
      auth_user,
      social_accounts,
    );

    const userData = {
      id: user.id,
      email: user.email,
      name: resolvedName,
      full_name: fetchedProfile?.full_name || null,
      avatar_url: resolvedAvatar, // may be null -> client should render initials
      role: fetchedProfile?.user_role || auth_user?.role || null,
      is_authenticated: true,
    };

    console.log(`✅ Returning user data for: ${user.id}`, userData);

    res.json({
      success: true,
      ...userData,
    });
  } catch (error) {
    console.error("Error in getCurrentUserProfile:", error);
    res.status(500).json({
      success: false,
      error: "خطأ في جلب بيانات المستخدم",
    });
  }
};

/**
 * تجلب جميع إعدادات المستخدم والملف الشخصي والأجهزة النشطة.
 */
import {
  fetchAllUserSettingsData,
  updateUserSettings as updateUserSettingsHelper,
  createDefaultUserSettings,
} from "../utils/helpers.js";

// Route handler that wraps the helper so Express receives (req, res)
export const updateUserSettings = async (req, res) => {
  try {
    const userId = req?.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const data = req.body || {};
    const updated = await updateUserSettingsHelper(userId, data);

    return res.json({ success: true, settings: updated });
  } catch (error) {
    console.error("Error updating user settings (controller):", error);
    return res.status(500).json({
      success: false,
      message: "فشل في تحديث إعدادات المستخدم",
      error: error?.message || String(error),
    });
  }
};

// Re-export non-route helper functions for compatibility
export { fetchAllUserSettingsData, createDefaultUserSettings };

export const getUserSettings = userController.getUserSettings;
export const deleteAccount = userController.deleteAccount;
export default userController;
