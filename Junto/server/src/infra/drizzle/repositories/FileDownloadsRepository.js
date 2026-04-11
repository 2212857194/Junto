import { db } from "../../index.js";
import { file_downloads } from "../schema/file_downloads.js";
import { eq } from "drizzle-orm";

const FileDownloadsRepository = {
  async create(data) {
    // Support legacy field names (document_id, downloaded_by, download_time)
    const payload = {
      file_id: data.file_id ?? data.document_id,
      user_id: data.user_id ?? data.downloaded_by,
      downloaded_at:
        data.downloaded_at ?? data.download_time ?? new Date().toISOString(),
      download_count: data.download_count ?? 1,
    };

    const res = await db.insert(file_downloads).values(payload).returning();
    return res[0] || null;
  },

  async findById(id) {
    const res = await db
      .select()
      .from(file_downloads)
      .where(eq(file_downloads.download_id, id))
      .limit(1);
    return res[0] || null;
  },

  async findMany(filter = {}) {
    return db.select().from(file_downloads).where(filter);
  },

  async update(id, data) {
    const res = await db
      .update(file_downloads)
      .set(data)
      .where(eq(file_downloads.download_id, id))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(file_downloads)
      .where(eq(file_downloads.download_id, id))
      .returning();
    return res[0] || null;
  },
};

export default FileDownloadsRepository;
