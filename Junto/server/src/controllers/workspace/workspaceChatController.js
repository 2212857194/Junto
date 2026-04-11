import { broadcastToWorkspace } from "../../utils/socketEmitter.js";
import * as workspaceService from "../../services/workspace/workspaceService.js";
import * as messageDedup from "../../services/messageDedupService.js";
import { getAdminClient } from "../../config/database.js";

// Determine whether a Supabase-like admin client is available (feature-flag)
const isAdminClientAvailable = !!process.env.SUPABASE_SERVICE_ROLE_KEY;

export const getWorkspaceChatMessages = async (req, res) => {
  try {
    // Use repository-backed implementation so we don't require SUPABASE admin client
    const { id } = req.params;
    const { limit = 50, before, after } = req.query;
    const userId = req.user.id;

    console.log(`📨 Loading messages for workspace: ${id}`);

    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) {
      return res.status(403).json({ success: false, error: "Access denied" });
    }

    const WorkspacesRepository = (
      await import("../../infra/drizzle/repositories/WorkspacesRepository.js")
    ).default;
    const MessagesRepository = (
      await import("../../infra/drizzle/repositories/MessagesRepository.js")
    ).default;

    const workspace = await WorkspacesRepository.findById(id);
    if (!workspace) {
      return res
        .status(404)
        .json({ success: false, error: "Workspace not found" });
    }

    const chatId = workspace.chat_id;
    if (!chatId) {
      console.log(`No chat_id for workspace ${id} — returning empty list`);
      return res.json({ success: true, messages: [] });
    }

    // fetch messages via repository (ordered newest-first)
    const msgs = await MessagesRepository.findMany({
      where: { chat_id: chatId, is_deleted: false },
      limit: Math.min(parseInt(limit) || 50, 100),
      orderBy: { created_at: "desc" },
    });

    const messages = Array.isArray(msgs) ? msgs.reverse() : [];

    console.log(`✅ Loaded ${messages.length} messages`);

    return res.json({ success: true, messages });
  } catch (error) {
    console.error("❌ Error in getWorkspaceChatMessages:", error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch messages",
    });
  }
};

export const getPinnedMessages = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) return res.status(403).json({ error: "Access denied" });

    const WorkspacesRepository = (
      await import("../../infra/drizzle/repositories/WorkspacesRepository.js")
    ).default;
    const MessagesRepository = (
      await import("../../infra/drizzle/repositories/MessagesRepository.js")
    ).default;
    const UserProfileRepository = (
      await import("../../infra/drizzle/repositories/UserProfileRepository.js")
    ).default;

    const workspace = await WorkspacesRepository.findById(id);
    if (!workspace)
      return res.status(404).json({ error: "Workspace not found" });

    const chatId = workspace.chat_id;
    if (!chatId) return res.json({ success: true, pinnedMessages: [] });

    const msgs = await MessagesRepository.findMany({
      where: { chat_id: chatId, is_pinned: true, is_deleted: false },
      orderBy: { created_at: "desc" },
      limit: 100,
    });

    const messages = Array.isArray(msgs) ? msgs : [];

    // attach user profiles
    for (const m of messages) {
      try {
        m.user_profile =
          (await UserProfileRepository.findByUserId(m.sender_id)) || null;
      } catch (e) {
        m.user_profile = null;
      }
    }

    return res.json({ success: true, pinnedMessages: messages });
  } catch (error) {
    console.error("Error fetching pinned messages:", error);
    res.status(500).json({ error: "Failed to fetch pinned messages" });
  }
};

