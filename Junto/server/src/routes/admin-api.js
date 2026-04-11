import express from "express";
import requireAuth from "../middleware/auth/requireAuth.js";
import AdminUsersRepository from "../infra/drizzle/repositories/AdminUsersRepository.js";
import SystemController from "../controllers/admin/systemController.js";
import RoomsRepository from "../infra/drizzle/repositories/RoomsRepository.js";
import RoomParticipantsRepository from "../infra/drizzle/repositories/RoomParticipantsRepository.js";
import WorkspaceFilesRepository from "../infra/drizzle/repositories/WorkspaceFilesRepository.js";
import SystemSettingsRepository from "../infra/drizzle/repositories/SystemSettingsRepository.js";

const router = express.Router();

// quick middleware to ensure the requester is an admin
async function ensureAdmin(req, res, next) {
  try {
    await requireAuth(req, res, async () => {});
  } catch (e) {}

  // If the auth middleware already sent a response (e.g. 401), stop here
  if (res.headersSent) return;

  if (!req.user || !req.user.id) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const admins = await AdminUsersRepository.findByUserId(req.user.id);
  if (!admins || admins.length === 0) {
    return res
      .status(403)
      .json({ success: false, message: "Admin access required" });
  }

  // attach admin meta to request
  req.admin = admins[0];
  next();
}

// System settings
router.get("/system/settings", ensureAdmin, (req, res) =>
  SystemController.getSettings(req, res),
);
router.put("/system/settings", ensureAdmin, (req, res) =>
  SystemController.updateSettings(req, res),
);
router.post("/system/maintenance", ensureAdmin, (req, res) =>
  SystemController.toggleMaintenance(req, res),
);

// Limits
router.get("/system/limits", ensureAdmin, (req, res) =>
  SystemController.getLimits(req, res),
);
router.put("/system/limits", ensureAdmin, (req, res) =>
  SystemController.updateLimits(req, res),
);

// Users
import UsersController from "../controllers/admin/usersController.js";
import AuthUsersRepository from "../infra/drizzle/repositories/AuthUsersRepository.js";
import AdminStatsController from "../controllers/admin/statsController.js";
router.get("/users", ensureAdmin, (req, res) =>
  UsersController.listUsers(req, res),
);
router.get("/users/:id", ensureAdmin, (req, res) =>
  UsersController.getUser(req, res),
);
router.put("/users/:id", ensureAdmin, (req, res) =>
  UsersController.updateUser(req, res),
);
// delete user (admin)
router.delete("/users/:id", ensureAdmin, (req, res) =>
  UsersController.deleteUser(req, res),
);
router.post("/users/:id/ban", ensureAdmin, (req, res) =>
  UsersController.banUser(req, res),
);
router.post("/users/:id/reset-password", ensureAdmin, (req, res) =>
  UsersController.resetPassword(req, res),
);
router.get("/users/:id/sessions", ensureAdmin, (req, res) =>
  UsersController.listSessions(req, res),
);
router.post("/users/:id/terminate-sessions", ensureAdmin, (req, res) =>
  UsersController.terminateSessions(req, res),
);

// Stats
router.get("/stats", ensureAdmin, (req, res) =>
  AdminStatsController.getStats(req, res),
);

// Roles & Permissions
import RolesController from "../controllers/admin/rolesController.js";

// list (POST used by AdminEngine for filtering)
router.post("/roles/list", ensureAdmin, (req, res) =>
  RolesController.listRoles(req, res),
);

// CRUD
router.post("/roles", ensureAdmin, (req, res) =>
  RolesController.createRole(req, res),
);
router.get("/roles/:id", ensureAdmin, (req, res) =>
  RolesController.getRole(req, res),
);
router.put("/roles/:id", ensureAdmin, (req, res) =>
  RolesController.updateRole(req, res),
);
router.delete("/roles/:id", ensureAdmin, (req, res) =>
  RolesController.deleteRole(req, res),
);

// assignment
router.post("/roles/:id/assign", ensureAdmin, (req, res) =>
  RolesController.assignRole(req, res),
);
router.post("/roles/:id/unassign", ensureAdmin, (req, res) =>
  RolesController.unassignRole(req, res),
);
router.get("/roles/:id/users", ensureAdmin, (req, res) =>
  RolesController.listRoleUsers(req, res),
);

