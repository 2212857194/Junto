// في ملف workspace.js - الإصدار المحسن والمُعدَّل
import express from "express";
import {
  createWorkspace,
  getWorkspaces,
  getWorkspaceById,
  updateWorkspace,
  deleteWorkspace,
  archiveWorkspace,
  restoreWorkspace,
  getWorkspaceMembers,
  inviteMember,
  removeMember,
  updateMemberRole,
  getWorkspaceMeetings,
  getWorkspaceRecordings,
  getWorkspaceFiles,
  getWorkspaceStats,
  getWorkspaceActivity,
  joinWorkspaceByCode,
  requestJoinWorkspace,
  acceptInvitationByToken,
  getWorkspaceSettings,
  regenerateAccessCode,
  getPendingInvitations,
  cancelInvitation,
  permanentDeleteWorkspace,
} from "../../controllers/workspace/workspacesController.js";
import {
  checkWorkspaceAccess,
  checkWorkspaceOwner,
  checkWorkspaceAdmin,
} from "../../middleware/auth/workspaceAuth.js";
import calendarController from "../../controllers/calendarController.js"; // ⬅️ تم التأكد من وجود هذا الاستيراد
import requireAuth from "../../middleware/auth/requireAuth.js";

const router = express.Router();

// 🔐 تطبيق المصادقة على جميع المسارات
router.use(requireAuth);

import { requireVerifiedForPrivateWorkspace } from "../../middleware/accountLevel.js";

// 📋 مسارات مساحات العمل الأساسية
// إذا كانت المساحة خاصة أو محمية بكلمة مرور، نطلب التحقق من البريد الإلكتروني أولاً
router.post("/", requireVerifiedForPrivateWorkspace(), createWorkspace);
router.get("/", getWorkspaces);

// مسار لجلب مساحات العمل الأكثر استخداماً (يجب أن يكون قبل مسارات ":id" لتجنب التصادم مع الـ slugs)
import WorkspaceMembersRepository from "../../infra/drizzle/repositories/WorkspaceMembersRepository.js";
import WorkspacesRepository from "../../infra/drizzle/repositories/WorkspacesRepository.js";

import { getMostUsedWorkspaces } from "../../controllers/workspace/workspacesController.js";

// requireAuth is already applied to the router via router.use(requireAuth)
router.get("/most-used", getMostUsedWorkspaces);

router.get("/:id", checkWorkspaceAccess, getWorkspaceById);
router.put("/:id", checkWorkspaceOwner, updateWorkspace);
router.delete("/:id", checkWorkspaceOwner, deleteWorkspace);
router.post("/:id/archive", checkWorkspaceOwner, archiveWorkspace);
router.post("/:id/restore", checkWorkspaceOwner, restoreWorkspace);
router.get("/:id/access-check", checkWorkspaceAccess, (req, res) => {
  // إذا مر المستخدم عبر checkWorkspaceAccess بنجاح (أي أنه عضو نشط)، نرجع 200 OK
  res.status(200).json({ success: true, message: "Access granted" });
});
// 👥 مسارات إدارة الأعضاء
router.get("/:id/members", checkWorkspaceAccess, getWorkspaceMembers);
router.post("/:id/members/invite", checkWorkspaceAdmin, inviteMember);
router.delete("/:id/members/:userId", checkWorkspaceAdmin, removeMember);
router.put("/:id/members/:userId", checkWorkspaceOwner, updateMemberRole);

// 🔗 مسارات الانضمام إلى مساحات العمل
router.post("/join/code", joinWorkspaceByCode);
router.post("/join/invite", acceptInvitationByToken);
router.post("/:id/join-request", requestJoinWorkspace);

// 🗓️ مسار إنشاء حدث التقويم لمساحة العمل - 🚨 التعديل المطلوب
// المسار: POST /api/v1/workspaces/:id/calendar/events
router.post(
  "/:workspace_id/calendar/events",
  checkWorkspaceAdmin, // التحقق من وصول المستخدم للمساحة قبل إنشاء الحدث
  calendarController.createWorkspaceEvent.bind(calendarController), // استخدام دالة التحكم
);