// إرسال رسالة جديدة
export const sendChatMessage = async (req, res) => {
  try {
    const { id: workspaceId } = req.params;
    const {
      message_text,
      reply_to_message_id = null,
      attachments = [],
      mentioned_users = [],
      client_temp_id = null,
    } = req.body;
    const userId = req.user.id;

    console.log(`💬 Sending message to workspace: ${workspaceId}`, {
      userId,
      message_length: message_text?.length,
      has_attachments: attachments.length > 0,
    });

    // التحقق من الوصول أولاً
    const hasAccess = await workspaceService.checkWorkspaceAccess(
      workspaceId,
      userId
    );
    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        error: "Access denied to workspace",
      });
    }

    // التحقق من صحة البيانات
    if (!message_text?.trim() && attachments.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Message text or attachment is required",
      });
    }

    // Use repository-based persistence when Supabase admin client is not available
    let message = null;
    if (isAdminClientAvailable) {
      const admin = getAdminClient();

      // الحصول على chat_id الخاص بالـ workspace
      const { data: workspace, error: workspaceError } = await admin
        .from("workspaces")
        .select("chat_id")
        .eq("workspace_id", workspaceId)
        .single();

      if (workspaceError || !workspace) {
        return res
          .status(404)
          .json({ success: false, error: "Workspace not found" });
      }

      // dedup
      if (client_temp_id && messageDedup.hasRecent(client_temp_id)) {
        const existing = messageDedup.getRecent(client_temp_id);
        return res.status(200).json({ success: true, message: existing });
      }

      // If this is a poll, create via admin
      let createdPoll = null;
      if (req.body && req.body.poll) {
        try {
          const {
            question,
            options = [],
            is_quiz_mode = false,
            allow_multiple_choice = false,
            is_anonymous = false,
            explanation = null,
          } = req.body.poll;
          const { data: poll, error: pollErr } = await admin
            .from("polls")
            .insert([
              {
                chat_id: workspace.chat_id,
                question,
                created_by: userId,
                is_quiz_mode,
                allow_multiple_choice,
                explanation,
                is_anonymous,
              },
            ])
            .select()
            .single();

          if (pollErr) throw pollErr;

          for (const opt of options) {
            const optionText =
              opt && (opt.text || opt.option_text)
                ? opt.text || opt.option_text
                : opt;
            const isCorrect = !!(
              opt &&
              (opt.is_correct || opt.isCorrect || opt.isCorrect === true)
            );
            await admin.from("poll_options").insert([
              {
                poll_id: poll.poll_id,
                option_text: optionText,
                is_correct: isCorrect,
              },
            ]);
          }

          createdPoll = poll;
        } catch (e) {
          console.error("Failed to create poll:", e?.message || e);
        }
      }

      const messageData = {
        chat_id: workspace.chat_id,
        sender_id: userId,
        message_text: message_text?.trim() || "",
        message_type: attachments.length > 0 ? "file" : "text",
        reply_to_message_id: reply_to_message_id || null,
        has_attachments: attachments.length > 0 || !!createdPoll,
        attachments: attachments,
        mentioned_users: mentioned_users,
      };

      if (createdPoll) {
        messageData.attachments = (messageData.attachments || []).concat([
          { type: "poll", poll_id: createdPoll.poll_id },
        ]);
      }

      const { data: saved, error } = await admin
        .from("messages")
        .insert([messageData])
        .select(
          `
        *,
        user_profile:sender_id (
          user_id,
          full_name,
          avatar_url,
          job_title,
          email
        ),
        reply_to:reply_to_message_id (
          message_id,
          message_text,
          user_profile:sender_id (
            user_id,
            full_name,
            avatar_url
          )
        )
      `
        )
        .single();

      if (error) {
        console.error("❌ Database insert error:", error);
        return res.status(500).json({
          success: false,
          error: "Failed to save message to database",
          details: error.message,
        });
      }

      message = saved;
    } else {
      // Repository-based fallback (no Supabase admin client)
      const WorkspacesRepository = (
        await import("../../infra/drizzle/repositories/WorkspacesRepository.js")
      ).default;
      const MessagesRepository = (
        await import("../../infra/drizzle/repositories/MessagesRepository.js")
      ).default;
      const UserProfileRepository = (
        await import(
          "../../infra/drizzle/repositories/UserProfileRepository.js"
        )
      ).default;

      const workspace = await WorkspacesRepository.findById(workspaceId);
      if (!workspace) {
        return res
          .status(404)
          .json({ success: false, error: "Workspace not found" });
      }

      // dedup
      if (client_temp_id && messageDedup.hasRecent(client_temp_id)) {
        const existing = messageDedup.getRecent(client_temp_id);
        return res.status(200).json({ success: true, message: existing });
      }

      // Ensure chat_id exists
      if (!workspace.chat_id) {
        try {
          const ChatsRepository = (
            await import("../../infra/drizzle/repositories/ChatsRepository.js")
          ).default;
          const newChatRes = await ChatsRepository.create({
            chat_type: "workspace",
            name: workspace.name || `Workspace ${workspaceId}`,
            chat_identifier: `WORKSPACE_${workspaceId}`,
            created_by: workspace.created_by || null,
            created_at: new Date(),
            updated_at: new Date(),
          });
          const newChat = Array.isArray(newChatRes)
            ? newChatRes[0]
            : newChatRes;
          if (newChat && newChat.chat_id) {
            await WorkspacesRepository.update(workspaceId, {
              chat_id: newChat.chat_id,
            });
            workspace.chat_id = newChat.chat_id;
          }
        } catch (e) {
          console.warn("Failed to create chat for workspace (fallback):", e);
        }
      }

      const messageData = {
        chat_id: workspace.chat_id,
        sender_id: userId,
        message_text: message_text?.trim() || "",
        message_type: attachments.length > 0 ? "file" : "text",
        reply_to_message_id: reply_to_message_id || null,
        has_attachments: attachments.length > 0,
        attachments: attachments,
        mentioned_users: mentioned_users,
        created_at: new Date(),
      };

      const saved = await MessagesRepository.create(messageData);
      if (!saved) {
        throw new Error("Failed to save message via repository");
      }

      // attach profile
      try {
        const profile = await UserProfileRepository.findByUserId(
          saved.sender_id
        );
        saved.user_profile = profile || null;
      } catch (e) {
        saved.user_profile = null;
      }

      // attach reply if needed
      if (saved.reply_to_message_id) {
        try {
          const reply = await MessagesRepository.findById(
            saved.reply_to_message_id
          );
          if (reply) {
            const replyProfile = await UserProfileRepository.findByUserId(
              reply.sender_id
            );
            saved.reply_to = reply;
            saved.reply_to.user_profile = replyProfile || null;
          }
        } catch (e) {}
      }

      message = saved;
    }

    // Attach client_temp_id from the request (if present) so clients can deduplicate
    if (req.body && req.body.client_temp_id) {
      try {
        message.client_temp_id = req.body.client_temp_id;
      } catch (e) {
        // ignore immutability
      }
    }

    // If message has poll attachment, enrich message with poll details
    try {
      const pollAttach = (message.attachments || []).find(
        (a) => a.type === "poll"
      );
      if (pollAttach && pollAttach.poll_id) {
        if (isAdminClientAvailable) {
          const { data: poll } = await admin
            .from("polls")
            .select("*")
            .eq("poll_id", pollAttach.poll_id)
            .single();
          const { data: options } = await admin
            .from("poll_options")
            .select("*")
            .eq("poll_id", pollAttach.poll_id);
          message.poll = { ...(poll || {}), options: options || [] };
        } else {
          const PollsRepository = (
            await import("../../infra/drizzle/repositories/PollsRepository.js")
          ).default;
          const PollOptionsModule = await import(
            "../../infra/drizzle/repositories/PollOptionsRepository.js"
          );
          const PollOptionsRepository =
            new PollOptionsModule.PollOptionsRepository();

          const poll = await PollsRepository.findById(pollAttach.poll_id);
          const options = await PollOptionsRepository.findMany({
            poll_id: pollAttach.poll_id,
          });
          message.poll = { ...(poll || {}), options: options || [] };
        }
      }
    } catch (e) {
      console.warn(
        "Failed to attach poll details to message:",
        e?.message || e
      );
    }

    // If client provided client_temp_id, attach and store in dedup map
    if (req.body && req.body.client_temp_id) {
      try {
        message.client_temp_id = req.body.client_temp_id;
      } catch (e) {}
      try {
        messageDedup.setRecent(req.body.client_temp_id, message);
      } catch (e) {
        console.warn(
          "Failed to set dedup entry for REST send:",
          e?.message || e
        );
      }
    }

    // 🔥 البث الفوري عبر Socket.IO
    try {
      broadcastToWorkspace(workspaceId, "workspace:chat:new_message", message);
      console.log(`✅ Message broadcasted to workspace: ${workspaceId}`);
    } catch (socketError) {
      console.error("❌ Socket broadcast error:", socketError);
      // لا نعيد خطأ للعميل لأن الرسالة حفظت في DB
    }

    // تحديث إحصائيات المشاركة وتسجيل النشاط (باستخدام repositories عندما لا يتوفر admin)
    try {
      if (isAdminClientAvailable) {
        await admin.rpc("increment_chat_participation", {
          p_workspace_id: workspaceId,
          p_user_id: userId,
        });

        await admin.from("workspace_activity_log").insert({
          workspace_id: workspaceId,
          user_id: userId,
          activity_type: "chat_message",
          activity_description: "Sent a chat message",
          entity_type: "chat_message",
          entity_id: message.message_id,
        });
      } else {
        const WorkspaceActivityLogRepository = (
          await import(
            "../../infra/drizzle/repositories/WorkspaceActivityLogRepository.js"
          )
        ).default;
        await WorkspaceActivityLogRepository.insert({
          workspace_id: workspaceId,
          user_id: userId,
          activity_type: "chat_message",
          activity_description: "Sent a chat message",
          entity_type: "chat_message",
          entity_id: message.message_id,
          created_at: new Date(),
        });
      }
    } catch (e) {
      console.warn(
        "Failed to record activity or increment participation:",
        e?.message || e
      );
    }

    res.status(201).json({
      success: true,
      message: message,
    });
  } catch (error) {
    console.error("❌ Error in sendChatMessage:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error",
      details: error.message,
    });
  }
};

