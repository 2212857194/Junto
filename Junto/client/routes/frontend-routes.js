import express from "express";
const router = express.Router();
import requireAuth from "../../server/src/middleware/auth/requireAuth.js";
import { redirectBasedOnRole } from "../../server/src/middleware/roleMiddleware.js";
import authController from "../../server/src/controllers/authController.js";
import userController from "../../server/src/controllers/userController.js";
import CalendarController from "../../server/src/controllers/calendarController.js";
import UserSettingsRepository from "../../server/src/infra/drizzle/repositories/UserSettingsRepository.js";
import PersonalRoomsRepository from "../../server/src/infra/drizzle/repositories/PersonalRoomsRepository.js";
import ChatsRepository from "../../server/src/infra/drizzle/repositories/ChatsRepository.js";
import MessagesRepository from "../../server/src/infra/drizzle/repositories/MessagesRepository.js";
import DirectMessagesRepository from "../../server/src/infra/drizzle/repositories/DirectMessagesRepository.js";
import UserProfileRepository from "../../server/src/infra/drizzle/repositories/UserProfileRepository.js";
import WorkspacesRepository from "../../server/src/infra/drizzle/repositories/WorkspacesRepository.js";

router.use(redirectBasedOnRole);

router.get("/", (req, res) => {
  if (req.user) {
    return res.redirect("/user-dashboard");
  }

  res.render("pages/home", {
    title: "Junto - Home",
    user: req.user,
  });
});

// /home is deprecated — redirect to canonical routes
router.get("/home", (req, res) => {
  // if logged in -> user dashboard, else -> public home
  if (req.user) return res.redirect("/user-dashboard");
  return res.redirect("/");
});

router.get("/user-dashboard", requireAuth, async (req, res) => {
  try {
    console.debug(
      "[debug/user-dashboard] incoming cookies:",
      req.headers.cookie || null,
    );
    console.debug(
      "[debug/user-dashboard] req.user present:",
      !!req.user,
      req.user && { id: req.user.id, email: req.user.email },
    );

    const dashboardData = await fetchAllDashboardData(req.user.id);

    renderUserDashboardComponent(req, res, null, {
      title: "Junto - Dashboard",
      dashboardData: dashboardData,
    });
  } catch (error) {
    console.error("❌ خطأ في تحميل لوحة التحكم:", error);
    res.status(500).render("pages/errors/500", {
      user: req.user,
      message: "فشل في تحميل لوحة التحكم",
    });
  }
});

router.get("/user-dashboard/profile", requireAuth, async (req, res) => {
  try {
    const { profile, connected_accounts } =
      await userController.fetchProfileAndIdentityData(req.user.id);

    return renderUserDashboardComponent(req, res, "profile", {
      title: "Junto - Profile",
      profile: profile || {},
      connected_accounts: connected_accounts || [],
    });
  } catch (error) {
    console.error("Error rendering profile page (SSR):", error.message);
    return renderUserDashboardComponent(req, res, "profile", {
      title: "Junto - Profile",
      profile: {},
      connected_accounts: [],
      error: "فشل في تحميل الملف الشخصي. يرجى المحاولة لاحقاً.",
    });
  }
});

