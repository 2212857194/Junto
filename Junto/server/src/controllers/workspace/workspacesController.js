// NOTE: direct import from config/database.js removed per refactor checklist. Database access should be performed via repositories in infra/drizzle/repositories.
import * as workspaceService from "../../services/workspace/workspaceService.js";
import bcrypt from "bcryptjs";
import * as workspaceMemberService from "../../services/workspace/workspaceMemberService.js";
import * as workspaceInvitationService from "../../services/workspace/workspaceInvitationService.js";
import * as workspaceReportService from "../../services/workspace/workspaceReportService.js";
import * as workspaceAnalyticsService from "../../services/workspace/workspaceAnalyticsService.js";
import {
  isValidEmail,
  normalizeWorkspaceUpdateData,
  processMemberEmails,
  generateAccessCode,
} from "../../utils/helpers.js";

// استيراد المستودعات
import WorkspacesRepository from "../../infra/drizzle/repositories/WorkspacesRepository.js";
import WorkspaceMembersRepository from "../../infra/drizzle/repositories/WorkspaceMembersRepository.js";
import WorkspaceInvitationsRepository from "../../infra/drizzle/repositories/WorkspaceInvitationsRepository.js";
import WorkspaceFilesRepository from "../../infra/drizzle/repositories/WorkspaceFilesRepository.js";
import WorkspaceActivityLogRepository from "../../infra/drizzle/repositories/WorkspaceActivityLogRepository.js";
import WorkspaceJoinRequestsRepository from "../../infra/drizzle/repositories/WorkspaceJoinRequestsRepository.js";
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import RoomRecordingsRepository from "../../infra/drizzle/repositories/RoomRecordingsRepository.js";
import WorkspaceFileViewsRepository from "../../infra/drizzle/repositories/WorkspaceFileViewsRepository.js";
import ChatsRepository from "../../infra/drizzle/repositories/ChatsRepository.js";
import WorkspaceStatsRepository from "../../infra/drizzle/repositories/WorkspaceStatsRepository.js";
import tebiStorageService from "../../services/tebiStorageService.js";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";

export const createWorkspace = async (req, res) => {
  try {
    const {
      name,
      description,
      type = "meeting",
      image_url,
      color = "#3b82f6",
      privacy_setting = "private",
      password,
      members,
      calendar_integration = false,
      ai_enabled = false,
      auto_recording = false,
      retention_days = 90,
    } = req.body;
    const userId = req.user.id;

    // التأكد من أن النوع مسموح به
    // allowed workspace types must match DB enum values
    const allowedTypes = ["meeting", "education", "business", "community"];
    const workspaceType = allowedTypes.includes(type) ? type : "meeting";

    // Normalize incoming field names
    const access_mode = privacy_setting;
    const calendar_integrated = calendar_integration;

    // التحقق من صحة البيانات
    const validation = workspaceService.validateWorkspaceCreation({
      name,
      privacy_setting: access_mode,
      password,
    });
    if (!validation.isValid) {
      return res.status(400).json({ error: validation.errors });
    }

    // إنشاء مساحة العمل
    const workspace = await WorkspacesRepository.create({
      name: name.trim(),
      description: description?.trim() || "",
      type: workspaceType,
      image_url,
      color,
      access_mode,
      password_hash: password ? await bcrypt.hash(password, 10) : null,
      created_by: userId,
      calendar_integrated,
      ai_enabled: Boolean(ai_enabled),
      auto_recording: Boolean(auto_recording),
      retention_days: parseInt(retention_days) || 90,
      access_code: generateAccessCode(),
    });

    // إضافة المالك كعضو
    await WorkspaceMembersRepository.addMember({
      workspace_id: workspace.workspace_id,
      user_id: userId,
      role: "owner",
      invited_by: userId,
      joined_at: new Date(),
    });

    // معالجة الأعضاء المدعوين إذا وجدوا
    if (members) {
      const memberEmails = processMemberEmails(members);

      // إرسال الدعوات
      for (const email of memberEmails) {
        if (email && isValidEmail(email)) {
          await WorkspaceInvitationsRepository.create({
            workspace_id: workspace.workspace_id,
            invited_by: userId,
            invited_email: email,
            role: "member",
            invitation_token: generateAccessCode() + Date.now(),
            status: "pending",
            expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 أيام
          });
        }
      }
    }

    res.status(201).json({
      success: true,
      message: "Workspace created successfully",
      workspace,
    });
  } catch (error) {
    console.error("Error creating workspace:", error);
    res.status(500).json({ error: "Failed to create workspace" });
  }
};

