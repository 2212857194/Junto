import { db } from "../index.js";
import { workspace_join_requests } from "../schema/workspace_join_requests.js";
import { eq, and } from "drizzle-orm";

const WorkspaceJoinRequestsRepository = {
  async create(data) {
    const res = await db
      .insert(workspace_join_requests)
      .values(data)
      .returning();
    return res && res[0];
  },

  async findPendingByWorkspaceAndUser(workspaceId, userId) {
    const res = await db
      .select()
      .from(workspace_join_requests)
      .where(
        and(
          eq(workspace_join_requests.workspace_id, workspaceId),
          eq(workspace_join_requests.user_id, userId),
          eq(workspace_join_requests.status, "pending"),
        ),
      )
      .limit(1);
    return res && res[0];
  },

  async findByWorkspaceId(workspaceId) {
    const res = await db
      .select()
      .from(workspace_join_requests)
      .where(eq(workspace_join_requests.workspace_id, workspaceId));
    return res;
  },

  async updateStatus(requestId, status, processedBy = null) {
    const res = await db
      .update(workspace_join_requests)
      .set({
        status,
        processed_at: new Date(),
        processed_by: processedBy,
      })
      .where(eq(workspace_join_requests.request_id, requestId))
      .returning();
    return res && res[0];
  },

  async deleteByWorkspaceId(workspaceId) {
    if (!workspaceId) return;
    await db
      .delete(workspace_join_requests)
      .where(eq(workspace_join_requests.workspace_id, workspaceId));
  },
};

export default WorkspaceJoinRequestsRepository;
