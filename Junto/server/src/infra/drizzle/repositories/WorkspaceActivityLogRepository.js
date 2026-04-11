import { db } from "../index.js";
import { workspace_activity_log } from "../schema/workspace_activity_log.js";
import { eq, gte, desc } from "drizzle-orm";

const WorkspaceActivityLogRepository = {
  async insert(activity) {
    const res = await db
      .insert(workspace_activity_log)
      .values(activity)
      .returning();
    return res && res[0];
  },

  async findByWorkspaceSince(workspaceId, since) {
    const res = await db
      .select()
      .from(workspace_activity_log)
      .where(eq(workspace_activity_log.workspace_id, workspaceId))
      .where(gte(workspace_activity_log.created_at, since));
    return res;
  },

  async findByWorkspaceId(workspaceId, limit = 50) {
    const res = await db
      .select()
      .from(workspace_activity_log)
      .where(eq(workspace_activity_log.workspace_id, workspaceId))
      .orderBy(desc(workspace_activity_log.created_at))
      .limit(limit);
    return res;
  },

  async deleteByWorkspaceId(workspaceId) {
    if (!workspaceId) return;
    await db
      .delete(workspace_activity_log)
      .where(eq(workspace_activity_log.workspace_id, workspaceId));
  },
};

export default WorkspaceActivityLogRepository;
