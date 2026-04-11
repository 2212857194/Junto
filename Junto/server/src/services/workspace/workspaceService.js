import bcrypt from "bcryptjs";
import {
  ChatsRepository,
  WorkspacesRepository,
  WorkspaceMembersRepository,
  RoomsRepository,
  WorkspaceFilesRepository,
  WorkspaceActivityLogRepository,
} from "../../infra/drizzle/repositories/index.js";

export const validateWorkspaceCreation = (data) => {
  const errors = [];

  if (!data.name || data.name.trim().length < 3) {
    errors.push("Name must be at least 3 characters long");
  }

  if (data.privacy_setting === "password_protected" && !data.password) {
    errors.push("Password is required for password protected workspaces");
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

// إضافة إلى workspaceService.js
export const createWorkspaceRecord = async (workspaceData) => {
  const { password, ...rest } = workspaceData;

  let password_hash = null;
  if (password) {
    password_hash = await bcrypt.hash(password, 12);
  }

  const access_code = Math.random().toString(36).substring(2, 8).toUpperCase();

  // create chat first
  const chat = await ChatsRepository.create({
    chat_type: "workspace",
    name: `Workspace Chat - ${workspaceData.name}`,
    created_by: workspaceData.created_by,
  });

  if (!chat) throw new Error("Failed to create chat");

  // create workspace linked to chat
  try {
    const workspace = await WorkspacesRepository.create({
      ...rest,
      password_hash,
      access_code,
      chat_id: chat.chat_id,
    });

    // Ensure the creator is recorded as an active workspace member
    try {
      if (workspace && workspace.workspace_id && workspace.created_by) {
        await WorkspaceMembersRepository.addMember({
          workspace_id: workspace.workspace_id,
          user_id: workspace.created_by,
          role: "owner",
          status: "active",
          joined_at: new Date(),
          created_at: new Date(),
        });

        // update total_members counter
        try {
          await WorkspacesRepository.update(workspace.workspace_id, {
            total_members: 1,
            updated_at: new Date(),
          });
        } catch (e) {
          // non-fatal: member inserted but failed to update counter
        }
      }
    } catch (e) {
      // If adding the creator as a member fails, rollback created workspace and chat
      try {
        await WorkspacesRepository.softDelete(workspace.workspace_id);
      } catch (_) {}
      try {
        await ChatsRepository.delete(chat.chat_id);
      } catch (_) {}
      throw e;
    }

    return workspace;
  } catch (e) {
    // rollback chat
    try {
      await ChatsRepository.delete(chat.chat_id);
    } catch (_) {}
    throw e;
  }
};

export const checkWorkspaceAccess = async (workspaceId, userId) => {
  const member = await WorkspaceMembersRepository.findActiveMember(
    workspaceId,
    userId
  );
  if (member) return true;

  // Fallback: if the user is the workspace creator, consider them as having access
  try {
    const workspace = await WorkspacesRepository.findById(workspaceId);
    if (workspace && workspace.created_by === userId) return true;
  } catch (e) {
    // ignore and return false below
  }

  return false;
};

export const checkWorkspaceOwnership = async (workspaceId, userId) => {
  const workspace = await WorkspacesRepository.findById(workspaceId);
  if (!workspace) return false;
  return workspace.created_by === userId;
};

export const updateWorkspaceCounters = async (workspaceId) => {
  // Fetch active members for the workspace
  const members = await WorkspaceMembersRepository.findByWorkspaceId(
    workspaceId
  );

  const meetings = await RoomsRepository.findMany({
    where: { workspace_id: workspaceId },
    limit: 10000,
  });

  const total_meetings = (meetings || []).length;
  const upcoming_meetings_count = (meetings || []).filter(
    (meeting) =>
      meeting.is_scheduled && meeting.scheduled_start_time > new Date()
  ).length;
  const past_meetings_count = (meetings || []).filter(
    (meeting) => meeting.is_scheduled && meeting.scheduled_end_time < new Date()
  ).length;

  await WorkspacesRepository.update(workspaceId, {
    total_members: Array.isArray(members) ? members.length : members,
    total_meetings,
    upcoming_meetings_count,
    past_meetings_count,
    updated_at: new Date(),
  });
};

export const calculateWorkspaceStats = async (workspaceId) => {
  // Fetch active members for the workspace
  const members = await WorkspaceMembersRepository.findByWorkspaceId(
    workspaceId
  );

  const meetings = await RoomsRepository.findMany({
    where: { workspace_id: workspaceId },
    limit: 10000,
  });

  const files = await WorkspaceFilesRepository.listByWorkspace(workspaceId);

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const activities = await WorkspaceActivityLogRepository.findByWorkspaceSince(
    workspaceId,
    thirtyDaysAgo
  );

  return {
    total_members: (members || []).length || 0,
    total_meetings: (meetings || []).length || 0,
    total_files: (files || []).length || 0,
    recent_activities: (activities || []).length || 0,
    active_members:
      (members || []).filter(
        (m) =>
          new Date(m.last_activity_at) >
          new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      ).length || 0,
  };
};

export const getWorkspaceMeetings = async (
  workspaceId,
  { page = 1, limit = 1000 } = {}
) => {
  // Use RoomsRepository to fetch meetings for a workspace
  if (!workspaceId) return [];
  const meetings = await RoomsRepository.findByWorkspace(workspaceId, {
    page,
    limit,
  });
  return meetings || [];
};
