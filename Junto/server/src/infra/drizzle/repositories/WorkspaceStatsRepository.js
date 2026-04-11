import { db } from "../index.js";
import { workspace_stats } from "../schema/workspace_stats.js";

const WorkspaceStatsRepository = {
  async create(data) {
    const res = await db.insert(workspace_stats).values(data).returning();
    return res && res[0];
  },

  async findByWorkspaceId(workspaceId) {
    const res = await db
      .select()
      .from(workspace_stats)
      .where(workspace_stats.workspace_id.eq(workspaceId))
      .orderBy(workspace_stats.period_start.desc())
      .limit(10);
    return res;
  },

  async findLatestByWorkspaceId(workspaceId) {
    const res = await db
      .select()
      .from(workspace_stats)
      .where(workspace_stats.workspace_id.eq(workspaceId))
      .orderBy(workspace_stats.period_start.desc())
      .limit(1);
    return res && res[0];
  },

  async deleteByWorkspaceId(workspaceId) {
    if (!workspaceId) return;
    await db
      .delete(workspace_stats)
      .where(eq(workspace_stats.workspace_id, workspaceId));
  },
};

export default WorkspaceStatsRepository;
