// server/src/controllers/personalRoomController.js
import AccessDecisionEngine from "../services/meeting/accessDecisionEngine.js";
import InvitationService from "../services/meeting/invitationService.js";

// Repositories (infrastructure)
import {
  PersonalRoomsRepository,
  RoomsRepository,
  RoomParticipantsRepository,
  UserProfileRepository,
  AuthUsersRepository,
} from "../infra/drizzle/repositories/index.js";

// 🎯 دالة لتحديث حالة الغرفة (تشغيل/إيقاف)
export const toggleRoomActivity = async (req, res) => {
  const { roomSlug, isActive } = req.body;
  const userId = req.user.id;

  try {
    const rooms = await PersonalRoomsRepository.findMany({
      where: { room_slug: roomSlug, user_id: userId },
      limit: 1,
    });

    if (!rooms || rooms.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Room not found" });
    }

    const updated = await PersonalRoomsRepository.update(rooms[0].id, {
      is_active: isActive,
      updated_at: new Date(),
    });

    res.status(200).json({
      success: true,
      message: `Room status updated to ${isActive ? "active" : "offline"}`,
      roomData: updated,
    });
  } catch (error) {
    console.error("Error toggling room activity:", error);
    res
      .status(500)
      .json({ success: false, message: "Failed to update room status." });
  }
};

// دالة مساعدة لإنشاء slug آمن وفريد
const generateSafeSlug = (username, userId) => {
  if (!username) {
    return `user${userId.replace(/-/g, "").substring(0, 12)}`;
  }

  let slug = username
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/\.+/g, ".")
    .replace(/(^\.|\.$)/g, "")
    .replace(/-+/g, "-")
    .replace(/(^-|-$)/g, "");

  if (!slug) {
    slug = `user${userId.replace(/-/g, "").substring(0, 12)}`;
  }

  if (slug.length > 50) {
    slug = slug.substring(0, 50);
  }

  return slug;
};

// دالة التحقق من صحة الإعدادات
const validateRoomSettings = (settings) => {
  if (settings.password_enabled && settings.password) {
    if (settings.password.length < 4) {
      return { success: false, error: "كلمة المرور يجب أن لا تقل عن 4 خانات" };
    }
  }
  return { success: true };
};