export const getWorkspaces = async (req, res) => {
  try {
    const userId = req.user.id;

    // جلب المساحات التي أنشأها المستخدم
    const ownedWorkspaces = await WorkspacesRepository.findByCreator(
      userId,
      false,
    );

    // جلب المساحات المنضم إليها (باستثناء تلك التي هو مالكها)
    const memberWorkspaces =
      await WorkspaceMembersRepository.findByUserId(userId);

    // تصفية المساحات التي هو مالكها
    const joinedWorkspaces = [];
    for (const member of memberWorkspaces) {
      if (member.role !== "owner") {
        const workspace = await WorkspacesRepository.findById(
          member.workspace_id,
        );
        if (workspace && !workspace.is_archived) {
          joinedWorkspaces.push(workspace);
        }
      }
    }

    const workspaces = {
      owned: ownedWorkspaces || [],
      joined: joinedWorkspaces,
    };

    // Augment workspaces with realtime member counts and upcoming meetings to avoid stale total_members
    const augment = async (ws) => {
      if (!ws) return ws;
      const total_members = await WorkspaceMembersRepository.countActiveMembers(
        ws.workspace_id,
      );
      // best-effort: compute upcoming meetings count
      let upcoming_meetings_count = 0;
      try {
        const meetings = await RoomsRepository.findMany({
          where: { workspace_id: ws.workspace_id },
          limit: 10000,
        });
        upcoming_meetings_count = (meetings || []).filter(
          (m) => m.is_scheduled && m.scheduled_start_time > new Date(),
        ).length;
      } catch (e) {
        // ignore and leave default 0
      }

      return { ...ws, total_members, upcoming_meetings_count };
    };

    if (Array.isArray(workspaces.owned) && workspaces.owned.length > 0) {
      workspaces.owned = await Promise.all(
        workspaces.owned.map((w) => augment(w)),
      );
    }

    if (Array.isArray(workspaces.joined) && workspaces.joined.length > 0) {
      workspaces.joined = await Promise.all(
        workspaces.joined.map((w) => augment(w)),
      );
    }

    res.json({
      success: true,
      workspaces,
    });
  } catch (error) {
    console.error("Error fetching workspaces:", error);
    res.status(500).json({ error: "Failed to fetch workspaces" });
  }
};

export const getMostUsedWorkspaces = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res
        .status(401)
        .json({ error: "unauthenticated", message: "User context missing" });
    }

    const workspaceRepo = WorkspacesRepository;
    const mostUsed = await workspaceRepo.findMostUsedByUserId(req.user.id);

    return res.status(200).json({ success: true, workspaces: mostUsed || [] });
  } catch (error) {
    console.error("[WorkspacesController] getMostUsedWorkspaces Error:", error);
    return res.status(500).json({ error: "internal_server_error" });
  }
};

export const getWorkspaceById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // التحقق من الوصول
    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) {
      return res.status(403).json({ error: "Access denied" });
    }

    // جلب مساحة العمل
    const workspace = await WorkspacesRepository.findById(id);
    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    // جلب الإحصائيات
    const stats = await workspaceService.calculateWorkspaceStats(id);

    res.json({
      success: true,
      workspace: {
        ...workspace,
        stats,
      },
    });
  } catch (error) {
    console.error("Error fetching workspace:", error);
    res.status(500).json({ error: "Failed to fetch workspace" });
  }
};

