import { db } from "../index.js";
import { workspace_file_views } from "../schema/workspace_file_views.js";
import { eq, inArray } from "drizzle-orm";

const WorkspaceFileViewsRepository = {
  async findByFileIds(fileIds) {
    if (!fileIds || fileIds.length === 0) return [];
    const res = await db
      .select()
      .from(workspace_file_views)
      .where(inArray(workspace_file_views.file_id, fileIds));
    return res;
  },

  async deleteByFileId(fileId) {
    if (!fileId) return;
    await db
      .delete(workspace_file_views)
      .where(eq(workspace_file_views.file_id, fileId));
  },

  async recordView({ file_id, user_id }) {
    const now = new Date();
    // simple insert; callers may decide to dedupe
    const res = await db
      .insert(workspace_file_views)
      .values({
        file_id,
        user_id,
        viewed_at: now,
        view_count: 1,
      })
      .returning();
    return res && res[0];
  },
};

export default WorkspaceFileViewsRepository;