// user <-> roles
router.get("/users/:id/roles", ensureAdmin, (req, res) =>
  RolesController.listUserRoles(req, res),
);

// Workspaces administration
import WorkspacesController from "../controllers/admin/workspacesController.js";
router.get("/workspaces", ensureAdmin, (req, res) =>
  WorkspacesController.listWorkspaces(req, res),
);
router.get("/workspaces/:id", ensureAdmin, (req, res) =>
  WorkspacesController.getWorkspace(req, res),
);
router.post("/workspaces", ensureAdmin, (req, res) =>
  WorkspacesController.createWorkspace(req, res),
);
router.put("/workspaces/:id", ensureAdmin, (req, res) =>
  WorkspacesController.updateWorkspace(req, res),
);
router.delete("/workspaces/:id", ensureAdmin, (req, res) =>
  WorkspacesController.deleteWorkspace(req, res),
);
router.post("/workspaces/:id/owner", ensureAdmin, (req, res) =>
  WorkspacesController.changeOwner(req, res),
);
router.get("/workspaces/:id/stats", ensureAdmin, (req, res) =>
  WorkspacesController.stats(req, res),
);

// Workspace members management
router.get("/workspaces/:id/members", ensureAdmin, (req, res) =>
  WorkspacesController.listMembers(req, res),
);
router.put("/workspaces/:id/members/:userId/role", ensureAdmin, (req, res) =>
  WorkspacesController.updateMemberRole(req, res),
);
router.delete("/workspaces/:id/members/:userId", ensureAdmin, (req, res) =>
  WorkspacesController.removeMember(req, res),
);

// Meetings / Rooms
import MeetingsController from "../controllers/admin/meetingsController.js";
router.get("/meetings", ensureAdmin, (req, res) =>
  MeetingsController.listMeetings(req, res),
);
router.get("/meetings/:id", ensureAdmin, (req, res) =>
  MeetingsController.getMeeting(req, res),
);
router.post("/meetings/:id/force-end", ensureAdmin, (req, res) =>
  MeetingsController.forceEnd(req, res),
);
router.delete("/personal-rooms/:id", ensureAdmin, (req, res) =>
  MeetingsController.deletePersonalRoom(req, res),
);
router.put("/meetings/:id/settings", ensureAdmin, (req, res) =>
  MeetingsController.updateRoomSettings(req, res),
);

// Files & Content moderation
import FilesController from "../controllers/admin/filesController.js";
router.get("/files", ensureAdmin, (req, res) =>
  FilesController.listFiles(req, res),
);
router.delete("/files/:id", ensureAdmin, (req, res) =>
  FilesController.deleteFile(req, res),
);
router.get("/files/storage-usage", ensureAdmin, (req, res) =>
  FilesController.storageUsage(req, res),
);

// Chat moderation
import ChatController from "../controllers/admin/chatController.js";
router.get("/chat/messages", ensureAdmin, (req, res) =>
  ChatController.listMessages(req, res),
);
router.delete("/chat/messages/:id", ensureAdmin, (req, res) =>
  ChatController.deleteMessage(req, res),
);
router.post("/chat/disable-user", ensureAdmin, (req, res) =>
  ChatController.disableChatForUser(req, res),
);

// Audit logs
import AuditController from "../controllers/admin/auditController.js";
router.get("/logs", ensureAdmin, (req, res) =>
  AuditController.searchLogs(req, res),
);

// AI management
import AIController from "../controllers/admin/aiController.js";
router.get("/ai/settings", ensureAdmin, (req, res) =>
  AIController.getSetting(req, res),
);
router.get("/ai/settings/:id", ensureAdmin, (req, res) =>
  AIController.getSetting(req, res),
);
router.put("/ai/settings/:workspace_id", ensureAdmin, (req, res) =>
  AIController.updateSetting(req, res),
);
router.post("/ai/settings/:workspace_id/toggle", ensureAdmin, (req, res) =>
  AIController.toggleFeature(req, res),
);
router.delete("/ai/settings/:id", ensureAdmin, (req, res) =>
  AIController.deleteSetting(req, res),
);