export const updateWorkspace = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const updateData = req.body;

    // التحقق من الملكية
    const isOwner = await workspaceService.checkWorkspaceOwnership(id, userId);
    if (!isOwner) {
      return res
        .status(403)
        .json({ error: "Only workspace owner can update workspace" });
    }

    // تطبيع البيانات للتحديث
    const normalizedUpdate = normalizeWorkspaceUpdateData(updateData);

    const workspace = await WorkspacesRepository.update(id, normalizedUpdate);
    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    res.json({
      success: true,
      message: "Workspace updated successfully",
      workspace,
    });
  } catch (error) {
    console.error("Error updating workspace:", error);
    res.status(500).json({ error: "Failed to update workspace" });
  }
};

export const deleteWorkspace = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // التحقق من الملكية
    const isOwner = await workspaceService.checkWorkspaceOwnership(id, userId);
    if (!isOwner) {
      return res
        .status(403)
        .json({ error: "Only workspace owner can delete workspace" });
    }

    const workspace = await WorkspacesRepository.softDelete(id);
    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    res.json({
      success: true,
      message: "Workspace deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting workspace:", error);
    res.status(500).json({ error: "Failed to delete workspace" });
  }
};

export const archiveWorkspace = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const isOwner = await workspaceService.checkWorkspaceOwnership(id, userId);
    if (!isOwner) {
      return res
        .status(403)
        .json({ error: "Only workspace owner can archive workspace" });
    }

    const workspace = await WorkspacesRepository.update(id, {
      is_archived: true,
      updated_at: new Date(),
    });

    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    res.json({
      success: true,
      message: "Workspace archived successfully",
    });
  } catch (error) {
    console.error("Error archiving workspace:", error);
    res.status(500).json({ error: "Failed to archive workspace" });
  }
};

export const restoreWorkspace = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const isOwner = await workspaceService.checkWorkspaceOwnership(id, userId);
    if (!isOwner) {
      return res
        .status(403)
        .json({ error: "Only workspace owner can restore workspace" });
    }

    const workspace = await WorkspacesRepository.update(id, {
      is_archived: false,
      updated_at: new Date(),
    });

    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    res.json({
      success: true,
      message: "Workspace restored successfully",
    });
  } catch (error) {
    console.error("Error restoring workspace:", error);
    res.status(500).json({ error: "Failed to restore workspace" });
  }
};

export const getWorkspaceMembers = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) {
      return res.status(403).json({ error: "Access denied" });
    }

    // Fetch membership rows
    const members = await WorkspaceMembersRepository.findByWorkspaceId(id);

    // Enrich with user profile data where possible so the client can render
    // names and avatars instead of placeholders.
    const enriched = await Promise.all(
      (members || []).map(async (m) => {
        try {
          const user = await AuthUsersRepository.findById(m.user_id);
          return { ...m, user };
        } catch (e) {
          return m;
        }
      }),
    );

    res.json({
      success: true,
      members: enriched,
    });
  } catch (error) {
    console.error("Error fetching workspace members:", error);
    res.status(500).json({ error: "Failed to fetch workspace members" });
  }
};

export const getWorkspaceRecordings = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) {
      return res.status(403).json({ error: "Access denied" });
    }

    // Fetch rooms for this workspace
    const rooms = await RoomsRepository.findMany({
      where: { workspace_id: id },
      limit: 10000,
    });
    const roomIds = (rooms || []).map((r) => r.room_id).filter(Boolean);

    // Aggregate recordings for each room
    const recordings = [];
    for (const rid of roomIds) {
      const recs = await RoomRecordingsRepository.findByRoomId(rid, {
        page: 1,
        limit: 1000,
      });
      if (Array.isArray(recs)) recordings.push(...recs);
    }

    res.json({ success: true, recordings });
  } catch (error) {
    console.error("Error fetching workspace recordings:", error);
    res.status(500).json({ error: "Failed to fetch workspace recordings" });
  }
};