router.get("/user-dashboard/personal-room", requireAuth, async (req, res) => {
  try {
    const defaultRoomSettings = {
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

    renderUserDashboardComponent(req, res, "personal-room", {
      title: "Junto - Personal Room",
      roomSettings: defaultRoomSettings,
    });
  } catch (error) {
    console.error("Error in /user-dashboard/personal-room route:", error);
    res.status(500).render("pages/errors/500", {
      user: req.user,
      message: "Failed to load personal room",
    });
  }
});

router.get("/user-dashboard/calendar", requireAuth, async (req, res) => {
  try {
    let userSettings = {};
    let userData = {};

    try {
      userSettings = await fetchUserSettings(req.user.id);
      userData = {
        id: req.user.id,
        email: req.user.email,
        name: req.user.user_metadata?.name || req.user.email,
      };
    } catch (error) {
      console.error("❌ Failed to fetch user data:", error);
      userData = {
        id: req.user?.id || "guest",
        email: req.user?.email || "guest@example.com",
        name: "Guest User",
      };
    }

    renderUserDashboardComponent(req, res, "calendar", {
      title: "Junto - Calendar",
      userSettings: userSettings,
      userData: userData,
    });
  } catch (error) {
    console.error("❌ Error loading calendar:", error);
    res.status(500).render("pages/errors/500", {
      user: req.user,
      message: "Failed to load calendar",
    });
  }
});

router.get("/user-dashboard/workspace", requireAuth, (req, res) => {
  renderUserDashboardComponent(req, res, "workspace", {
    title: "Junto - Workspaces",
  });
});

router.get(
  "/user-dashboard/workspace/:workspaceId",
  requireAuth,
  async (req, res) => {
    try {
      const workspaceId = req.params.workspaceId;
      renderUserDashboardComponent(req, res, "workspace-dashboard", {
        title: "Junto - Workspace Dashboard",
        workspaceId: workspaceId,
        currentPath: "workspace", // هذا مهم للتظليل في sidebar
        workspaceName: null, // سيتم تحميلها من الجانب العميل
      });
    } catch (error) {
      console.error("Error loading workspace dashboard:", error);
      res.redirect("/user-dashboard/workspace?error=failed_to_load_workspace");
    }
  },
);

router.get("/workspace/:id/dashboard", requireAuth, async (req, res) => {
  try {
    const workspaceId = req.params.id;

    const workspaceResponse = await fetch(
      `${process.env.BASE_URL}/api/workspaces/${workspaceId}`,
      {
        headers: {
          Authorization: `Bearer ${req.cookies["sb-access-token"]}`,
        },
      },
    );

    if (!workspaceResponse.ok) {
      return res.status(404).render("pages/errors/404", {
        user: req.user,
        title: "Workspace Not Found",
      });
    }

    const workspaceData = await workspaceResponse.json();

    res.render("pages/workspace/workspace-dashboard", {
      title: `${workspaceData.workspace.name} - Junto`,
      workspace: workspaceData.workspace,
      user: req.user,
    });
  } catch (error) {
    console.error("Error loading workspace dashboard:", error);
    res.status(500).render("pages/errors/500", {
      user: req.user,
      message: "Failed to load workspace",
    });
  }
});

router.get("/user-dashboard/create-room", requireAuth, (req, res) => {
  renderUserDashboardComponent(req, res, "meeting/create-room", {
    title: "Junto - Create Meeting",
  });
});

router.get("/user-dashboard/upcoming-meeting", requireAuth, (req, res) => {
  renderUserDashboardComponent(req, res, "upcoming-meeting", {
    title: "Junto - Upcoming",
  });
});

router.get("/user-dashboard/previous-meeting", requireAuth, (req, res) => {
  renderUserDashboardComponent(req, res, "previous-meeting", {
    title: "Junto - Previous",
  });
});

router.get("/user-dashboard/settings", requireAuth, async (req, res) => {
  try {
    const dashboardData = await fetchAllDashboardData(req.user.id);

    // استخدام renderUserDashboardComponent بدلاً من renderDashboardPage
    return renderUserDashboardComponent(req, res, "settings", {
      title: "إعدادات المستخدم",
      dashboardData: dashboardData,
      profile: dashboardData.profile,
      userSettings: dashboardData.userSettings,
      userDevices: dashboardData.userDevices,
    });
  } catch (error) {
    console.error("Error loading user settings page:", error);
    req.flash("error", "فشل تحميل صفحة الإعدادات.");
    res.redirect("/user-dashboard");
  }
});

router.get("/user-dashboard/chat", requireAuth, async (req, res) => {
  try {
    // يمكنك استدعاء دالة جلب بيانات لوحة التحكم (fetchAllDashboardData) إذا لزم الأمر
    const dashboardData = await fetchAllDashboardData(req.user.id);

    renderUserDashboardComponent(req, res, "chat", {
      title: "Junto - Chat", // تم تغيير القيمة المبدئية إلى قيمة ثابتة أو استخدام req.i18n.t("chats") إذا كانت متاحة
      dashboardData,
      chatId: null, // لا يوجد محادثة محددة مبدئياً
      chatType: null,
      chatInfo: null,
    });
  } catch (e) {
    console.error("Error loading chat dashboard:", e);
    // تأكد أن الخطأ 500 يمرر i18n
    res.status(500).render("pages/errors/500", {
      user: req.user,
      message: "فشل في تحميل صفحة الدردشة",
    });
  }
});

router.get("/user-dashboard/chat/:type/:id", requireAuth, async (req, res) => {
  try {
    const { type, id } = req.params;
    const userId = req.user.id;

    // إذا كان type هو "dm" وكان id يبدأ بـ DM_
    if (type === "dm" && id.startsWith("DM_")) {
      return handleDMChat(req, res, id, userId);
    }

    // إذا كان type هو "workspace"، جلب بيانات مساحة العمل ورسائل الدردشة المرتبطة
    if (type === "workspace") {
      try {
        const workspaceIdOrChatId = id;

        // حاول إيجاد workspace إما بالـ id أو بالـ chat_id
        let workspace =
          await WorkspacesRepository.findById(workspaceIdOrChatId);
        if (!workspace) {
          workspace =
            await WorkspacesRepository.findByChatId(workspaceIdOrChatId);
        }

        if (!workspace) {
          return res.status(404).render("pages/errors/404", {
            user: req.user,
            message: "Workspace not found",
          });
        }

        // تحقق من صلاحية المستخدم للمساحة
        const hasAccess = await (
          await import("../../server/src/services/workspace/workspaceService.js")
        ).checkWorkspaceAccess(workspace.workspace_id, userId);

        if (!hasAccess) {
          return res.status(403).render("pages/errors/403", {
            user: req.user,
            message: "Access denied to this workspace",
          });
        }

        // جلب الرسائل المرتبطة بمحادثة المساحة
        const MessagesRepository =
          await import("../../server/src/infra/drizzle/repositories/MessagesRepository.js");
        const msgs = await MessagesRepository.default.findMany({
          where: { chat_id: workspace.chat_id, is_deleted: false },
          limit: 100,
          orderBy: { created_at: "desc" },
        });

        const messages = Array.isArray(msgs) ? msgs.reverse() : [];

        const chatInfo = {
          name: workspace.name || `Workspace ${workspace.workspace_id}`,
          avatar: workspace.image_url || "/assets/images/avatars/default.svg",
        };

        const viewData = {
          chatType: "workspace",
          chatId: workspace.chat_id,
          // expose the canonical workspace UUID to client so modules can
          // join sockets using the correct workspace identifier
          workspaceId: workspace.workspace_id,
          chatInfo,
          messages,
          user: req.user,
          isAjaxRequest:
            req.xhr || req.headers["x-requested-with"] === "XMLHttpRequest",
        };

        if (viewData.isAjaxRequest) {
          return res.render("pages/user-dashboard/pages/chat", {
            ...viewData,
            layout: false,
          });
        }

        return res.render("pages/user-dashboard/pages/chat", {
          ...viewData,
          currentPath: "chat",
        });
      } catch (e) {
        console.error("Error loading workspace chat fragment:", e);
        return res.status(500).render("pages/errors/500", {
          user: req.user,
          message: "Failed to load workspace chat",
        });
      }
    }

    // ... باقي الكود الحالي
  } catch (error) {
    console.error(`Error loading ${req.params.type} chat:`, error);
    res.status(500).render("pages/errors/500", {
      user: req.user,
      message: "حدث خطأ أثناء تحميل المحادثة",
    });
  }
});

// دالة مساعدة للدردشة المباشرة
async function handleDMChat(req, res, chatIdentifier, userId) {
  const otherUserId = req.query.otherUserId;

  // إزالة DM_ من البداية إذا موجود
  let cleanIdentifier = chatIdentifier;
  if (cleanIdentifier.startsWith("DM_")) {
    cleanIdentifier = cleanIdentifier.substring(3);
  }

  // التحقق من أن المستخدم الحالي جزء من المحادثة
  const [user1Id, user2Id] = cleanIdentifier.split("_");

  if (![user1Id, user2Id].includes(userId)) {
    return res.status(403).render("pages/errors/403", {
      user: req.user,
      message: "غير مصرح لك بالوصول إلى هذه المحادثة الشخصية",
    });
  }

  const otherUserIdFromChat = user1Id === userId ? user2Id : user1Id;

  // جلب معلومات المستخدم الآخر من المستودع
  const otherUser =
    await UserProfileRepository.findByUserId(otherUserIdFromChat);

  const chatInfo = {
    name: otherUser?.full_name || "الدردشة الشخصية",
    otherUserId: otherUserIdFromChat,
    avatar: otherUser?.avatar_url || "/assets/images/avatars/default.svg",
  };

  // البحث عن chat_id في جدول chats عبر المستودعات
  const chats = await ChatsRepository.findMany({
    chat_identifier: cleanIdentifier,
    chat_type: "direct",
  });

  let chat = Array.isArray(chats) ? chats[0] : chats;
  let chatId;

  if (!chat) {
    // إنشاء محادثة جديدة
    const created = await ChatsRepository.create({
      chat_type: "direct",
      name: `DM with ${otherUser?.full_name || "User"}`,
      created_by: userId,
      chat_identifier: cleanIdentifier,
      is_archived: false,
    });

    chat = Array.isArray(created) ? created[0] : created;
    chatId = chat && chat.chat_id;
  } else {
    chatId = chat.chat_id;
  }

  // جلب الرسائل
  const messages = await fetchDirectMessages(chatId, userId, 50);

  const viewData = {
    chatType: "dm",
    chatId: chatId,
    chatInfo: chatInfo,
    messages: messages,
    user: req.user,
    isAjaxRequest:
      req.xhr || req.headers["x-requested-with"] === "XMLHttpRequest",
  };

  if (viewData.isAjaxRequest) {
    return res.render("pages/user-dashboard/pages/chat", {
      ...viewData,
      layout: false,
    });
  }

  return res.render("pages/user-dashboard/pages/chat", {
    ...viewData,
    currentPath: "chat",
  });
}

router.get(
  "/user-dashboard/chat/dm/:chatIdentifier",
  requireAuth,
  async (req, res) => {
    try {
      const { chatIdentifier } = req.params;
      const userId = req.user.id;

      console.log(`Opening DM chat with identifier: ${chatIdentifier}`);

      // إذا كان chatIdentifier يبدأ بـ DM_، قم بإزالته
      let cleanIdentifier = chatIdentifier;
      if (cleanIdentifier.startsWith("DM_")) {
        cleanIdentifier = cleanIdentifier.substring(3);
      }

      // التحقق من أن المستخدم الحالي جزء من المحادثة
      const [user1Id, user2Id] = cleanIdentifier.split("_");

      if (![user1Id, user2Id].includes(userId)) {
        return res.status(403).json({
          error: "Access denied to this chat",
        });
      }

      // البحث عن المحادثة في جدول chats عبر المستودعات
      const chats = await ChatsRepository.findMany({
        chat_identifier: cleanIdentifier,
        chat_type: "direct",
      });

      let chat = Array.isArray(chats) ? chats[0] : chats;

      let chatId;
      if (!chat) {
        // إنشاء محادثة جديدة إذا لم تكن موجودة
        const otherUserId = user1Id === userId ? user2Id : user1Id;

        // الحصول على اسم المستخدم الآخر
        const otherUser = await UserProfileRepository.findByUserId(otherUserId);

        const chatName = otherUser?.full_name
          ? `DM with ${otherUser.full_name}`
          : `DM_${cleanIdentifier}`;

        // إنشاء المحادثة
        const created = await ChatsRepository.create({
          chat_type: "direct",
          name: chatName,
          created_by: userId,
          chat_identifier: cleanIdentifier,
          is_archived: false,
        });

        chat = Array.isArray(created) ? created[0] : created;

        if (!chat) {
          return res.status(500).json({ error: "Failed to create chat" });
        }

        chatId = chat.chat_id;
      } else {
        chatId = chat.chat_id;
      }

      // تحميل المحادثة باستخدام المسار القياسي
      return res.redirect(
        `/user-dashboard/chat/dm/${chatId}?otherUserId=${
          user1Id === userId ? user2Id : user1Id
        }`,
      );
    } catch (error) {
      console.error("Error opening DM chat:", error);
      res.status(500).json({
        error: "Failed to open chat",
        message: error.message,
      });
    }
  },
);

router.get(
  "/user-dashboard/workspace/:workspaceId/statistics",
  requireAuth,
  async (req, res) => {
    try {
      const workspaceId = req.params.workspaceId;
      const userId = req.user.id;

      // التحقق من أن المستخدم هو المالك
      const workspace = await WorkspacesRepository.findById(workspaceId);

      if (!workspace) {
        return res.status(404).render("pages/errors/404", {
          user: req.user,
          title: "Workspace Not Found",
        });
      }

      // إذا لم يكن المالك، عرض رسالة خطأ
      if (workspace.created_by !== userId) {
        return res.status(403).render("pages/errors/403", {
          user: req.user,
          message:
            "يجب أن تكون مالك مساحة العمل للوصول إلى التقارير والإحصائيات",
        });
      }

      renderUserDashboardComponent(req, res, "workspace-tabs/statistics", {
        title: "Junto - Workspace Reports",
        workspaceId: workspaceId,
        currentPath: "workspace",
        isOwner: true,
      });
    } catch (error) {
      console.error("Error loading workspace statistics:", error);
      res.redirect("/user-dashboard/workspace?error=failed_to_load_statistics");
    }
  },
);

router.get("/auth/login", (req, res) => {
  res.render("pages/auth/login", {
    messages: req.flash(),
    currentLang: req.query.lang || req.cookies?.lang || "en",
    htmlLang: req.query.lang || req.cookies?.lang || "en",
    dir: (req.query.lang || req.cookies?.lang || "en") === "ar" ? "rtl" : "ltr",
  });
});

router.get("/auth/accounts", authController.showAuthAccounts);

router.get("/auth/register", (req, res) => {
  res.render("pages/auth/register", {
    messages: req.flash(),
    currentLang: req.query.lang || req.cookies?.lang || "en",
    htmlLang: req.query.lang || req.cookies?.lang || "en",
    dir: (req.query.lang || req.cookies?.lang || "en") === "ar" ? "rtl" : "ltr",
  });
});

router.get("/auth/terms", (req, res) => {
  res.render("pages/auth/terms", {
    messages: req.flash(),
    currentLang: req.query.lang || req.cookies?.lang || "en",
    htmlLang: req.query.lang || req.cookies?.lang || "en",
    dir: (req.query.lang || req.cookies?.lang || "en") === "ar" ? "rtl" : "ltr",
  });
});

router.get("/auth/privacy", (req, res) => {
  res.render("pages/auth/privacy", {
    messages: req.flash(),
    currentLang: req.query.lang || req.cookies?.lang || "en",
    htmlLang: req.query.lang || req.cookies?.lang || "en",
    dir: (req.query.lang || req.cookies?.lang || "en") === "ar" ? "rtl" : "ltr",
  });
});

router.get("/auth/forgot-password", (req, res) => {
  res.render("pages/auth/forgot-password", {
    messages: req.flash(),
    currentLang: req.query.lang || req.cookies?.lang || "en",
    htmlLang: req.query.lang || req.cookies?.lang || "en",
    dir: (req.query.lang || req.cookies?.lang || "en") === "ar" ? "rtl" : "ltr",
  });
});

router.get("/auth/reset-password", (req, res) => {
  res.render("pages/auth/reset-password", {
    messages: req.flash(),
    currentLang: req.query.lang || req.cookies?.lang || "en",
    htmlLang: req.query.lang || req.cookies?.lang || "en",
    dir: (req.query.lang || req.cookies?.lang || "en") === "ar" ? "rtl" : "ltr",
  });
});

router.get("/auth/verify-email", authController.verifyEmail);

router.get("/auth/logout", authController.logout);

router.get("/auth/:provider", authController.socialLogin);

router.get("/auth/callback", authController.handleCallback);

router.get("/quick-meeting", (req, res) => {
  res.redirect("/create-room");
});

router.get("/400", (req, res) => {
  res.render("pages/errors/400");
});

router.get("/401", (req, res) => {
  res.render("pages/errors/401");
});

router.get("/403", (req, res) => {
  res.render("pages/errors/403");
});

router.get("/404", (req, res) => {
  res.render("pages/errors/404");
});

router.get("/500", (req, res) => {
  res.render("pages/errors/500");
});

async function fetchAllDashboardData(userId) {
  try {
    const [userSettings, profileData, personalRoomData] = await Promise.all([
      fetchUserSettings(userId),
      userController.fetchProfileAndIdentityData(userId).catch((err) => {
        console.error("خطأ في جلب بيانات الملف الشخصي:", err);
        return { profile: {}, connected_accounts: [] };
      }),
      fetchPersonalRoomData(userId).catch((err) => {
        console.error("خطأ في جلب بيانات الغرفة الشخصية:", err);
        return null;
      }),
    ]);

    return {
      userSettings: userSettings || {},
      profile: profileData.profile || {},
      connected_accounts: profileData.connected_accounts || [],
      personalRoom: personalRoomData || {},
    };
  } catch (error) {
    console.error("❌ خطأ في fetchAllDashboardData:", error);
    return {
      userSettings: {},
      profile: {},
      connected_accounts: [],
      personalRoom: {},
    };
  }
}

// أضف هذه الدالة في البداية بعد الاستيرادات
async function fetchUserSettings(userId) {
  try {
    const settings = await UserSettingsRepository.findByUserId(userId);
    return settings || {};
  } catch (error) {
    console.error("❌ استثناء في fetchUserSettings:", error);
    return {};
  }
}

async function fetchPersonalRoomData(userId) {
  try {
    const rows = await PersonalRoomsRepository.findMany({
      where: { user_id: userId },
      limit: 1,
    });
    return (rows && rows[0]) || null;
  } catch (error) {
    console.error("❌ خطأ في fetchPersonalRoomData:", error);
    return null;
  }
}

// أضف بعد دالة fetchPersonalRoomData
async function fetchWorkspaceMessages(workspaceId, userId, limit = 50) {
  console.log(
    `[frontend-routes] Fetching workspace messages for: ${workspaceId}`,
  );

  try {
    const workspace = await WorkspacesRepository.findById(workspaceId);
    if (!workspace || !workspace.chat_id) {
      console.error("Workspace chat ID not found for workspace:", workspaceId);
      return [];
    }

    const chatId = workspace.chat_id;

    // fetch messages (most recent first) then enrich with sender profiles
    const rows = await MessagesRepository.findMany({
      where: { chat_id: chatId, is_deleted: false },
      limit,
      orderBy: { created_at: "desc" },
    });

    if (!rows || rows.length === 0) return [];

    // collect sender ids and fetch profiles
    const senderIds = Array.from(
      new Set(rows.map((r) => r.sender_id).filter(Boolean)),
    );
    const senders = senderIds.length
      ? await UserProfileRepository.findByUserIds(senderIds)
      : [];

    const enriched = rows.map((msg) => {
      const sender = senders.find((s) => s.user_id === msg.sender_id) || null;
      return { ...msg, sender };
    });

    // return chronological order (oldest first)
    return enriched.reverse();
  } catch (error) {
    console.error("Error in fetchWorkspaceMessages:", error);
    return [];
  }
}

async function fetchDirectMessages(chatIdentifier, userId, limit = 50) {
  console.log(`[frontend-routes] Fetching DM messages for: ${chatIdentifier}`);

  try {
    let cleanChatId = chatIdentifier;
    if (chatIdentifier.startsWith("DM_")) {
      cleanChatId = chatIdentifier.substring(3);
    }

    const chats = await ChatsRepository.findMany({
      chat_identifier: cleanChatId,
      chat_type: "direct",
    });

    const chat = Array.isArray(chats) ? chats[0] : chats;
    if (!chat) {
      console.error("Chat not found for DM:", cleanChatId);
      return [];
    }

    // fetch direct messages and sort/limit in memory
    let messages = await DirectMessagesRepository.findMany({
      chat_id: chat.chat_id,
    });
    if (!messages) messages = [];

    messages = messages
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, limit);

    const senderIds = Array.from(
      new Set(messages.map((m) => m.sender_id).filter(Boolean)),
    );
    const senders = senderIds.length
      ? await UserProfileRepository.findByUserIds(senderIds)
      : [];

    const enrichedMessages = messages.map((msg) => {
      const sender = senders.find((s) => s.user_id === msg.sender_id);
      return {
        ...msg,
        sender: sender || {
          full_name: "مستخدم غير معروف",
          avatar_url: null,
          preferred_display_name: null,
        },
      };
    });

    return enrichedMessages.reverse();
  } catch (error) {
    console.error("Error in fetchDirectMessages:", error);
    return [];
  }
}