// رفع مرفقات الدردشة
export const uploadChatAttachments = async (req, res) => {
  try {
    const { id: workspaceId } = req.params;
    const userId = req.user.id;

    // Verify access
    const hasAccess = await workspaceService.checkWorkspaceAccess(
      workspaceId,
      userId
    );
    if (!hasAccess) {
      return res.status(403).json({ success: false, error: "Access denied" });
    }

    const files = req.files || [];
    if (!files.length) {
      return res
        .status(400)
        .json({ success: false, error: "No files uploaded" });
    }

    // Use tebi storage service
    const tebi = (await import("../../services/tebiStorageService.js")).default;

    const attachments = [];
    // Allow client to request storage folder; fall back to workspace-specific path
    const requestedFolder =
      (req.body && req.body.folder) ||
      `workspaces/${workspaceId}/chat_attachments`;
    for (const f of files) {
      try {
        const fileUrl = await tebi.uploadFileFromData({
          buffer: f.buffer,
          name: f.originalname,
          type: f.mimetype,
          folder: requestedFolder,
        });

        attachments.push({
          file_name: f.originalname,
          file_url: fileUrl,
          size: f.size,
          mime_type: f.mimetype,
        });
      } catch (e) {
        console.error("Failed to upload file to TEBI:", e?.message || e);
        return res.status(500).json({ success: false, error: "Upload failed" });
      }
    }

    return res.status(201).json({ success: true, attachments });
  } catch (error) {
    console.error("Error in uploadChatAttachments:", error);
    return res
      .status(500)
      .json({ success: false, error: "Internal server error" });
  }
};