export const inviteMember = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { email, role } = req.body;

    // التحقق من صلاحيات الأدمن
    const member = await WorkspaceMembersRepository.findActiveMember(
      id,
      userId,
    );
    if (!member || (member.role !== "owner" && member.role !== "admin")) {
      return res
        .status(403)
        .json({ error: "Admin privileges required to invite members" });
    }

    const invitation = await WorkspaceInvitationsRepository.create({
      workspace_id: id,
      invited_by: userId,
      invited_email: email,
      role: role || "member",
      invitation_token: generateAccessCode() + Date.now(),
      status: "pending",
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    res.json({
      success: true,
      message: "Invitation sent successfully",
      invitation,
    });
  } catch (error) {
    console.error("Error inviting member:", error);
    res.status(500).json({ error: "Failed to invite member" });
  }
};

export const removeMember = async (req, res) => {
  try {
    const { id, userId } = req.params;
    const currentUserId = req.user.id;

    // لا يمكن للمستخدم إزالة نفسه
    if (userId === currentUserId) {
      return res
        .status(400)
        .json({ error: "Cannot remove yourself from workspace" });
    }

    // التحقق من صلاحيات الأدمن
    const currentMember = await WorkspaceMembersRepository.findActiveMember(
      id,
      currentUserId,
    );
    if (
      !currentMember ||
      (currentMember.role !== "owner" && currentMember.role !== "admin")
    ) {
      return res
        .status(403)
        .json({ error: "Admin privileges required to remove members" });
    }

    await WorkspaceMembersRepository.removeMember(id, userId);

    res.json({
      success: true,
      message: "Member removed successfully",
    });
  } catch (error) {
    console.error("Error removing member:", error);
    res.status(500).json({ error: "Failed to remove member" });
  }
};

export const updateMemberRole = async (req, res) => {
  try {
    const { id, userId } = req.params;
    const currentUserId = req.user.id;
    const { role } = req.body;

    // لا يمكن تغيير دور المالك
    const targetMember = await WorkspaceMembersRepository.findActiveMember(
      id,
      userId,
    );
    if (targetMember && targetMember.role === "owner" && role !== "owner") {
      return res.status(400).json({ error: "Cannot change owner role" });
    }

    // يجب أن يكون المالك فقط هو من يغير الأدوار
    const currentMember = await WorkspaceMembersRepository.findActiveMember(
      id,
      currentUserId,
    );
    if (!currentMember || currentMember.role !== "owner") {
      return res
        .status(403)
        .json({ error: "Only workspace owner can update member roles" });
    }

    await WorkspaceMembersRepository.updateRole(id, userId, role);

    res.json({
      success: true,
      message: "Member role updated successfully",
    });
  } catch (error) {
    console.error("Error updating member role:", error);
    res.status(500).json({ error: "Failed to update member role" });
  }
};

export const getWorkspaceMeetings = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) {
      return res.status(403).json({ error: "Access denied" });
    }

    // TODO: استبدال هذا باستدعاء مستودع الغرف عندما يكون متاحاً
    // حالياً نستخدم الخدمة
    const meetings = await workspaceService.getWorkspaceMeetings(id);

    res.json({
      success: true,
      meetings,
    });
  } catch (error) {
    console.error("Error fetching workspace meetings:", error);
    res.status(500).json({ error: "Failed to fetch workspace meetings" });
  }
};

export const getWorkspaceFiles = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) {
      return res.status(403).json({ error: "Access denied" });
    }

    const files = await WorkspaceFilesRepository.listByWorkspace(id);

    res.json({
      success: true,
      files,
    });
  } catch (error) {
    console.error("Error fetching workspace files:", error);
    res.status(500).json({ error: "Failed to fetch workspace files" });
  }
};

export const getWorkspaceStats = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) {
      return res.status(403).json({ error: "Access denied" });
    }

    const stats = await workspaceService.calculateWorkspaceStats(id);

    res.json({
      success: true,
      stats,
    });
  } catch (error) {
    console.error("Error fetching workspace stats:", error);
    res.status(500).json({ error: "Failed to fetch workspace stats" });
  }
};

