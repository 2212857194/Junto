// server/src/controllers/directChatController.js

import {
  ChatsRepository,
  MessagesRepository,
  DirectMessagesRepository,
  WorkspaceMembersRepository,
  ChatMembersRepository,
  UserProfileRepository,
  WorkspacesRepository,
} from "../infra/drizzle/repositories/index.js";
import { getIo } from "../sockets/index.js";
// افترض وجود messageDedupService و socketEmitter

// وظيفة مساعدة لإيجاد أو إنشاء محادثة شخصية
async function createOrGetPersonalChat(user1Id, user2Id) {
  // نستخدم ترتيب ID لضمان وجود محادثة واحدة فقط بين شخصين
  const sortedUserIds = [user1Id, user2Id].sort();
  const chatIdentifier = sortedUserIds.join("_"); // مثال: "user1_user2"

  // 1. البحث عن محادثة DM موجودة
  const existing = await ChatsRepository.findMany({
    where: { chat_type: "direct", chat_identifier: chatIdentifier },
    limit: 1,
  });
  if (existing && existing.length > 0) {
    return { chat: existing[0], created: false };
  }

  // 2. إذا لم يتم العثور عليها، إنشاء محادثة جديدة
  let newChat = null;
  try {
    newChat = await ChatsRepository.create({
      chat_type: "direct",
      chat_identifier: chatIdentifier,
      name: `DM_${chatIdentifier}`,
      created_by: user1Id,
    });

    // drizzle may return an array when using .returning()
    if (Array.isArray(newChat) && newChat.length > 0) newChat = newChat[0];
  } catch (e) {
    // If a unique constraint/race occurred, try to resolve the existing chat
    const isUniqueViolation =
      (e && e.cause && e.cause.code === "23505") || e?.code === "23505";
    if (isUniqueViolation) {
      try {
        const found = await ChatsRepository.findByIdentifier(chatIdentifier);
        if (found) newChat = found;
      } catch (ee) {
        // fall through and rethrow below
      }
    } else {
      throw e;
    }
  }

  if (!newChat || !newChat.chat_id) {
    throw new Error("Failed to create or resolve personal chat");
  }

  // 3. إضافة أعضاء الدردشة الشخصية عبر نموذج ChatMembersModel
  await ChatMembersRepository.create({
    chat_id: newChat.chat_id,
    user_id: user1Id,
  });
  await ChatMembersRepository.create({
    chat_id: newChat.chat_id,
    user_id: user2Id,
  });

  return { chat: newChat, created: true };
}

// 1. API لإيجاد أو إنشاء محادثة شخصية (يتم استدعاؤها من "رد خاص")
export const findOrCreatePersonalChat = async (req, res) => {
  try {
    const senderId = req.user.id;
    const { recipientId } = req.body;

    if (!recipientId || senderId === recipientId) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid recipient ID." });
    }

    const { chat, created } = await createOrGetPersonalChat(
      senderId,
      recipientId,
    );

    res.json({
      success: true,
      chatId: `DM_${chat.chat_identifier}`, // تمرير المعرف كاملاً للتوجيه
      created: created,
      message: created ? "Chat created" : "Chat found",
    });
  } catch (error) {
    console.error("❌ Error in findOrCreatePersonalChat:", error);
    res.status(500).json({ success: false, error: error.message });
  }
};

