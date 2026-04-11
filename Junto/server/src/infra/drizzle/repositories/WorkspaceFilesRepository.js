import { db } from "../index.js";
import { workspace_files } from "../schema/workspace_files.js";
import { eq, desc } from "drizzle-orm";

const WorkspaceFilesRepository = {
  async listByWorkspace(workspaceId, limit = 1000) {
    const res = await db
      .select()
      .from(workspace_files)
      .where(eq(workspace_files.workspace_id, workspaceId))
      .orderBy(desc(workspace_files.created_at))
      .limit(limit);
    return res;
  },

  // Generic paginated listing with optional workspace filter
  async findMany({ workspace_id = null, page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    let q = db.select().from(workspace_files);
    if (workspace_id)
      q = q.where(eq(workspace_files.workspace_id, workspace_id));
    const res = await q
      .orderBy(desc(workspace_files.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async countWhere({ workspace_id = null } = {}) {
    const { count } = await import("drizzle-orm");
    let q = db.select({ count: count() }).from(workspace_files);
    if (workspace_id)
      q = q.where(eq(workspace_files.workspace_id, workspace_id));
    const res = await q;
    return Number(res[0]?.count || 0);
  },

  async findById(fileId) {
    const res = await db
      .select()
      .from(workspace_files)
      .where(eq(workspace_files.file_id, fileId))
      .limit(1);
    return (res && res[0]) || null;
  },

  async create(data) {
    const res = await db.insert(workspace_files).values(data).returning();
    return res && res[0];
  },

  async update(fileId, data) {
    const res = await db
      .update(workspace_files)
      .set(data)
      .where(eq(workspace_files.file_id, fileId))
      .returning();
    return res && res[0];
  },

  async delete(fileId) {
    const res = await db
      .delete(workspace_files)
      .where(eq(workspace_files.file_id, fileId))
      .returning();
    return res && res[0];
  },

  async deleteByWorkspaceId(workspaceId) {
    if (!workspaceId) return;
    const res = await db
      .delete(workspace_files)
      .where(eq(workspace_files.workspace_id, workspaceId))
      .returning();
    return res || [];
  },
};

export default WorkspaceFilesRepository;