export const getWorkspaceActivity = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const hasAccess = await workspaceService.checkWorkspaceAccess(id, userId);
    if (!hasAccess) {
      return res.status(403).json({ error: "Access denied" });
    }

    const activities = await WorkspaceActivityLogRepository.findByWorkspaceId(
      id,
      50,
    );

    res.json({
      success: true,
      activities,
    });
  } catch (error) {
    console.error("Error fetching workspace activity:", error);
    res.status(500).json({ error: "Failed to fetch workspace activity" });
  }
};

export const joinWorkspaceByCode = async (req, res) => {
  try {
    const { joinCode } = req.body;
    const userId = req.user.id;

    console.log(`🔑 محاولة الانضمام باستخدام الرمز: ${joinCode}`);

    // البحث باستخدام access_code
    const workspace = await WorkspacesRepository.findByAccessCode(joinCode);

    if (!workspace || !workspace.is_active || workspace.is_archived) {
      console.error("❌ لم يتم العثور على مساحة العمل بالرمز:", joinCode);
      return res.status(404).json({
        success: false,
        error: "Invalid access code or workspace not found",
      });
    }

    // إذا كانت مساحة العمل محمية بكلمة مرور، يجب التحقق من كلمة المرور
    if (workspace.access_mode === "password_protected") {
      const { password } = req.body;
      if (!password) {
        return res.status(400).json({
          success: false,
          error: "Password is required for this workspace",
        });
      }

      const isValidPassword = await bcrypt.compare(
        password,
        workspace.password_hash,
      );
      if (!isValidPassword) {
        return res.status(401).json({
          success: false,
          error: "Invalid password",
        });
      }
    }

    // التحقق إذا كان المستخدم عضو مسبقاً
    const existingMember = await WorkspaceMembersRepository.findActiveMember(
      workspace.workspace_id,
      userId,
    );
    if (existingMember) {
      return res.status(400).json({
        success: false,
        error: "You are already a member of this workspace",
      });
    }

    // إضافة المستخدم كعضو
    await WorkspaceMembersRepository.addMember({
      workspace_id: workspace.workspace_id,
      user_id: userId,
      role: "member",
      invited_by: userId,
      joined_at: new Date(),
    });

    console.log(`✅ تم الانضمام بنجاح لمساحة العمل: ${workspace.name}`);

    res.json({
      success: true,
      message: "Successfully joined workspace",
      workspace,
    });
  } catch (error) {
    console.error("❌ Error joining workspace by code:", error);
    res.status(500).json({
      success: false,
      error: "Failed to join workspace",
    });
  }
};

export const joinWorkspaceByInvite = async (req, res) => {
  try {
    const { token } = req.body;
    const userId = req.user.id;

    if (!token) {
      return res.status(400).json({
        success: false,
        error: "Token is required",
      });
    }

    // استخدام service الدعوات
    const invitation =
      await workspaceInvitationService.getInvitationByToken(token);

    if (!invitation) {
      return res.status(404).json({
        success: false,
        error: "Invitation not found or expired",
      });
    }

    if (invitation.status === "accepted") {
      return res.status(400).json({
        success: false,
        error: "Invitation already accepted",
      });
    }

    // إضافة العضو
    const newMember = await WorkspaceMembersRepository.addMember({
      workspace_id: invitation.workspace_id,
      user_id: userId,
      role: invitation.role,
      invited_by: invitation.invited_by,
      joined_at: new Date(),
    });

    // تحديث حالة الدعوة
    await WorkspaceInvitationsRepository.markAccepted(token, userId);

    res.json({
      success: true,
      message: "Invitation accepted and joined workspace successfully",
      member: newMember,
      workspace_id: invitation.workspace_id,
    });
  } catch (error) {
    console.error("❌ Error accepting invitation by token:", error);
    res.status(500).json({
      success: false,
      error: "Failed to accept invitation",
    });
  }
};