export async function getDirectMessages(req, res) {
  try {
    let { chatId } = req.params;
    const userId = req.user.id;
    const { offset = 0, limit = 50 } = req.query;

    if (!chatId)
      return res
        .status(400)
        .json({ success: false, error: "Chat ID is required." });

    if (chatId.startsWith("DM_")) chatId = chatId.substring(3);

    const chats = await ChatsRepository.findMany({
      where: { chat_identifier: chatId, chat_type: "direct" },
      limit: 1,
    });
    if (!chats || chats.length === 0)
      return res.status(404).json({ success: false, error: "Chat not found." });

    const actualChatId = chats[0].chat_id;

    const page = Math.floor(parseInt(offset) / parseInt(limit)) + 1;

    // جلب الرسائل باستخدام DirectMessagesModel مع ترتيب تنازلي ثم عكسهم
    const total = await DirectMessagesRepository.count({
      chat_id: actualChatId,
    });

    let messages = await DirectMessagesRepository.findMany({
      where: { chat_id: actualChatId },
      page,
      limit,
      orderBy: { created_at: "desc" },
    });

    messages = messages || [];
    // Attach sender profiles
    const senderIds = [...new Set(messages.map((m) => m.sender_id))].filter(
      Boolean,
    );
    const senderProfiles = {};
    await Promise.all(
      senderIds.map(async (sid) => {
        senderProfiles[sid] = await UserProfileRepository.findByUserId(sid);
      }),
    );

    const sortedMessages = messages.reverse().map((m) => ({
      ...m,
      sender: senderProfiles[m.sender_id] || null,
    }));

    let firstUnreadMessageId = null;
    for (const msg of sortedMessages) {
      if (msg.recipient_id === userId && !msg.is_read) {
        firstUnreadMessageId = msg.message_id;
        break;
      }
    }

    res.json({
      success: true,
      messages: sortedMessages,
      firstUnreadMessageId,
      hasMore: parseInt(offset) + sortedMessages.length < total,
      total,
      chatId: `DM_${chatId}`,
    });
  } catch (error) {
    console.error("Error in getDirectMessages:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to load direct messages" });
  }
}

