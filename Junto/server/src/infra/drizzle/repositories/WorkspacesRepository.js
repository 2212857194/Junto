import { db } from "../index.js";
import { workspaces } from "../schema/workspaces.js";
import { workspace_members } from "../schema/workspace_members.js";
import { eq, and, desc } from "drizzle-orm";

const WorkspacesRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.workspace_id, id))
      .limit(1);
    return res && res[0];
  },

  async create(data) {
    const res = await db.insert(workspaces).values(data).returning();
    return res && res[0];
  },

  async update(id, data) {
    const res = await db
      .update(workspaces)
      .set(data)
      .where(eq(workspaces.workspace_id, id))
      .returning();
    return res && res[0];
  },

  async findByCreator(userId, isArchived = false) {
    const res = await db
      .select()
      .from(workspaces)
      .where(
        and(
          eq(workspaces.created_by, userId),
          eq(workspaces.is_archived, isArchived),
        ),
      );
    return res;
  },

  async findByAccessCode(accessCode) {
    const res = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.access_code, accessCode))
      .limit(1);
    return res && res[0];
  },

  async findByChatId(chatId) {
    const res = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.chat_id, chatId))
      .limit(1);
    return res && res[0];
  },

  async listActiveWorkspaces(limit = 50) {
    const res = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.is_active, true))
      .orderBy(desc(workspaces.created_at))
      .limit(limit);
    return res;
  },

  async findMostUsedByUserId(userId, limit = 5) {
    // Join workspace_members and workspaces, sort by access_count and last_accessed_at
    const res = await db
      .select({
        workspace_id: workspaces.workspace_id,
        name: workspaces.name,
        icon: workspaces.image_url,
        usage_count: workspace_members.access_count,
        last_accessed_at: workspace_members.last_accessed_at,
      })
      .from(workspaces)
      .innerJoin(
        workspace_members,
        eq(workspaces.workspace_id, workspace_members.workspace_id),
      )
      .where(
        and(
          eq(workspace_members.user_id, userId),
          eq(workspace_members.status, "active"),
        ),
      )
      .orderBy(
        desc(workspace_members.access_count),
        desc(workspace_members.last_accessed_at),
      )
      .limit(limit);

    return res || [];
  },

  async softDelete(id) {
    const res = await db
      .update(workspaces)
      .set({
        is_active: false,
        is_archived: true,
        updated_at: new Date(),
      })
      .where(eq(workspaces.workspace_id, id))
      .returning();
    return res && res[0];
  },

  async delete(id) {
    const res = await db
      .delete(workspaces)
      .where(eq(workspaces.workspace_id, id))
      .returning();
    return res && res[0];
  },
};

export default WorkspacesRepository;