export const requestJoinWorkspace = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { message } = req.body;

    const existingRequest =
      await WorkspaceJoinRequestsRepository.findPendingByWorkspaceAndUser(
        id,
        userId,
      );

    if (existingRequest) {
      return res.status(400).json({
        error: "You already have a pending request to join this workspace",
      });
    }

    const joinRequest = await WorkspaceJoinRequestsRepository.create({
      workspace_id: id,
      user_id: userId,
      message,
      status: "pending",
    });

    res.json({
      success: true,
      message: "Join request submitted successfully",
      joinRequest,
    });
  } catch (error) {
    console.error("Error requesting to join workspace:", error);
    res.status(500).json({ error: "Failed to submit join request" });
  }
};

export const acceptInvitationByToken = async (req, res) => {
  try {
    const { token } = req.body;
    const userId = req.user.id;

    if (!token) {
      return res.status(400).json({ error: "Token is required" });
    }

    // التحقق وقبول الدعوة
    const invitation = await WorkspaceInvitationsRepository.findByToken(token);

    if (!invitation) {
      return res.status(404).json({ error: "Invitation not found or expired" });
    }

    if (invitation.status === "accepted") {
      return res.status(400).json({ error: "Invitation already accepted" });
    }

    if (invitation.status === "expired") {
      return res.status(400).json({ error: "Invitation expired" });
    }

    // 1. إضافة العضو
    const newMember = await WorkspaceMembersRepository.addMember({
      workspace_id: invitation.workspace_id,
      user_id: userId,
      role: invitation.role,
      invited_by: invitation.invited_by,
      joined_at: new Date(),
    });

    // 2. تحديث حالة الدعوة
    await WorkspaceInvitationsRepository.markAccepted(token, userId);

    // 3. تحديث إحصائيات مساحة العمل
    await workspaceService.updateWorkspaceStats(invitation.workspace_id);

    res.json({
      success: true,
      message: "Invitation accepted and joined workspace successfully",
      member: newMember,
      workspace_id: invitation.workspace_id,
    });
  } catch (error) {
    console.error("Error accepting invitation by token:", error);
    res.status(500).json({ error: "Failed to accept invitation" });
  }
};

export const getWorkspaceSettings = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // التحقق من أن المستخدم هو مالك مساحة العمل أو أدمن (للاطلاع فقط)
    const member = await WorkspaceMembersRepository.findActiveMember(
      id,
      userId,
    );
    // Allow owners and admins to read settings; destructive actions remain owner-only.
    if (!member || (member.role !== "owner" && member.role !== "admin")) {
      return res
        .status(403)
        .json({ error: "Only workspace owner or admin can access settings" });
    }

    // جلب إعدادات مساحة العمل
    const workspace = await WorkspacesRepository.findById(id);
    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    res.json({
      success: true,
      settings: workspace,
    });
  } catch (error) {
    console.error("Error fetching workspace settings:", error);
    res.status(500).json({ error: "Failed to fetch workspace settings" });
  }
};

export const regenerateAccessCode = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // التحقق من أن المستخدم هو مالك مساحة العمل
    const member = await WorkspaceMembersRepository.findActiveMember(
      id,
      userId,
    );
    if (!member || member.role !== "owner") {
      return res
        .status(403)
        .json({ error: "Only workspace owner can regenerate access code" });
    }

    // توليد رمز جديد
    const access_code = generateAccessCode();

    const workspace = await WorkspacesRepository.update(id, { access_code });
    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    res.json({
      success: true,
      access_code: workspace.access_code,
    });
  } catch (error) {
    console.error("Error regenerating access code:", error);
    res.status(500).json({ error: "Failed to regenerate access code" });
  }
};

export const getPendingInvitations = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // التحقق من أن المستخدم لديه صلاحيات كافية (مالك أو أدمن)
    const member = await WorkspaceMembersRepository.findActiveMember(
      id,
      userId,
    );
    if (!member || (member.role !== "owner" && member.role !== "admin")) {
      return res
        .status(403)
        .json({ error: "Only workspace owner or admin can view invitations" });
    }

    const invitations = await WorkspaceInvitationsRepository.findByWorkspaceId(
      id,
      "pending",
    );

    res.json({
      success: true,
      invitations,
    });
  } catch (error) {
    console.error("Error fetching pending invitations:", error);
    res.status(500).json({ error: "Failed to fetch pending invitations" });
  }
};

