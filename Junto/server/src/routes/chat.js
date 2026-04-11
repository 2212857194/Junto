import express from "express";
import {
  getChatList,
  findOrCreatePersonalChat,
  getDirectMessages,
  markMessagesAsRead,
} from "../controllers/directChatController.js";
import requireAuth from "../middleware/auth/requireAuth.js";
import DirectMessagesRepository from "../infra/drizzle/repositories/DirectMessagesRepository.js";
import WorkspaceMembersRepository from "../infra/drizzle/repositories/WorkspaceMembersRepository.js";
import WorkspacesRepository from "../infra/drizzle/repositories/WorkspacesRepository.js";
import MessagesRepository from "../infra/drizzle/repositories/MessagesRepository.js";

const router = express.Router();

// 1. جلب قائمة المحادثات (DM + Workspace) للمستخدم الحالي
router.get("/list", requireAuth, getChatList);

// 2. إيجاد أو إنشاء محادثة شخصية
router.post("/dm/find-or-create", requireAuth, findOrCreatePersonalChat);

// 3. جلب رسائل الدردشة الشخصية
router.get("/dm/:chatId/messages", requireAuth, getDirectMessages);

// 4. تحديث حالة القراءة للرسائل
router.post("/dm/:chatId/mark-read", requireAuth, async (req, res) => {
  try {
    const { chatId } = req.params;
    const userId = req.user.id;
    await markMessagesAsRead(chatId, userId);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 5. جدد عدد الرسائل غير المقروءة للمستخدم
router.get("/unread-count", requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;

    // 1. حساب الرسائل غير المقروءة في الدردشات الشخصية (DM)
    const dmUnread = await DirectMessagesRepository.count({
      recipient_id: userId,
      is_read: false,
    });

    // 2. حساب الرسائل غير المقروءة في مساحات العمل
    let workspaceUnread = 0;

    // جلب مساحات العمل التي ينتمي إليها المستخدم
    // use findByUserId which returns active memberships for a user
    const userWorkspaces =
      await WorkspaceMembersRepository.findByUserId(userId);

    const workspaceIds = (userWorkspaces || [])
      .map((w) => w.workspace_id)
      .filter(Boolean);

    if (workspaceIds.length > 0) {
      // جمع chat_id لكل workspace
      const workspaceRows = await Promise.all(
        workspaceIds.map((wid) => WorkspacesRepository.findById(wid)),
      );
      const chatIds = workspaceRows
        .filter(Boolean)
        .map((r) => r.chat_id)
        .filter(Boolean);

      if (chatIds.length > 0) {
        // Count messages in last 24 hours for a quick approximation
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        workspaceUnread = await MessagesRepository.countByChatIdsSince(
          chatIds,
          since,
        );
      }
    }

    const totalUnread = (dmUnread || 0) + (workspaceUnread || 0);

    res.json({
      success: true,
      dmUnread: dmUnread || 0,
      workspaceUnread: workspaceUnread,
      totalUnread,
    });
  } catch (error) {
    console.error("Error getting unread count:", error);
    res.status(500).json({
      success: false,
      error: error.message || "Internal server error",
    });
  }
});

export default router;

// Additional DM endpoints for edit/delete/reactions/pin
router.post(
  "/dm/:chatId/messages/:messageId/edit",
  requireAuth,
  async (req, res) => {
    const controller = await import("../controllers/directChatController.js");
    return controller.editDirectMessage(req, res);
  },
);

router.delete(
  "/dm/:chatId/messages/:messageId",
  requireAuth,
  async (req, res) => {
    const controller = await import("../controllers/directChatController.js");
    return controller.deleteDirectMessage(req, res);
  },
);

router.post(
  "/dm/:chatId/messages/:messageId/react",
  requireAuth,
  async (req, res) => {
    const controller = await import("../controllers/directChatController.js");
    return controller.addDirectReaction(req, res);
  },
);

router.delete(
  "/dm/:chatId/messages/:messageId/react",
  requireAuth,
  async (req, res) => {
    const controller = await import("../controllers/directChatController.js");
    return controller.removeDirectReaction(req, res);
  },
);

router.post(
  "/dm/:chatId/messages/:messageId/pin",
  requireAuth,
  async (req, res) => {
    const controller = await import("../controllers/directChatController.js");
    return controller.pinDirectMessage(req, res);
  },
);

router.post(
  "/dm/:chatId/messages/:messageId/unpin",
  requireAuth,
  async (req, res) => {
    const controller = await import("../controllers/directChatController.js");
    return controller.unpinDirectMessage(req, res);
  },
);