async function renderUserDashboardComponent(
  req,
  res,
  componentName,
  extra = {},
) {
  const isAjaxRequest =
    req.xhr || req.headers["x-requested-with"] === "XMLHttpRequest";

  let componentToRender;
  let componentToInclude;

  // تحديد المسارات الصحيحة بناءً على هيكل المشروع
  if (componentName === "index" || !componentName) {
    componentToRender = "pages/user-dashboard/index";
    componentToInclude = "./index";
  } else if (componentName.startsWith("meeting/")) {
    componentToRender = `pages/${componentName}`;
    componentToInclude = `../${componentName}`;
  } else if (componentName === "workspace-dashboard") {
    componentToRender = `pages/user-dashboard/pages/workspace-dashboard`;
    componentToInclude = `./pages/workspace-dashboard`;
  } else if (componentName === "workspace") {
    componentToRender = `pages/user-dashboard/pages/workspace`;
    componentToInclude = `./pages/workspace`;
  } else {
    componentToRender = `pages/user-dashboard/pages/${componentName}`;
    componentToInclude = `./pages/${componentName}`;
  }

  let dashboardData = extra.dashboardData;
  if (!dashboardData && req.user?.id) {
    dashboardData = await fetchAllDashboardData(req.user.id);
  }

  // Determine admin flag for templates (look for role in extra.profile, dashboardData.profile, or req.user metadata)
  let isAdmin = false;
  try {
    const profileRole =
      (extra && extra.profile && extra.profile.user_role) ||
      (dashboardData &&
        dashboardData.profile &&
        dashboardData.profile.user_role) ||
      (req.user && req.user.user_metadata && req.user.user_metadata.user_role);

    if (profileRole) {
      const roleStr = String(profileRole).toLowerCase();
      isAdmin = ["admin", "owner", "superadmin", "administrator"].includes(
        roleStr,
      );
    }
  } catch (e) {
    isAdmin = false;
  }

  if (componentName === "calendar" || req.path.includes("/calendar")) {
    if (req.user?.id) {
      const hasGoogleIntegration =
        await CalendarController.getGoogleIntegrationStatus(req.user.id);
      extra.hasGoogleIntegration = hasGoogleIntegration;
    } else {
      extra.hasGoogleIntegration = false;
    }
  }

  const defaultProps = {
    profile: extra.profile || dashboardData?.profile || {},
    connected_accounts:
      extra.connected_accounts || dashboardData?.connected_accounts || [],
    userSettings: extra.userSettings || dashboardData?.userSettings || {},
    personalRoom: extra.personalRoom || dashboardData?.personalRoom || {},
    user: req.user,
    // expose server-side auth token to client JS (read from httpOnly cookie on server)
    authToken:
      req.cookies &&
      (req.cookies["sb-access-token"] || req.cookies["auth_token"] || null),
    isAdmin: isAdmin,
    messages: req.flash(),
    i18n: req.i18n,
    title: extra.title || "Junto - User Dashboard",
    isAjaxRequest: isAjaxRequest,
    ...extra,
  };

  if (isAjaxRequest) {
    return res.render(componentToRender, {
      ...defaultProps,
      layout: false,
    });
  }

  return res.render("pages/user-dashboard/user-dashboard", {
    ...defaultProps,
    componentToInclude: componentToInclude,
    currentPath: componentName || "index",
    allDashboardData: JSON.stringify(dashboardData || {}),
  });
}

export default router;