export const personalRoomController = {
  async updateSingleSetting(req, res) {
    try {
      const userId = req.user.id;
      const { setting, value } = req.body;

      const allowedSettings = [
        "password_enabled",
        "password",
        "permissions",
        "mute_on_join",
        "audio_enabled",
        "video_enabled",
        "waiting_room_enabled",
        "allow_guests",
        "chat_enabled",
        "max_participants",
        "recording_enabled",
        "hide_video_on_join",
      ];

      const settingKey = setting;

      if (!allowedSettings.includes(settingKey)) {
        return res
          .status(400)
          .json({ success: false, error: "Invalid setting name" });
      }

      const rooms = await PersonalRoomsRepository.findMany({
        where: { user_id: userId },
        limit: 1,
      });
      if (!rooms || rooms.length === 0) {
        return res
          .status(404)
          .json({ success: false, error: "Personal room not found" });
      }

      const currentRoom = rooms[0];
      const updatedSettings = {
        ...(currentRoom.room_settings || {}),
        [settingKey]: value,
      };

      const updated = await PersonalRoomsRepository.update(currentRoom.id, {
        room_settings: updatedSettings,
        updated_at: new Date(),
      });

      res.json({
        success: true,
        message: "Setting updated successfully",
        personalRoom: updated,
      });
    } catch (error) {
      console.error("Error updating single setting:", error);
      res.status(500).json({ success: false, error: error.message });
    }
  },

  // إنشاء أو جلب الغرفة الشخصية
  async createOrGetRoom(req, res) {
    try {
      const user = req.user;
      if (!user || !user.id) {
        console.error("⚠️ ERROR: Cannot create room, req.user is missing ID.");
        return res
          .status(401)
          .json({ error: "Authentication required to create room." });
      }

      const userId = user.id;
      const userName =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email ||
        `User ${userId.substring(0, 4)}`;
      const slug = generateSafeSlug(userName, userId);

      if (!slug || slug.length < 3) {
        console.error(
          "⚠️ ERROR: Generated room_slug is invalid or too short:",
          slug,
        );
        return res
          .status(500)
          .json({ error: "Failed to generate a valid room identifier." });
      }

      const existing = await PersonalRoomsRepository.findMany({
        where: { user_id: userId },
        limit: 1,
      });
      if (existing && existing.length > 0) {
        const room = existing[0];
        return res.json({
          success: true,
          personalRoom: {
            ...room,
            permanent_link: `${
              process.env.CLIENT_URL || process.env.BASE_URL
            }/room/${room.room_slug}`,
          },
          isNew: false,
        });
      }

      const defaultSettings = {
        password_enabled: false,
        password: "",
        permissions: "open",
        audio_enabled: true,
        video_enabled: true,
        waiting_room_enabled: false,
        mute_on_join: false,
        hide_video_on_join: false,
        max_participants: 100,
        allow_guests: true,
        recording_enabled: false,
        chat_enabled: true,
      };

      const roomData = {
        user_id: userId,
        room_slug: slug,
        room_settings: defaultSettings,
        is_active: true,
        participant_count: 0,
        created_at: new Date(),
        updated_at: new Date(),
      };

      let finalSlug = slug;
      let attempts = 0;
      let createdRoom;

      while (attempts < 5) {
        try {
          roomData.room_slug = finalSlug;
          createdRoom = await PersonalRoomsRepository.create(roomData);
          break;
        } catch (e) {
          // unique constraint handling
          if (
            e?.code === "P2002" ||
            e?.code === "23505" ||
            e?.meta?.target?.includes?.("room_slug")
          ) {
            attempts++;
            finalSlug = `${slug}-${Math.random().toString(36).substring(2, 6)}`;
            continue;
          }
          throw e;
        }
      }

      if (!createdRoom)
        throw new Error(
          "Failed to create personal room after multiple attempts",
        );

      // Ensure a corresponding `rooms` row exists for this personal room
      try {
        const roomEntry = await RoomsRepository.create({
          created_by: userId,
          title: `${userName} (Personal Room)`,
          room_type: "personal",
          is_personal_room: true,
          is_active: true,
          slug: createdRoom.room_slug,
          max_participants: roomData.max_participants || 100,
          created_at: new Date(),
          updated_at: new Date(),
        });

        // update user profile to point to the rooms.room_id (per schema)
        try {
          const profile = await UserProfileRepository.findByUserId(userId);
          if (profile) {
            await UserProfileRepository.update(profile.profile_id, {
              personal_room_id: roomEntry.room_id,
            });
          }
        } catch (profileError) {
          console.warn(
            "⚠️ Warning: Error updating user profile with room id:",
            profileError.message || profileError,
          );
        }
      } catch (roomCreateErr) {
        console.warn(
          "⚠️ Warning: Failed to create rooms entry for personal room:",
          roomCreateErr?.message || roomCreateErr,
        );
      }

      return res.json({
        success: true,
        personalRoom: {
          ...createdRoom,
          permanent_link: `${
            process.env.CLIENT_URL || process.env.BASE_URL
          }/room/${createdRoom.room_slug}`,
        },
        isNew: true,
      });
    } catch (error) {
      console.error("🚨 CRITICAL ERROR in createOrGetRoom:", error);
      return res.status(500).json({
        error: "Database error during room creation.",
        details: error.message,
      });
    }
  },

  // الحصول على معلومات الغرفة الشخصية
  async getPersonalRoom(req, res) {
    try {
      if (!req.user || !req.user.id) {
        return res
          .status(401)
          .json({ success: false, message: "Unauthenticated" });
      }

      const userId = req.user.id;

      let username = req.user.user_metadata?.user_name || req.user.email;

      try {
        const profile = await UserProfileRepository.findByUserId(userId);
        if (profile) username = profile.full_name || username;
      } catch (e) {
        console.warn(
          "Could not fetch user_profile for username fallback",
          e?.message || e,
        );
      }

      const { room, isNew } =
        await personalRoomController.getOrCreatePersonalRoom(userId, {
          username,
        });

      const host = req.get("host");
      const protocol = req.protocol;
      const permanentLink = `${protocol}://${host}/room/${room.room_slug}`;

      const roomWithLink = { ...room, permanent_link: permanentLink };

      return res.json({
        success: true,
        personalRoom: roomWithLink,
        isNew,
        message: isNew ? "Personal room created" : "Personal room fetched",
      });
    } catch (error) {
      console.error("Error fetching personal room:", error);
      return res
        .status(500)
        .json({ success: false, message: "Internal server error" });
    }
  },

  // تحديث إعدادات الغرفة
  async updateRoomSettings(req, res) {
    const userId = req.user.id;
    const { settings } = req.body;

    const validation = validateRoomSettings(settings);
    if (!validation.success)
      return res.status(400).json({ success: false, error: validation.error });

    try {
      const allowedSettings = [
        "password_enabled",
        "password",
        "permissions",
        "mute_on_join",
        "audio_enabled",
        "video_enabled",
        "waiting_room_enabled",
        "allow_guests",
        "chat_enabled",
        "max_participants",
        "recording_enabled",
        "hide_video_on_join",
      ];

      const newSettings = {};
      for (const key of allowedSettings)
        if (Object.prototype.hasOwnProperty.call(settings, key))
          newSettings[key] = settings[key];

      if (!newSettings.password_enabled) newSettings.password = "";

      const rooms = await PersonalRoomsRepository.findMany({
        where: { user_id: userId },
        limit: 1,
      });
      if (!rooms || rooms.length === 0)
        return res
          .status(404)
          .json({ success: false, error: "Personal room not found" });

      const updated = await PersonalRoomsRepository.update(rooms[0].id, {
        room_settings: { ...(rooms[0].room_settings || {}), ...newSettings },
        updated_at: new Date(),
      });

      res.json({ success: true, personalRoom: updated });
    } catch (error) {
      console.error("Error updating personal room settings:", error);
      res.status(500).json({
        success: false,
        error: "فشل تحديث إعدادات الغرفة: " + (error.message || error),
      });
    }
  },

  // joinPersonalRoom
  async joinPersonalRoom(req, res) {
    try {
      const { guestName, invitationToken, password, guestSessionId, roomId } =
        req.body;
      const roomSlug = req.params.slug || roomId || req.body.roomSlug;

      console.log(`🔎 Attempting to join personal room: ${roomSlug}`, {
        guestName,
        guestSessionId,
        hasUser: !!req.user,
      });

      let room;

      if (roomSlug && roomSlug.length === 36) {
        const roomData = await RoomsRepository.findById(roomSlug);
        if (!roomData)
          return res
            .status(404)
            .json({ success: false, error: "الغرفة غير موجودة" });

        const creatorProfile = await UserProfileRepository.findByUserId(
          roomData.created_by,
        );
        room = { ...roomData, user_profile: creatorProfile };
      } else {
        const personalRooms = await PersonalRoomsRepository.findMany({
          where: { room_slug: roomSlug },
          limit: 1,
        });
        if (!personalRooms || personalRooms.length === 0)
          return res
            .status(404)
            .json({ success: false, error: "الغرفة غير موجودة" });

        const personalRoom = personalRooms[0];
        const roomsArr = await RoomsRepository.findMany({
          where: { created_by: personalRoom.user_id, is_personal_room: true },
          limit: 1,
        });
        const roomData = roomsArr && roomsArr[0];
        if (!roomData)
          return res
            .status(404)
            .json({ success: false, error: "الغرفة غير موجودة" });

        const creatorProfileArr = await UserProfileRepository.findMany({
          where: { user_id: roomData.created_by },
          limit: 1,
        });
        const creatorProfile = creatorProfileArr && creatorProfileArr[0];
        room = { ...roomData, user_profile: creatorProfile };
      }

      const effectiveUserId = req.user?.id || guestSessionId;

      console.log("🎯 Room found, determining access:", {
        roomId: room.room_id,
        effectiveUserId,
        guestName,
      });

      const accessResult = await AccessDecisionEngine.determineAccess(
        room.room_id,
        effectiveUserId,
        invitationToken,
        { passwordVerified: !!password },
        guestName,
      );

      console.log("🎯 Access decision result:", accessResult);

      switch (accessResult.action) {
        case "JOIN_IMMEDIATELY":
          return res.json({
            success: true,
            action: "JOIN_IMMEDIATELY",
            redirectUrl: `/room/${room.room_id}`,
            permissions: accessResult.permissions,
            userType: accessResult.userType,
            guestSessionId: guestSessionId,
          });

        case "WAITING_ROOM":
          if (
            typeof WaitingRoomService !== "undefined" &&
            WaitingRoomService.addToWaitingRoom
          ) {
            await WaitingRoomService.addToWaitingRoom(
              room.room_id,
              effectiveUserId,
              guestName,
              invitationToken,
            );
          }

          const io = req.app.get("io");
          if (io)
            io.to(`host-${room.room_id}`).emit("new-waiting-participant", {
              participantId: effectiveUserId,
              guestName: guestName,
              timestamp: new Date().toISOString(),
            });

          return res.json({
            success: true,
            action: "WAITING_ROOM",
            redirectUrl: `/room/${room.room_id}/waiting`,
            message: "تم إضافتك إلى غرفة الانتظار",
            guestSessionId: guestSessionId,
          });

        case "REQUIRE_PASSWORD":
          return res.json({
            success: true,
            action: "REQUIRE_PASSWORD",
            requiresPassword: true,
          });

        case "BLOCKED":
          return res.status(403).json({
            success: false,
            error:
              accessResult.reason || "غير مصرح لك بالانضمام إلى هذه الغرفة",
          });

        default:
          return res.status(403).json({
            success: false,
            error: "غير مصرح لك بالانضمام إلى هذه الغرفة",
          });
      }
    } catch (error) {
      console.error("❌ Error joining personal room:", error);
      res
        .status(500)
        .json({ success: false, error: "فشل في الانضمام إلى الغرفة" });
    }
  },

  // 📍 إنشاء دعوة للغرفة الشخصية
  async createInvitation(req, res) {
    try {
      const userId = req.user.id;
      const { email, expiresInHours = 24 } = req.body;

      const personalRooms = await PersonalRoomsRepository.findMany({
        where: { user_id: userId },
        limit: 1,
      });
      if (!personalRooms || personalRooms.length === 0) {
        return res
          .status(404)
          .json({ success: false, error: "لم يتم العثور على غرفة شخصية" });
      }

      const roomsArr = await RoomsRepository.findMany({
        where: { created_by: userId, is_personal_room: true },
        limit: 1,
      });
      const room = roomsArr && roomsArr[0];
      if (!room)
        return res
          .status(404)
          .json({ success: false, error: "لم يتم العثور على غرفة مرتبطة" });

      const invitation = await InvitationService.createInvitation(
        room.room_id,
        userId,
        email,
        expiresInHours,
      );

      res.json({ success: true, invitation, message: "تم إنشاء الدعوة بنجاح" });
    } catch (error) {
      console.error("Error creating invitation:", error);
      res.status(500).json({ success: false, error: "فشل في إنشاء الدعوة" });
    }
  },

  // 📍 الحصول على إحصائيات الغرفة
  async getRoomStats(req, res) {
    try {
      const userId = req.user.id;

      const personalRooms = await PersonalRoomsRepository.findMany({
        where: { user_id: userId },
        limit: 1,
      });
      if (!personalRooms || personalRooms.length === 0)
        return res
          .status(404)
          .json({ success: false, error: "لم يتم العثور على غرفة شخصية" });

      const personalRoom = personalRooms[0];

      const roomsArr = await RoomsRepository.findMany({
        where: { created_by: userId, is_personal_room: true },
        limit: 1,
      });
      const room = roomsArr && roomsArr[0];

      let recentMeetings = [];
      if (room) {
        const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const meetings = await RoomParticipantsRepository.findMany({
          where: { room_id: room.room_id, join_time: { gte: since } },
          limit: 1000,
        });
        recentMeetings = meetings || [];
      }

      res.json({
        success: true,
        stats: {
          totalParticipants: recentMeetings.length,
          activeParticipants: personalRoom.participant_count,
          roomActivity: personalRoom.is_active ? "نشطة" : "غير نشطة",
          lastActivated: personalRoom.last_activated_at,
          meetingsThisWeek: recentMeetings.length,
        },
      });
    } catch (error) {
      console.error("Error getting room stats:", error);
      res
        .status(500)
        .json({ success: false, error: "فشل في جلب إحصائيات الغرفة" });
    }
  },

  // التحقق من صلاحيات الدخول
  async checkRoomPermissions(room, user) {
    const settings = room.room_settings || {};

    if (settings.permissions === "open") return { allowed: true };
    if (settings.permissions === "restricted") {
      if (!user)
        return { allowed: false, message: "هذه الغرفة تتطلب تسجيل الدخول." };
      return { allowed: true };
    }
    if (settings.permissions === "approval") {
      if (!user)
        return {
          allowed: false,
          message: "هذه الغرفة تتطلب تسجيل الدخول وموافقة المضيف.",
        };
      return {
        allowed: true,
        requiresWaitingRoom: settings.waiting_room_enabled,
      };
    }
    if (settings.password_enabled && settings.password)
      return { allowed: false, requiresPassword: true };
    return { allowed: true };
  },

  // التحقق من كلمة مرور الغرفة
  async verifyRoomPassword(req, res) {
    try {
      const { roomSlug, password } = req.body;

      const rooms = await PersonalRoomsRepository.findMany({
        where: { room_slug: roomSlug },
        limit: 1,
      });
      if (!rooms || rooms.length === 0)
        return res.status(404).json({ error: "الغرفة غير موجودة" });

      const settings = rooms[0].room_settings || {};
      if (!settings.password_enabled || settings.password !== password)
        return res.status(401).json({ error: "كلمة المرور غير صحيحة" });

      res.json({ success: true });
    } catch (error) {
      console.error("Error in verifyRoomPassword:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  },

  // جلب حالة الغرفة (للعرض في لوة التحكم)
  async getRoomStatus(req, res) {
    try {
      const user = req.user;
      if (!user)
        return res.status(401).json({ error: "Authentication required" });

      const rooms = await PersonalRoomsRepository.findMany({
        where: { user_id: user.id },
        limit: 1,
      });
      if (!rooms || rooms.length === 0)
        return res.status(404).json({ error: "Room not found" });

      const room = rooms[0];

      let status = "empty";
      if (room.participant_count > 0)
        status =
          room.participant_count === 1
            ? "active"
            : `active_with_${room.participant_count}`;

      res.json({
        status,
        isActive: room.is_active,
        participantCount: room.participant_count,
        roomSlug: room.room_slug,
        settings: room.room_settings,
      });
    } catch (error) {
      console.error("Error in getRoomStatus:", error);
      res.status(500).json({ error: "Failed to get room status" });
    }
  },

  // ✅ إضافة دوال جديدة لإدارة حالة الغرفة والمشاركين
  async updateRoomActivity(req, res) {
    try {
      const { roomId, isActive } = req.body;
      const user = req.user;
      if (!user)
        return res.status(401).json({ error: "Authentication required" });

      const rooms = await PersonalRoomsRepository.findMany({
        where: { id: roomId, user_id: user.id },
        limit: 1,
      });
      if (!rooms || rooms.length === 0)
        return res.status(404).json({ error: "Room not found" });

      await PersonalRoomsRepository.update(roomId, {
        is_active: isActive,
        updated_at: new Date(),
      });

      res.json({
        success: true,
        message: `Room ${isActive ? "activated" : "deactivated"} successfully`,
      });
    } catch (error) {
      console.error("Error updating room activity:", error);
      res.status(500).json({ error: "Failed to update room activity" });
    }
  },

  async updateParticipantCount(req, res) {
    try {
      const { roomId, count } = req.body;
      const user = req.user;
      if (!user)
        return res.status(401).json({ error: "Authentication required" });

      const rooms = await PersonalRoomsRepository.findMany({
        where: { id: roomId, user_id: user.id },
        limit: 1,
      });
      if (!rooms || rooms.length === 0)
        return res.status(404).json({ error: "Room not found" });

      await PersonalRoomsRepository.update(roomId, {
        participant_count: count,
        updated_at: new Date(),
      });

      res.json({
        success: true,
        message: `Participant count updated to ${count}`,
      });
    } catch (error) {
      console.error("Error updating participant count:", error);
      res.status(500).json({ error: "Failed to update participant count" });
    }
  },

  async getOrCreatePersonalRoom(userId, userMetadata = {}) {
    try {
      if (!userId) throw new Error("User ID is required");

      const existing = await PersonalRoomsRepository.findMany({
        where: { user_id: userId },
        limit: 1,
      });
      if (existing && existing.length > 0)
        return { room: existing[0], isNew: false };

      const username =
        userMetadata.username ||
        userMetadata.name ||
        userMetadata.full_name ||
        userMetadata.email?.split("@")[0] ||
        `user${userId.substring(0, 8)}`;

      let baseSlug = generateSafeSlug(username, userId);
      if (!baseSlug || baseSlug.trim() === "")
        baseSlug = `user${userId.replace(/-/g, "").substring(0, 12)}`;

      const defaultSettings = {
        password_enabled: false,
        password: "",
        permissions: "open",
        audio_enabled: true,
        video_enabled: true,
        waiting_room_enabled: false,
        mute_on_join: false,
        hide_video_on_join: false,
        max_participants: 100,
        allow_guests: true,
        recording_enabled: false,
        chat_enabled: true,
      };

      const roomData = {
        user_id: userId,
        room_slug: baseSlug,
        room_settings: defaultSettings,
        is_active: true,
        participant_count: 0,
        created_at: new Date(),
        updated_at: new Date(),
      };

      let finalSlug = baseSlug;
      let attempts = 0;
      let createdRoom;

      while (attempts < 5) {
        try {
          roomData.room_slug = finalSlug;
          createdRoom = await PersonalRoomsRepository.create(roomData);
          break;
        } catch (e) {
          if (
            e?.code === "P2002" ||
            e?.code === "23505" ||
            e?.meta?.target?.includes?.("room_slug")
          ) {
            attempts++;
            finalSlug = `${baseSlug}-${Math.random()
              .toString(36)
              .substring(2, 6)}`;
            continue;
          }
          throw e;
        }
      }

      if (!createdRoom)
        throw new Error(
          "Failed to create personal room after multiple attempts",
        );

      // Also ensure a rooms entry exists and update user_profile.personal_room_id
      try {
        const roomEntry = await RoomsRepository.create({
          created_by: userId,
          title: `${username} (Personal Room)`,
          room_type: "personal",
          is_personal_room: true,
          is_active: true,
          slug: createdRoom.room_slug,
          max_participants: roomData.max_participants || 100,
          created_at: new Date(),
          updated_at: new Date(),
        });

        try {
          const profile = await UserProfileRepository.findByUserId(userId);
          if (profile) {
            await UserProfileRepository.update(profile.profile_id, {
              personal_room_id: roomEntry.room_id,
            });
          }
        } catch (pe) {
          console.warn(
            "Warning: could not update user_profile with room id",
            pe?.message || pe,
          );
        }
      } catch (roomErr) {
        console.warn(
          "Warning: failed to create rooms row for personal room:",
          roomErr?.message || roomErr,
        );
      }

      return { room: createdRoom, isNew: true };
    } catch (error) {
      console.error("Error in getOrCreatePersonalRoom:", {
        message: error.message,
        userId,
        stack: error.stack,
      });
      throw error;
    }
  },
};

// 🎯 دالة مساعدة لتحميل محتوى الغرفة الشخصية
export const getPersonalRoomData = async (req, res) => {
  try {
    if (!req.user || !req.user.id)
      return res
        .status(401)
        .json({ success: false, message: "Unauthenticated" });

    const userId = req.user.id;

    const rooms = await PersonalRoomsRepository.findMany({
      where: { user_id: userId },
      limit: 1,
    });
    if (!rooms || rooms.length === 0)
      return res
        .status(404)
        .json({ success: false, message: "Personal room not found" });

    const personalRoom = rooms[0];

    let userFullName = req.user.user_metadata?.full_name || req.user.email;
    try {
      const profiles = await UserProfileModel.findMany({
        where: { user_id: userId },
        limit: 1,
      });
      if (profiles && profiles[0])
        userFullName = profiles[0].full_name || userFullName;
    } catch (e) {
      console.warn(
        "Could not fetch user_profile for username fallback",
        e?.message || e,
      );
    }

    const host = req.get("host");
    const protocol = req.protocol;
    personalRoom.user_full_name = userFullName;
    personalRoom.permanent_link = `${protocol}://${host}/room/${personalRoom.room_slug}`;

    res.json({
      success: true,
      personalRoom: personalRoom,
      user: { full_name: userFullName },
    });
  } catch (error) {
    console.error("Error in getPersonalRoomData:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getPersonalRoomContent = async (req, res) => {
  try {
    if (!req.user || !req.user.id)
      return res
        .status(401)
        .json({ success: false, message: "Unauthenticated" });

    const userId = req.user.id;

    const rooms = await PersonalRoomsRepository.findMany({
      where: { user_id: userId },
      limit: 1,
    });
    if (!rooms || rooms.length === 0)
      return res
        .status(404)
        .json({ success: false, message: "Personal room not found" });

    const personalRoom = rooms[0];

    let userFullName = req.user.user_metadata?.full_name || req.user.email;
    try {
      const profiles = await UserProfileRepository.findMany({
        where: { user_id: userId },
        limit: 1,
      });
      if (profiles && profiles[0])
        userFullName = profiles[0].full_name || userFullName;
    } catch (e) {
      console.warn(
        "Could not fetch user_profile for username fallback",
        e?.message || e,
      );
    }

    personalRoom.user_full_name = userFullName;
    const host = req.get("host");
    const protocol = req.protocol;
    personalRoom.permanent_link = `${protocol}://${host}/room/${personalRoom.room_slug}`;

    const ejs = await import("ejs");
    const htmlContent = await ejs.renderFile(
      "views/pages/dashboard/personal-room-content.ejs",
      { personalRoom: personalRoom, user: req.user },
    );

    res.json({
      success: true,
      htmlContent: htmlContent,
      roomData: personalRoom,
    });
  } catch (error) {
    console.error("Error in getPersonalRoomContent:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateSingleSetting = async (req, res) => {
  try {
    const userId = req.user.id;
    const { setting, value } = req.body;

    const allowedSettings = [
      "password_enabled",
      "password",
      "permissions",
      "mute_on_join",
      "audio_enabled",
      "video_enabled",
      "waiting_room_enabled",
      "allow_guests",
      "chat_enabled",
      "max_participants",
      "recording_enabled",
      "hide_video_on_join",
    ];

    // Accept camelCase or snake_case by normalizing
    const normalize = (s) => s.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
    let key = setting;
    if (!allowedSettings.includes(key)) {
      const alt = normalize(setting);
      if (allowedSettings.includes(alt)) key = alt;
    }

    if (!allowedSettings.includes(key)) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid setting name" });
    }

    const rooms = await PersonalRoomsRepository.findMany({
      where: { user_id: userId },
      limit: 1,
    });
    if (!rooms || rooms.length === 0)
      return res
        .status(404)
        .json({ success: false, message: "Personal room not found" });

    const currentRoom = rooms[0];
    const updatedSettings = {
      ...(currentRoom.room_settings || {}),
      [key]: value,
    };

    const updated = await PersonalRoomsRepository.update(currentRoom.id, {
      room_settings: updatedSettings,
      updated_at: new Date(),
    });

    res.json({
      success: true,
      message: "Setting updated successfully",
      personalRoom: updated,
    });
  } catch (error) {
    console.error("Error updating single setting:", error);
    res.status(500).json({ success: false, error: error.message });
  }
};
