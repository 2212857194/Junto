import {
  WorkspaceMembersRepository,
  WorkspaceActivityLogRepository,
} from "../../infra/drizzle/repositories/index.js";

export const addMember = async (workspaceId, userId, role, invitedBy) => {
  const member = await WorkspaceMembersRepository.addMember({
    workspace_id: workspaceId,
    user_id: userId,
    role,
    invited_by: invitedBy,
  });

  // تسجيل النشاط
  await WorkspaceActivityLogRepository.insert({
    workspace_id: workspaceId,
    user_id: invitedBy,
    activity_type: "member_added",
    activity_description: `Added user as ${role}`,
    entity_type: "workspace_members",
    entity_id: member.member_id,
  });

  return member;
};

export const removeMember = async (workspaceId, userId, removedBy) => {
  await WorkspaceMembersRepository.removeMember(workspaceId, userId);

  await WorkspaceActivityLogRepository.insert({
    workspace_id: workspaceId,
    user_id: removedBy,
    activity_type: "member_removed",
    activity_description: `Removed member`,
    entity_type: "workspace_members",
    entity_id: userId,
  });
};

export const updateMemberRole = async (
  workspaceId,
  userId,
  newRole,
  updatedBy
) => {
  await WorkspaceMembersRepository.updateRole(workspaceId, userId, newRole);

  await WorkspaceActivityLogRepository.insert({
    workspace_id: workspaceId,
    user_id: updatedBy,
    activity_type: "member_role_updated",
    activity_description: `Updated role to ${newRole}`,
    entity_type: "workspace_members",
    entity_id: userId,
  });
};

export const checkMemberPermissions = async (
  workspaceId,
  userId,
  requiredRole
) => {
  try {
    const member = await WorkspaceMembersRepository.findActiveMember(
      workspaceId,
      userId
    );

    if (!member) {
      return false;
    }

    // تحديد التسلسل الهرمي للصلاحيات
    const roleHierarchy = {
      guest: 0,
      member: 1,
      moderator: 2,
      admin: 3,
      owner: 4,
    };

    const userRoleLevel = roleHierarchy[member.role] || 0;
    const requiredRoleLevel = roleHierarchy[requiredRole] || 0;

    return userRoleLevel >= requiredRoleLevel;
  } catch (error) {
    console.error("Error checking member permissions:", error);
    return false;
  }
};