export const cancelInvitation = async (req, res) => {
  try {
    const { id, invitationId } = req.params;
    const userId = req.user.id;

    // التحقق من أن المستخدم هو مالك مساحة العمل
    const member = await WorkspaceMembersRepository.findActiveMember(
      id,
      userId,
    );
    if (!member || member.role !== "owner") {
      return res
        .status(403)
        .json({ error: "Only workspace owner can cancel invitations" });
    }

    const invitation =
      await WorkspaceInvitationsRepository.cancel(invitationId);
    if (!invitation) {
      return res.status(404).json({ error: "Invitation not found" });
    }

    res.json({
      success: true,
      message: "Invitation cancelled successfully",
    });
  } catch (error) {
    console.error("Error cancelling invitation:", error);
    res.status(500).json({ error: "Failed to cancel invitation" });
  }
};

export const permanentDeleteWorkspace = async (req, res) => {
  try {
    const { id } = req.params;
    const { confirm } = req.body || {};
    const userId = req.user.id;

    // owner check
    const isOwner = await workspaceService.checkWorkspaceOwnership(id, userId);
    if (!isOwner) {
      return res.status(403).json({
        error: "Only workspace owner can permanently delete workspace",
      });
    }

    const workspace = await WorkspacesRepository.findById(id);
    if (!workspace)
      return res.status(404).json({ error: "Workspace not found" });

    // require explicit confirmation string: DELETE <workspace_id>
    if (
      !confirm ||
      String(confirm).trim() !== `DELETE ${workspace.workspace_id}`
    ) {
      return res.status(400).json({
        error:
          "Double confirmation required. Provide `confirm` with value `DELETE <workspace_id>` in request body.",
      });
    }

    // 1) Delete files and storage
    const files = await WorkspaceFilesRepository.listByWorkspace(id, 10000);
    for (const f of files || []) {
      try {
        if (f.file_url) await tebiStorageService.deleteFile(f.file_url);
      } catch (e) {
        // non-fatal
      }
      try {
        await WorkspaceFileViewsRepository.deleteByFileId(f.file_id);
      } catch (e) {}
      try {
        await WorkspaceFilesRepository.delete(f.file_id);
      } catch (e) {}
    }

    // 2) Delete recordings and rooms
    const rooms = await RoomsRepository.findMany({
      where: { workspace_id: id },
      page: 1,
      limit: 10000,
    });
    for (const r of rooms || []) {
      const recs = await RoomRecordingsRepository.findByRoomId(r.room_id, {
        page: 1,
        limit: 1000,
      });
      for (const rec of recs || []) {
        try {
          if (rec.file_url) await tebiStorageService.deleteFile(rec.file_url);
        } catch (e) {}
        try {
          await RoomRecordingsRepository.delete(rec.recording_id);
        } catch (e) {}
      }
      try {
        await RoomsRepository.delete(r.room_id);
      } catch (e) {}
    }

    // 3) Delete invitations, join requests, members, activity logs, stats
    try {
      await WorkspaceInvitationsRepository.deleteByWorkspaceId(id);
    } catch (e) {}
    try {
      await WorkspaceJoinRequestsRepository.deleteByWorkspaceId(id);
    } catch (e) {}
    try {
      await WorkspaceMembersRepository.deleteByWorkspaceId(id);
    } catch (e) {}
    try {
      await WorkspaceActivityLogRepository.deleteByWorkspaceId(id);
    } catch (e) {}
    try {
      await WorkspaceStatsRepository.deleteByWorkspaceId(id);
    } catch (e) {}

    // 4) Delete chat if present
    try {
      if (workspace.chat_id) await ChatsRepository.delete(workspace.chat_id);
    } catch (e) {}

    // 5) Finally delete workspace record
    await WorkspacesRepository.delete(id);

    return res.json({
      success: true,
      message: "Workspace permanently deleted",
    });
  } catch (error) {
    console.error("Error permanently deleting workspace:", error);
    return res
      .status(500)
      .json({ error: "Failed to permanently delete workspace" });
  }
};