// تعديل رسالة
export const editChatMessage = async (req, res) => {
  try {
    const { id, messageId } = req.params;
    const { message_text } = req.body;
    const userId = req.user.id;

    if (!message_text || message_text.trim().length === 0) {
      return res.status(400).json({ error: "Message text is required" });
    }

    // Use repository-backed flow so edit works without Supabase admin
    const MessagesRepository = (
      await import("../../infra/drizzle/repositories/MessagesRepository.js")
    ).default;
    const UserProfileRepository = (
      await import("../../infra/drizzle/repositories/UserProfileRepository.js")
    ).default;

    const existingMessage = await MessagesRepository.findById(messageId);
    if (!existingMessage)
      return res.status(404).json({ error: "Message not found" });

    if (existingMessage.sender_id !== userId) {
      return res
        .status(403)
        .json({ error: "You can only edit your own messages" });
    }

    const updated = await MessagesRepository.update(messageId, {
      message_text: message_text.trim(),
      is_edited: true,
      edited_at: new Date(),
    });

    if (!updated) throw new Error("Failed to update message");

    // Attach user profile
    try {
      updated.user_profile =
        (await UserProfileRepository.findByUserId(updated.sender_id)) || null;
    } catch (e) {
      updated.user_profile = null;
    }

    res.json({ success: true, message: updated });
    // Broadcast the edit to workspace members
    try {
      broadcastToWorkspace(id, "workspace:chat:message_edited", updated);
    } catch (e) {
      console.warn("Failed to broadcast message edited:", e?.message || e);
    }
  } catch (error) {
    console.error("Error editing message:", error);
    res.status(500).json({ error: "Failed to edit message" });
  }
};