// تعديل رسالة في دردشة مباشرة
export const editDirectMessage = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const { message_text } = req.body;
    const userId = req.user.id;

    if (!message_text || message_text.trim().length === 0)
      return res.status(400).json({ error: "Message text is required" });

    const existing = await DirectMessagesRepository.findById(messageId);
    if (!existing) return res.status(404).json({ error: "Message not found" });
    if (existing.sender_id !== userId)
      return res
        .status(403)
        .json({ error: "You can only edit your own messages" });

    const updatedRows = await DirectMessagesRepository.update(messageId, {
      message_text: message_text.trim(),
      is_edited: true,
      edited_at: new Date(),
    });
    const updated = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;
    // broadcast to DM room
    try {
      const io = getIo();
      if (io) io.to(`dm:${chatId}`).emit("dm:message_edited", updated);
    } catch (e) {}

    res.json({ success: true, message: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// حذف رسالة مباشرة (soft)
export const deleteDirectMessage = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const userId = req.user.id;

    const existing = await DirectMessagesRepository.findById(messageId);
    if (!existing) return res.status(404).json({ error: "Message not found" });

    let canDelete = existing.sender_id === userId;
    if (!canDelete) return res.status(403).json({ error: "Permission denied" });

    const updatedRows = await DirectMessagesRepository.update(messageId, {
      is_deleted: true,
      deleted_at: new Date(),
    });
    const updated = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;

    try {
      const io = getIo();
      if (io) io.to(`dm:${chatId}`).emit("dm:message_deleted", { messageId });
    } catch (e) {}

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// إضافة رد فعل إلى رسالة مباشرة
export const addDirectReaction = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const { emoji } = req.body;
    const userId = req.user.id;
    if (!emoji) return res.status(400).json({ error: "Emoji is required" });

    const msg = await DirectMessagesRepository.findById(messageId);
    if (!msg) return res.status(404).json({ error: "Message not found" });

    const reactions = msg.reactions || [];
    const existing = reactions.find(
      (r) => r.user_id === userId && r.emoji === emoji,
    );
    if (existing) return res.status(400).json({ error: "Already reacted" });

    reactions.push({ emoji, user_id: userId, created_at: new Date() });
    const updatedRows = await DirectMessagesRepository.update(messageId, {
      reactions,
    });
    const updated = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;

    try {
      const io = getIo();
      if (io)
        io.to(`dm:${chatId}`).emit("dm:reaction_added", {
          messageId,
          reaction: reactions.slice(-1)[0],
        });
    } catch (e) {}

    res.json({ success: true, message: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// إزالة رد فعل من رسالة مباشرة
export const removeDirectReaction = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const { emoji } = req.body;
    const userId = req.user.id;
    if (!emoji) return res.status(400).json({ error: "Emoji is required" });

    const msg = await DirectMessagesRepository.findById(messageId);
    if (!msg) return res.status(404).json({ error: "Message not found" });

    let reactions = msg.reactions || [];
    const beforeLen = reactions.length;
    reactions = reactions.filter(
      (r) => !(r.user_id === userId && r.emoji === emoji),
    );
    if (reactions.length === beforeLen)
      return res.status(404).json({ error: "Reaction not found" });

    const updatedRows = await DirectMessagesRepository.update(messageId, {
      reactions,
    });
    const updated = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;

    try {
      const io = getIo();
      if (io)
        io.to(`dm:${chatId}`).emit("dm:reaction_removed", { messageId, emoji });
    } catch (e) {}

    res.json({ success: true, message: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// تثبيت رسالة مباشرة
export const pinDirectMessage = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const userId = req.user.id;

    const msg = await DirectMessagesRepository.findById(messageId);
    if (!msg) return res.status(404).json({ error: "Message not found" });
    // Only sender or recipient may pin in DM
    if (![msg.sender_id, msg.recipient_id].includes(userId))
      return res.status(403).json({ error: "Permission denied" });

    const updatedRows = await DirectMessagesRepository.update(messageId, {
      is_pinned: true,
      pinned_at: new Date(),
    });
    const updated = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;

    try {
      const io = getIo();
      if (io) io.to(`dm:${chatId}`).emit("dm:message_pinned", updated);
    } catch (e) {}

    res.json({ success: true, message: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const unpinDirectMessage = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const userId = req.user.id;

    const msg = await DirectMessagesRepository.findById(messageId);
    if (!msg) return res.status(404).json({ error: "Message not found" });
    if (![msg.sender_id, msg.recipient_id].includes(userId))
      return res.status(403).json({ error: "Permission denied" });

    const updatedRows = await DirectMessagesRepository.update(messageId, {
      is_pinned: false,
      pinned_at: null,
    });
    const updated = Array.isArray(updatedRows) ? updatedRows[0] : updatedRows;

    try {
      const io = getIo();
      if (io) io.to(`dm:${chatId}`).emit("dm:message_unpinned", { messageId });
    } catch (e) {}

    res.json({ success: true, message: updated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// دالة تحديد الرسائل كمقروءة
export async function markMessagesAsRead(chatIdentifier, userId) {
  try {
    let cleanChatId = chatIdentifier;
    if (chatIdentifier.startsWith("DM_"))
      cleanChatId = chatIdentifier.substring(3);

    const chat = await ChatsRepository.findByIdentifier(cleanChatId);
    if (!chat) return;

    // Bulk update via repository - perform find + individual updates
    const unread = await DirectMessagesRepository.findMany({
      where: {
        chat_id: chat.chat_id,
        recipient_id: userId,
        is_read: false,
      },
      limit: 1000,
    });
    for (const um of unread || []) {
      await DirectMessagesRepository.update(um.message_id, {
        is_read: true,
        // Drizzle PgTimestamp expects a Date object, not an ISO string
        read_at: new Date(),
      });
    }
  } catch (error) {
    console.error("Error in markMessagesAsRead:", error);
  }
}

export const getChatList = async (req, res) => {
  const userId = req.user.id;

  try {
    // 1. جلب محادثات مساحة العمل (Workspace Chats)
    const memberships = await WorkspaceMembersRepository.findByUserId(userId);

    const workspaceChatDetails = [];
    // Ensure we have access to WorkspacesRepository for workspace metadata
    for (const m of memberships || []) {
      try {
        const ws = await WorkspacesRepository.findById(m.workspace_id);
        if (!ws) continue;

        let chatId = ws.chat_id;
        // If workspace lacks a chat, create one and persist chat_id on workspace
        if (!chatId) {
          const newChatRes = await ChatsRepository.create({
            chat_type: "workspace",
            name: ws.name || `Workspace ${ws.workspace_id}`,
            chat_identifier: `WORKSPACE_${ws.workspace_id}`,
            created_by: userId,
            created_at: new Date(),
            updated_at: new Date(),
          });
          const newChat = Array.isArray(newChatRes)
            ? newChatRes[0]
            : newChatRes;
          if (newChat && newChat.chat_id) {
            try {
              await WorkspacesRepository.update(ws.workspace_id, {
                chat_id: newChat.chat_id,
              });
              chatId = newChat.chat_id;
            } catch (e) {
              // non-fatal: proceed with any chatId we have
            }
          }
        }

        workspaceChatDetails.push({
          chat_id: chatId,
          chat_type: "workspace",
          name: ws.name,
          chat_identifier: null,
          created_at: ws.created_at,
          updated_at: ws.updated_at,
        });
      } catch (e) {
        // ignore individual workspace failures
      }
    }

    // 2. جلب الدردشات الشخصية (DM Chats)
    // سابقًا كنا نبحث عن chat_identifier يحتوي userId وهو غير موثوق.
    // الآن نستخرج محادثات الـ DM من جدول أعضاء الدردشة (chat_members)
    // ثم نقرأ بيانات الدردشة من جدول chats بحسب المعرفات المجمعة.
    const memberRows = await ChatMembersRepository.findByUser(userId, {
      limit: 1000,
    });
    const dmChatIds = (memberRows || []).map((r) => r.chat_id).filter(Boolean);

    let dmChatsData = [];
    if (dmChatIds.length > 0) {
      dmChatsData = await ChatsRepository.findMany({
        where: { chat_id: { in: dmChatIds }, chat_type: "direct" },
        limit: 1000,
      });
    }
    // Fallback: include any direct chats whose identifier contains the userId
    // (covers cases where chat exists but chat_members row was not created)
    try {
      const directCandidates = await ChatsRepository.findMany({
        where: { chat_type: "direct" },
        limit: 1000,
      });
      const candidates = (directCandidates || []).filter(
        (c) =>
          c && c.chat_identifier && String(c.chat_identifier).includes(userId),
      );
      for (const c of candidates) {
        if (!dmChatsData.find((d) => d.chat_id === c.chat_id)) {
          dmChatsData.push(c);
          // ensure chat_members row exists for this user
          try {
            const members = await ChatMembersRepository.findByChat(c.chat_id, {
              page: 1,
              limit: 100,
            });
            const hasMe = (members || []).some((m) => m.user_id === userId);
            if (!hasMe) {
              await ChatMembersRepository.create({
                chat_id: c.chat_id,
                user_id: userId,
              });
            }
          } catch (e) {
            // non-fatal
            console.warn(
              "Could not ensure chat_members for chat",
              c.chat_id,
              e,
            );
          }
        }
      }
    } catch (e) {
      // ignore fallback failures
    }
    console.log(
      `[DirectChatController] dmChatsData found: ${dmChatsData?.length || 0}`,
    );

    // دمج كل المحادثات (Workspaces و DMs)
    const combinedChatsDetails = [
      ...workspaceChatDetails,
      ...(dmChatsData || []),
    ];
    console.log(
      `[DirectChatController] combinedChatsDetails count: ${combinedChatsDetails.length}`,
    );
    const chatIds = combinedChatsDetails
      .map((chat) => chat.chat_id)
      .filter(Boolean);

    // 3. جلب آخر رسالة لكل محادثة
    let latestMessages = [];
    if (chatIds.length > 0) {
      latestMessages = await MessagesRepository.findMany({
        where: { chat_id: { in: chatIds } },
        orderBy: { created_at: "desc" },
        limit: 1000,
      });
    } else {
      latestMessages = [];
    }

    const lastMessageMap = {};
    if (latestMessages) {
      latestMessages.forEach((msg) => {
        if (!lastMessageMap[msg.chat_id]) {
          lastMessageMap[msg.chat_id] = msg;
        }
      });
    }

    // 4. حساب الرسائل غير المقروءة وتنسيق البيانات النهائية
    const chats = await Promise.all(
      combinedChatsDetails.map(async (chat) => {
        const lastMessage = lastMessageMap[chat.chat_id];
        let chatName = chat.name;
        let lastMsgText = lastMessage?.message_text || "ابدأ محادثة جديدة";
        let unreadCount = 0;
        let otherUserId = null;

        if (chat.chat_type === "direct") {
          if (chat.chat_id) {
            unreadCount = await DirectMessagesRepository.count({
              chat_id: chat.chat_id,
              recipient_id: userId,
              is_read: false,
            });
          } else {
            unreadCount = 0;
          }

          if (chat.chat_identifier) {
            const [user1Id, user2Id] = chat.chat_identifier.split("_");
            otherUserId = user1Id === userId ? user2Id : user1Id;
          }
        } else if (chat.chat_type === "workspace") {
          if (chat.chat_id) {
            // Count unread messages for this workspace chat for the current user
            try {
              unreadCount = await MessagesRepository.countUnreadByChat(
                chat.chat_id,
                userId,
              );
            } catch (e) {
              unreadCount = 0;
            }
          } else {
            unreadCount = 0;
          }
        }

        const idForClient =
          chat.chat_type === "direct"
            ? `DM_${chat.chat_identifier}`
            : chat.chat_id;

        if (chat.chat_type === "direct" && chat.chat_identifier) {
          const otherUser =
            await UserProfileRepository.findByUserId(otherUserId);
          chatName =
            otherUser?.preferred_display_name ||
            otherUser?.full_name ||
            "دردشة شخصية";
        }

        const sortField =
          lastMessage?.created_at || chat.updated_at || chat.created_at;

        return {
          type: chat.chat_type,
          chatId: idForClient,
          name: chatName,
          lastMessage: lastMsgText,
          unreadCount,
          sortField: sortField,
          otherUserId,
        };
      }),
    );

    const combinedChats = chats.sort(
      (a, b) =>
        new Date(b.sortField || 0).getTime() -
        new Date(a.sortField || 0).getTime(),
    );

    res.json({ success: true, chats: combinedChats });
  } catch (error) {
    console.error("❌ Error in getChatList:", error);
    res.status(500).json({
      success: false,
      error: "فشل في جلب قائمة المحادثات",
      details: error.message,
    });
  }
};

export async function fetchDirectMessages(chatId, userId, limit = 50) {
  const chat = await ChatsRepository.findById(chatId);
  if (!chat || chat.chat_type !== "direct") return [];

  const [user1Id, user2Id] = (chat.chat_identifier || "").split("_");
  if (user1Id !== userId && user2Id !== userId) return [];

  const messages = await DirectMessagesRepository.findMany({
    where: { chat_id: chatId },
    orderBy: { created_at: "desc" },
    limit,
  });

  return (messages || []).reverse();
}

// 🚩 تصدير دالة جلب معلومات الطرف الآخر
export async function getDirectChatInfo(
  chatId,
  currentUserId,
  otherUserId = null,
) {
  if (!otherUserId) {
    const chat = await ChatsRepository.findById(chatId);
    if (chat && chat.chat_type === "direct") {
      const [user1Id, user2Id] = (chat.chat_identifier || "").split("_");
      otherUserId = user1Id === currentUserId ? user2Id : user1Id;
    } else {
      return { name: "Unknown User", otherUserId: null };
    }
  }

  const otherUser = await UserProfileRepository.findByUserId(otherUserId);

  const chatName =
    otherUser?.preferred_display_name || otherUser?.full_name || "دردشة شخصية";

  return { name: chatName, otherUserId: otherUserId };
}

// ... (تصدير الدوال الأخرى: getChatList, findOrCreatePersonalChat, إلخ)