// AI analyze endpoint (activate analyze route)
router.post("/ai/analyze", ensureAdmin, (req, res) =>
  AIController.analyze(req, res),
);

// Integrations
import IntegrationsController from "../controllers/admin/integrationsController.js";
router.get("/integrations", ensureAdmin, (req, res) =>
  IntegrationsController.list(req, res),
);
router.post("/integrations/calendar/:id/deactivate", ensureAdmin, (req, res) =>
  IntegrationsController.deactivateCalendar(req, res),
);
router.delete("/integrations/lms/:id", ensureAdmin, (req, res) =>
  IntegrationsController.deleteLms(req, res),
);

// Analytics & exports
import AnalyticsController from "../controllers/admin/analyticsController.js";
router.get("/analytics/summary", ensureAdmin, (req, res) =>
  AnalyticsController.summary(req, res),
);
router.get("/analytics/export", ensureAdmin, (req, res) =>
  AnalyticsController.exportReport(req, res),
);

// Generic model list endpoint used by AdminEngine
router.post("/:model/list", ensureAdmin, async (req, res) => {
  try {
    const { model } = req.params;
    const {
      page = 1,
      limit = 25,
      filters = {},
      search = "",
      sort = null,
    } = req.body || {};

    if (model === "users") {
      const data = await AuthUsersRepository.searchWithFilters({
        search: search || filters.search || "",
        email: filters.email || null,
        role: filters.role || null,
        status: filters.status || null,
        page,
        limit,
      });

      const total = await AuthUsersRepository.countWithFilters({
        search: search || filters.search || "",
        email: filters.email || null,
        role: filters.role || null,
        status: filters.status || null,
      });

      const pages = Math.ceil(total / limit);

      return res.json({ success: true, data, total, pages });
    }

    if (model === "rooms") {
      const where = {};
      if (filters.workspace_id) where.workspace_id = filters.workspace_id;
      if (filters.is_active !== undefined) where.is_active = filters.is_active;
      if (filters.is_scheduled !== undefined)
        where.is_scheduled = filters.is_scheduled;
      if (search) where.search = search;

      const data = await RoomsRepository.findMany({ where, page, limit });
      // augment with participant counts using a single grouped query
      try {
        const roomIds = (data || [])
          .map((r) => r.room_id || r.id || r.roomId)
          .filter(Boolean);
        if (roomIds.length > 0) {
          const countsMap =
            await RoomParticipantsRepository.countActiveByRooms(roomIds);
          for (const r of data) {
            const rid = String(r.room_id || r.id || r.roomId || "");
            r.participant_count = Number(countsMap[rid] || 0);
          }
        } else {
          for (const r of data) r.participant_count = r.participant_count || 0;
        }
      } catch (e) {
        // non-fatal
      }
      const total = await RoomsRepository.countWhere({ where });
      const pages = Math.ceil(total / limit);
      return res.json({ success: true, data, total, pages });
    }

    if (model === "storage") {
      const workspace_id = filters.workspace_id || null;
      const data = await WorkspaceFilesRepository.findMany({
        workspace_id,
        page,
        limit,
      });
      const total = await WorkspaceFilesRepository.countWhere({ workspace_id });
      const pages = Math.ceil(total / limit);
      return res.json({ success: true, data, total, pages });
    }

    if (model === "system_settings") {
      const rows = await SystemSettingsRepository.findMany();
      const data = rows || [];
      const total = data.length;
      const pages = Math.ceil(total / limit) || 1;
      return res.json({ success: true, data, total, pages });
    }

    // Provide safe empty responses for admin models not yet implemented by list endpoint
    if (
      model === "dashboard" ||
      model === "audit_logs" ||
      model === "ai_settings" ||
      model === "analytics"
    ) {
      // Provide a safe empty response for pages that don't implement list yet
      return res.json({ success: true, data: [], total: 0, pages: 0 });
    }

    return res.status(400).json({ success: false, message: "Unknown model" });
  } catch (error) {
    console.error("admin list error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