// حذف رسالة (soft delete)
export const deleteChatMessage = async (req, res) => {
  try {
    const { id, messageId } = req.params;
    const userId = req.user.id;

    const MessagesRepository = (
      await import("../../infra/drizzle/repositories/MessagesRepository.js")
    ).default;
    const WorkspaceMembersRepository = (
      await import(
        "../../infra/drizzle/repositories/WorkspaceMembersRepository.js"
      )
    ).default;

    const existingMessage = await MessagesRepository.findById(messageId);
    if (!existingMessage)
      return res.status(404).json({ error: "Message not found" });

    let canDelete = existingMessage.sender_id === userId;
    if (!canDelete) {
      const member = await WorkspaceMembersRepository.findActiveMember(
        id,
        userId
      );
      canDelete = member && ["owner", "admin"].includes(member.role);
    }

    if (!canDelete) return res.status(403).json({ error: "Permission denied" });

    const updated = await MessagesRepository.update(messageId, {
      is_deleted: true,
      deleted_at: new Date(),
    });

    if (!updated) throw new Error("Failed to delete message");

    res.json({ success: true, message: "Message deleted successfully" });
    try {
      broadcastToWorkspace(id, "workspace:chat:message_deleted", {
        messageId,
      });
    } catch (e) {
      console.warn("Failed to broadcast message deleted:", e?.message || e);
    }
  } catch (error) {
    console.error("Error deleting message:", error);
    res.status(500).json({ error: "Failed to delete message" });
  }
};

// تثبيت رسالة
export const pinChatMessage = async (req, res) => {
  try {
    const { id, messageId } = req.params;
    const userId = req.user.id;

    const WorkspaceMembersRepository = (
      await import(
        "../../infra/drizzle/repositories/WorkspaceMembersRepository.js"
      )
    ).default;
    const MessagesRepository = (
      await import("../../infra/drizzle/repositories/MessagesRepository.js")
    ).default;

    const member = await WorkspaceMembersRepository.findActiveMember(
      id,
      userId
    );
    if (!member || !["owner", "admin"].includes(member.role)) {
      return res.status(403).json({ error: "Admin privileges required" });
    }

    const updated = await MessagesRepository.update(messageId, {
      is_pinned: true,
    });
    if (!updated) throw new Error("Failed to pin message");

    res.json({ success: true, message: updated });
    try {
      broadcastToWorkspace(id, "workspace:chat:message_pinned", updated);
    } catch (e) {
      console.warn("Failed to broadcast message pinned:", e?.message || e);
    }
  } catch (error) {
    console.error("Error pinning message:", error);
    res.status(500).json({ error: "Failed to pin message" });
  }
};

// إلغاء تثبيت رسالة
export const unpinChatMessage = async (req, res) => {
  try {
    const { id, messageId } = req.params;
    const userId = req.user.id;

    const WorkspaceMembersRepository = (
      await import(
        "../../infra/drizzle/repositories/WorkspaceMembersRepository.js"
      )
    ).default;
    const MessagesRepository = (
      await import("../../infra/drizzle/repositories/MessagesRepository.js")
    ).default;

    const member = await WorkspaceMembersRepository.findActiveMember(
      id,
      userId
    );
    if (!member || !["owner", "admin"].includes(member.role)) {
      return res.status(403).json({ error: "Admin privileges required" });
    }

    const updated = await MessagesRepository.update(messageId, {
      is_pinned: false,
    });
    if (!updated) throw new Error("Failed to unpin message");

    res.json({ success: true, message: updated });
    try {
      broadcastToWorkspace(id, "workspace:chat:message_unpinned", {
        messageId,
      });
    } catch (e) {
      console.warn("Failed to broadcast message unpinned:", e?.message || e);
    }
  } catch (error) {
    console.error("Error unpinning message:", error);
    res.status(500).json({ error: "Failed to unpin message" });
  }
};

