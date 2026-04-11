import { db } from "../index.js";
import { workspace_permissions } from "../schema/workspace_permissions.js";

const WorkspacePermissionsRepository = {
  async findPermission(workspaceId, role, permission_key) {
    const res = await db
      .select()
      .from(workspace_permissions)
      .where(workspace_permissions.workspace_id.eq(workspaceId))
      .where(workspace_permissions.role.eq(role))
      .where(workspace_permissions.permission_key.eq(permission_key))
      .limit(1);
    return res && res[0];
  },
};

export default WorkspacePermissionsRepository;
