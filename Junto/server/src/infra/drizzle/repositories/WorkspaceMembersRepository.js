// infra/drizzle/repositories/WorkspaceMembersRepository.js
import { db } from "../index.js";
import { workspace_members } from "../schema/workspace_members.js";
import { eq, and, desc, count } from "drizzle-orm";

const WorkspaceMembersRepository = {
  async addMember(data) {
    // Prevent duplicate active membership rows. If an existing membership exists, reactivate/update it.
    const existing = await db
      .select()
      .from(workspace_members)
      .where(
        and(
          eq(workspace_members.workspace_id, data.workspace_id),
          eq(workspace_members.user_id, data.user_id),
        ),
      )
      .limit(1);

    if (existing && existing[0]) {
      const member = existing[0];
      // If already active, return it
      if (member.status === "active") return member;

      // Otherwise reactivate and update fields
      const updated = await db
        .update(workspace_members)
        .set({
          status: "active",
          role: data.role || member.role,
          invited_by: data.invited_by || member.invited_by,
          joined_at: data.joined_at || new Date(),
          updated_at: new Date(),
        })
        .where(
          and(
            eq(workspace_members.workspace_id, data.workspace_id),
            eq(workspace_members.user_id, data.user_id),
          ),
        )
        .returning();
      return updated && updated[0];
    }

    const res = await db.insert(workspace_members).values(data).returning();
    return res && res[0];
  },

  async findActiveMember(workspaceId, userId) {
    const res = await db
      .select()
      .from(workspace_members)
      .where(
        and(
          eq(workspace_members.workspace_id, workspaceId),
          eq(workspace_members.user_id, userId),
          eq(workspace_members.status, "active"),
        ),
      )
      .limit(1);
    return res && res[0];
  },

  async countActiveMembers(workspaceId) {
    const result = await db
      .select({ count: count() })
      .from(workspace_members)
      .where(
        and(
          eq(workspace_members.workspace_id, workspaceId),
          eq(workspace_members.status, "active"),
        ),
      );
    return result[0]?.count || 0;
  },

  async updateRole(workspaceId, userId, role) {
    const res = await db
      .update(workspace_members)
      .set({ role })
      .where(
        and(
          eq(workspace_members.workspace_id, workspaceId),
          eq(workspace_members.user_id, userId),
        ),
      )
      .returning();
    return res && res[0];
  },

  async updateLastActive(workspaceId, userId, last_active_at) {
    const res = await db
      .update(workspace_members)
      .set({ last_active_at })
      .where(
        and(
          eq(workspace_members.workspace_id, workspaceId),
          eq(workspace_members.user_id, userId),
        ),
      )
      .returning();
    return res && res[0];
  },

  async removeMember(workspaceId, userId) {
    const res = await db
      .update(workspace_members)
      .set({ status: "inactive", left_at: new Date() })
      .where(
        and(
          eq(workspace_members.workspace_id, workspaceId),
          eq(workspace_members.user_id, userId),
        ),
      )
      .returning();
    return res && res[0];
  },

  async findByUserId(userId) {
    const res = await db
      .select()
      .from(workspace_members)
      .where(
        and(
          eq(workspace_members.user_id, userId),
          eq(workspace_members.status, "active"),
        ),
      );
    return res;
  },

  // Generic finder to support callers that pass simple where filters
  async findMany({ where = {}, page = 1, limit = 1000, orderBy } = {}) {
    const offset = (page - 1) * limit;
    let q = db.select().from(workspace_members);

    if (where) {
      if (where.workspace_id)
        q = q.where(eq(workspace_members.workspace_id, where.workspace_id));
      if (where.user_id)
        q = q.where(eq(workspace_members.user_id, where.user_id));
      if (where.status) q = q.where(eq(workspace_members.status, where.status));
      if (where.left_at === null)
        q = q.where(eq(workspace_members.left_at, null));
    }

    if (orderBy) q = q.orderBy(orderBy);

    const res = await q.limit(limit).offset(offset);
    return res;
  },

  async findByWorkspaceId(workspaceId) {
    const res = await db
      .select()
      .from(workspace_members)
      .where(
        and(
          eq(workspace_members.workspace_id, workspaceId),
          eq(workspace_members.status, "active"),
        ),
      )
      .orderBy(workspace_members.joined_at);
    return res;
  },

  async findByWorkspaceAndRole(workspaceId, role) {
    const res = await db
      .select()
      .from(workspace_members)
      .where(
        and(
          eq(workspace_members.workspace_id, workspaceId),
          eq(workspace_members.role, role),
          eq(workspace_members.status, "active"),
        ),
      );
    return res;
  },

  async updatePermissions(workspaceId, userId, permissions) {
    const res = await db
      .update(workspace_members)
      .set({ permissions })
      .where(
        and(
          eq(workspace_members.workspace_id, workspaceId),
          eq(workspace_members.user_id, userId),
        ),
      )
      .returning();
    return res && res[0];
  },

  async deleteByWorkspaceId(workspaceId) {
    if (!workspaceId) return;
    await db
      .delete(workspace_members)
      .where(eq(workspace_members.workspace_id, workspaceId));
  },
};

export default WorkspaceMembersRepository;