// إضافة رد فعل
export const addReaction = async (req, res) => {
  try {
    const { id, messageId } = req.params;
    const { emoji } = req.body;
    const userId = req.user.id;

    if (!emoji) {
      return res.status(400).json({ error: "Emoji is required" });
    }

    // repository-backed implementation
    const MessagesRepository = (
      await import("../../infra/drizzle/repositories/MessagesRepository.js")
    ).default;
    const UserProfileRepository = (
      await import("../../infra/drizzle/repositories/UserProfileRepository.js")
    ).default;

    const message = await MessagesRepository.findById(messageId);
    if (!message) return res.status(404).json({ error: "Message not found" });

    const reactions = message.reactions || [];
    const existingReaction = reactions.find(
      (r) => r.user_id === userId && r.emoji === emoji
    );
    if (existingReaction) {
      return res
        .status(400)
        .json({ error: "You already reacted with this emoji" });
    }

    reactions.push({ emoji, user_id: userId, created_at: new Date() });

    const updated = await MessagesRepository.update(messageId, { reactions });
    if (!updated) throw new Error("Failed to update reactions");

    try {
      updated.user_profile =
        (await UserProfileRepository.findByUserId(updated.sender_id)) || null;
    } catch (e) {
      updated.user_profile = null;
    }

    res.json({ success: true, message: updated });
    try {
      const last = (updated.reactions || []).slice(-1)[0] || null;
      broadcastToWorkspace(id, "workspace:chat:reaction_added", {
        messageId,
        reaction: last,
      });
    } catch (e) {
      console.warn("Failed to broadcast reaction added:", e?.message || e);
    }
  } catch (error) {
    console.error("Error adding reaction:", error);
    res.status(500).json({ error: "Failed to add reaction" });
  }
};

// إزالة رد فعل
export const removeReaction = async (req, res) => {
  try {
    const { id, messageId } = req.params;
    const { emoji } = req.body;
    const userId = req.user.id;
    const MessagesRepository = (
      await import("../../infra/drizzle/repositories/MessagesRepository.js")
    ).default;
    const UserProfileRepository = (
      await import("../../infra/drizzle/repositories/UserProfileRepository.js")
    ).default;

    const message = await MessagesRepository.findById(messageId);
    if (!message) return res.status(404).json({ error: "Message not found" });

    let reactions = message.reactions || [];
    reactions = reactions.filter(
      (r) => !(r.user_id === userId && r.emoji === emoji)
    );

    const updated = await MessagesRepository.update(messageId, { reactions });
    if (!updated) throw new Error("Failed to update reactions");

    try {
      updated.user_profile =
        (await UserProfileRepository.findByUserId(updated.sender_id)) || null;
    } catch (e) {
      updated.user_profile = null;
    }

    res.json({ success: true, message: updated });
    try {
      broadcastToWorkspace(id, "workspace:chat:reaction_removed", {
        messageId,
        reaction: { emoji, user_id: userId },
      });
    } catch (e) {
      console.warn("Failed to broadcast reaction removed:", e?.message || e);
    }
  } catch (error) {
    console.error("Error removing reaction:", error);
    res.status(500).json({ error: "Failed to remove reaction" });
  }
};

// البحث في الرسائل
export const searchMessages = async (req, res) => {
  try {
    const { id } = req.params;
    const { query } = req.query;
    const userId = req.user.id;

    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) {
      return res.status(403).json({ error: "Access denied" });
    }

    if (!query || query.trim().length === 0) {
      return res.status(400).json({ error: "Search query is required" });
    }

    if (!isAdminClientAvailable) {
      const msg =
        "Server misconfiguration: SUPABASE_SERVICE_ROLE_KEY is not set. Contact the administrator.";
      console.error(msg);
      return res.status(500).json({ success: false, error: msg });
    }
    const admin = getAdminClient();

    // الحصول على chat_id الخاص بالـ workspace
    const { data: workspace, error: workspaceError } = await admin
      .from("workspaces")
      .select("chat_id")
      .eq("workspace_id", id)
      .single();

    if (workspaceError || !workspace) {
      return res
        .status(404)
        .json({ success: false, error: "Workspace not found" });
    }

    const { data: messages, error } = await admin
      .from("messages")
      .select(
        `
        *,
        user_profile:sender_id (
          user_id,
          full_name,
          avatar_url
        )
      `
      )
      .eq("chat_id", workspace.chat_id)
      .eq("is_deleted", false)
      .ilike("message_text", `%${query}%`)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    res.json({
      success: true,
      messages,
    });
  } catch (error) {
    console.error("Error searching messages:", error);
    res.status(500).json({ error: "Failed to search messages" });
  }
};