// Update workspace calendar event
router.put(
  "/:workspace_id/calendar/events/:event_id",
  checkWorkspaceAdmin,
  calendarController.updateWorkspaceEvent.bind(calendarController),
);

// Delete workspace calendar event
router.delete(
  "/:workspace_id/calendar/events/:event_id",
  checkWorkspaceAdmin,
  calendarController.deleteWorkspaceEvent.bind(calendarController),
);

router.get("/check-type/:code", async (req, res) => {
  try {
    const { code } = req.params;

    console.log(`🔍 التحقق من نوع المساحة بالرمز: ${code}`);

    // Use repository to find workspace by access code
    try {
      const workspace = await WorkspacesRepository.findByAccessCode(
        code.toUpperCase(),
      );
      if (!workspace || !workspace.is_active || workspace.is_archived) {
        console.log(`❌ لم يتم العثور على مساحة العمل: ${code}`);
        return res.status(404).json({
          success: false,
          error: "Workspace not found",
        });
      }

      console.log(
        `✅ تم العثور على المساحة: ${workspace.name}, النوع: ${workspace.access_mode}`,
      );

      res.json({
        success: true,
        access_mode: workspace.access_mode,
        name: workspace.name,
      });
    } catch (err) {
      console.error("❌ Error fetching workspace by access code:", err);
      return res
        .status(500)
        .json({ success: false, error: "Workspace lookup failed" });
    }
  } catch (error) {
    console.error("❌ Error checking workspace type:", error);
    res.status(500).json({
      success: false,
      error: "Failed to check workspace type",
    });
  }
});

// إضافة هذه المسارات الجديدة

// الحصول على إعدادات مساحة العمل (للمالك فقط)
router.get("/:id/settings", requireAuth, getWorkspaceSettings);

// توليد رمز انضمام جديد
router.post("/:id/regenerate-code", requireAuth, regenerateAccessCode);

// الحصول على قائمة الأعضاء
router.get("/:id/members", requireAuth, getWorkspaceMembers);

// الحصول على الدعوات المعلقة
router.get("/:id/invitations/pending", requireAuth, getPendingInvitations);

// إلغاء دعوة
router.delete("/:id/invitations/:invitationId", requireAuth, cancelInvitation);

// 📊 مسارات المحتوى والإحصائيات
router.get("/:id/meetings", checkWorkspaceAccess, getWorkspaceMeetings);
router.get("/:id/files", checkWorkspaceAccess, getWorkspaceFiles);
router.get("/:id/recordings", checkWorkspaceAccess, getWorkspaceRecordings);
router.get("/:id/stats", checkWorkspaceAccess, getWorkspaceStats);
router.get("/:id/activity", checkWorkspaceAccess, getWorkspaceActivity);

// في server/src/routes/workspace/workspace.js، أضف:

// استيراد وحدة التقارير
import {
  getAttendanceReport,
  getEngagementReport,
  getMembersReport,
  getMeetingsReport,
  exportReport,
  scheduleReport,
} from "../../controllers/workspace/workspaceReportsController.js";

// أضف هذه المسارات بعد المسارات الموجودة:

// 📊 مسارات التقارير والإحصائيات (للمالك فقط)
router.get("/:id/reports/attendance", checkWorkspaceOwner, getAttendanceReport);
router.get("/:id/reports/engagement", checkWorkspaceOwner, getEngagementReport);
router.get("/:id/reports/members", checkWorkspaceOwner, getMembersReport);
router.get("/:id/reports/meetings", checkWorkspaceOwner, getMeetingsReport);
router.get(
  "/:id/reports/export/:reportType",
  checkWorkspaceOwner,
  exportReport,
);
router.post("/:id/reports/schedule", checkWorkspaceOwner, scheduleReport);

// Permanent destructive delete (double-confirmation required)
router.post("/:id/purge", checkWorkspaceOwner, permanentDeleteWorkspace);

export default router;
