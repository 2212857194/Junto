import express from "express";
import multer from "multer";
import {
  getWorkspaceChatMessages,
  sendChatMessage,
  editChatMessage,
  deleteChatMessage,
  pinChatMessage,
  unpinChatMessage,
  addReaction,
  removeReaction,
  getPinnedMessages,
  searchMessages,
  uploadChatAttachments,
  downloadChatAttachment,
  getLastReadMessage,
  setLastReadMessage,
} from "../../controllers/workspace/workspaceChatController.js";
import { checkWorkspaceAccess } from "../../middleware/auth/workspaceAuth.js";

// multer for in-memory uploads
const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 200 * 1024 * 1024 } });

const router = express.Router();

// جلب رسائل الدردشة
router.get("/:id/chat", checkWorkspaceAccess, getWorkspaceChatMessages);

// البحث في الرسائل
router.get("/:id/chat/search", checkWorkspaceAccess, searchMessages);

// جلب الرسائل المثبتة
router.get("/:id/chat/pinned", checkWorkspaceAccess, getPinnedMessages);

// رفع مرفقات الدردشة
router.post(
  "/:id/chat/attachments",
  checkWorkspaceAccess,
  upload.array("files"),
  uploadChatAttachments
);

// Get / set last-read message for this user in the workspace
router.get("/:id/chat/last_read", checkWorkspaceAccess, getLastReadMessage);
router.post("/:id/chat/last_read", checkWorkspaceAccess, setLastReadMessage);

// Proxy download for attachments (ensures correct headers and avoids CORS issues)
router.get(
  "/:id/chat/attachments/download",
  checkWorkspaceAccess,
  downloadChatAttachment
);

// إرسال رسالة
router.post("/:id/chat", checkWorkspaceAccess, sendChatMessage);

// تعديل رسالة
router.put("/:id/chat/:messageId", checkWorkspaceAccess, editChatMessage);

// حذف رسالة
router.delete("/:id/chat/:messageId", checkWorkspaceAccess, deleteChatMessage);

// تثبيت/إلغاء تثبيت رسالة
router.post("/:id/chat/:messageId/pin", checkWorkspaceAccess, pinChatMessage);
router.delete(
  "/:id/chat/:messageId/pin",
  checkWorkspaceAccess,
  unpinChatMessage
);

// إضافة/إزالة رد فعل
router.post("/:id/chat/:messageId/reaction", checkWorkspaceAccess, addReaction);
router.delete(
  "/:id/chat/:messageId/reaction",
  checkWorkspaceAccess,
  removeReaction
);

export default router;