// الحصول على آخر رسالة مقروءة للمستخدم في مساحة العمل
export const getLastReadMessage = async (req, res) => {
  try {
    const { id: workspaceId } = req.params;
    const userId = req.user.id;
    const WorkspaceActivityLogRepository = (
      await import(
        "../../infra/drizzle/repositories/WorkspaceActivityLogRepository.js"
      )
    ).default;

    // fetch most recent chat_read activity for this user in this workspace
    const rows = await WorkspaceActivityLogRepository.findByWorkspaceId(
      workspaceId,
      200
    );

    const found = (rows || []).find(
      (r) => r.user_id === userId && r.activity_type === "chat_read"
    );

    if (!found)
      return res.json({
        success: true,
        last_read_message_id: null,
        last_read_at: null,
      });

    return res.json({
      success: true,
      last_read_message_id: found.entity_id,
      last_read_at: found.created_at,
    });
  } catch (error) {
    console.error("Error in getLastReadMessage:", error);
    return res
      .status(500)
      .json({ success: false, error: "Failed to get last-read message" });
  }
};

// التعديل الأكثر أماناً لدالة setLastReadMessage
export const setLastReadMessage = async (req, res) => {
  try {
    const { id: workspaceId } = req.params;
    const userId = req.user.id;
    const { message_id, timestamp } = req.body;
    // Record activity via repository (works without Supabase admin)
    if (message_id) {
      const WorkspaceActivityLogRepository = (
        await import(
          "../../infra/drizzle/repositories/WorkspaceActivityLogRepository.js"
        )
      ).default;

      await WorkspaceActivityLogRepository.insert({
        workspace_id: workspaceId,
        user_id: userId,
        activity_type: "chat_read",
        activity_description: "Marked chat as read",
        entity_type: "chat_message",
        entity_id: message_id,
        created_at: timestamp || new Date(),
      });
      // Also update messages.read_by to include this user for the specific message
      try {
        const MessagesRepository = (
          await import("../../infra/drizzle/repositories/MessagesRepository.js")
        ).default;

        const msg = await MessagesRepository.findById(message_id);
        if (msg) {
          const existing = Array.isArray(msg.read_by) ? msg.read_by : [];
          if (!existing.includes(userId)) {
            const updatedReadBy = existing.concat([userId]);
            await MessagesRepository.update(message_id, {
              read_by: updatedReadBy,
              is_read: true,
              read_at: timestamp || new Date(),
            });
          }
        }
      } catch (e) {
        console.warn("Failed to update message read_by:", e?.message || e);
      }
      try {
        broadcastToWorkspace(workspaceId, "workspace:chat:last_read", {
          userId,
          last_read_message_id: message_id,
          last_read_at: timestamp || new Date(),
        });
      } catch (e) {
        console.warn("Failed to broadcast last-read update:", e?.message || e);
      }
    }

    return res.json({
      success: true,
      message: "Chat marked as read successfully",
    });
  } catch (error) {
    console.error("Error in setLastReadMessage:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to set last-read message",
      details: error.message,
    });
  }
};

// Proxy-download an attachment from Tebi/S3 and stream it to the client
export const downloadChatAttachment = async (req, res) => {
  try {
    const { id: workspaceId } = req.params;
    const userId = req.user.id;

    const { url, filename } = req.query;
    if (!url)
      return res
        .status(400)
        .json({ success: false, error: "url query param required" });

    // Basic check: only allow URLs from configured TEBI_PUBLIC_URL to avoid open proxy
    const tebiPublic = process.env.TEBI_PUBLIC_URL;
    if (!tebiPublic) {
      return res
        .status(500)
        .json({ success: false, error: "Server misconfiguration" });
    }

    if (!url.startsWith(tebiPublic)) {
      return res.status(403).json({
        success: false,
        error: "Download from this origin is not allowed",
      });
    }

    // Verify workspace access
    const hasAccess = await workspaceService.checkWorkspaceAccess(
      workspaceId,
      userId
    );
    if (!hasAccess)
      return res.status(403).json({ success: false, error: "Access denied" });

    // Use global fetch (Node 18+) to fetch remote file
    let remote = await fetch(url).catch((e) => {
      console.error("fetch error for url", url, e?.message || e);
      return null;
    });

    // If fetch failed or returned non-ok, and the URL is under our TEBI_PUBLIC_URL, try presigned URL
    if (!remote || !remote.ok) {
      const status = remote ? remote.status : "FETCH_ERROR";
      console.warn(`Initial remote fetch failed: ${status} for url ${url}`);

      // If the URL is in Tebi and we have a tebi service, try generating a presigned URL
      if (url.startsWith(tebiPublic)) {
        try {
          const tebi = (await import("../../services/tebiStorageService.js"))
            .default;
          // derive key from URL
          const key = url
            .replace(/^(https?:\/\/)?/i, "")
            .split("/")
            .slice(1)
            .join("/");
          const signed = await tebi.generatePresignedUrl(key);
          if (signed) {
            console.log("Attempting fetch via presigned URL");
            remote = await fetch(signed);
          }
        } catch (e) {
          console.warn("Presigned URL fetch failed:", e?.message || e);
        }
      }

      if (!remote || !remote.ok) {
        // Try to capture remote error body for logs
        let bodyText = "";
        try {
          if (remote && remote.text) bodyText = await remote.text();
        } catch (e) {
          bodyText = "(failed to read remote body)";
        }
        console.error(
          `Remote fetch ultimately failed for url ${url}. status=${
            remote ? remote.status : "NO_REMOTE"
          } body=${bodyText}`
        );
        return res.status(502).json({
          success: false,
          error: `Remote fetch failed: ${
            remote ? remote.status : "FETCH_ERROR"
          }`,
        });
      }
    }

    // Set headers for download
    const contentType =
      remote.headers.get("content-type") || "application/octet-stream";
    const contentLength = remote.headers.get("content-length");
    const dispositionName = filename || url.split("/").pop() || "download";

    res.setHeader("Content-Type", contentType);
    if (contentLength) res.setHeader("Content-Length", contentLength);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${dispositionName.replace(/\"/g, '"')}"`
    );
    res.setHeader("Cache-Control", "private, max-age=60");

    // Stream remote body to response
    const body = remote.body;
    if (body && typeof body.pipe === "function") {
      body.pipe(res);
    } else {
      // Fallback: read as arrayBuffer and send
      const buf = Buffer.from(await remote.arrayBuffer());
      res.end(buf);
    }
  } catch (error) {
    console.error("Error in downloadChatAttachment:", error);
    return res
      .status(500)
      .json({ success: false, error: "Failed to download attachment" });
  }
};

// 🚩 دالة مساعدة جديدة لجلب رسائل محادثة مساحة العمل
export async function fetchWorkspaceMessages(workspaceId, userId, limit = 50) {
  console.log(
    `[WorkspaceChatController] Fetching messages for workspace: ${workspaceId}`
  );

  const admin = getAdminClient();

  // 1. التحقق من وصول المستخدم إلى مساحة العمل
  const hasAccess = await workspaceService.checkWorkspaceAccess(
    workspaceId,
    userId
  );
  if (!hasAccess) {
    console.error("❌ Access denied to workspace messages.");
    return [];
  }

  // 2. الحصول على chat_id الخاص بالـ workspace
  const { data: workspace, error: workspaceError } = await admin
    .from("workspaces")
    .select("chat_id")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (workspaceError || !workspace || !workspace.chat_id) {
    console.error("❌ Workspace chat ID not found:", workspaceError);
    return [];
  }

  const chatId = workspace.chat_id;

  // 3. جلب الرسائل
  const { data: messages, error: messagesError } = await admin
    .from("workspace_chat_messages")
    .select("*")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (messagesError) {
    console.error("❌ Error fetching workspace messages:", messagesError);
    return [];
  }

  return messages.reverse();
}

// ... (بقية الدوال الحالية: getWorkspaceChatMessages, downloadFile, إلخ)

// 🚩 تصدير دالة للحصول على معلومات مساحة العمل (افتراضية/تحتاج لتطبيق في الخدمة)
export async function getWorkspaceChatInfo(workspaceId) {
  // 💡 يجب استدعاء خدمة/وحدة نمطية لجلب اسم مساحة العمل
  const { data: workspace } = await getAdminClient()
    .from("workspaces")
    .select("name")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  return { name: workspace?.name || `مساحة العمل #${workspaceId}` };
}
