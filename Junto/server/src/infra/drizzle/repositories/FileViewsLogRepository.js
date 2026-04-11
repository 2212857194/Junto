import { db } from "../../index.js";
import { file_views_log } from "../schema/file_views_log.js";

export class FileViewsLogRepository {
  async findById(logId) {
    return db
      .select()
      .from(file_views_log)
      .where(eq(file_views_log.log_id, logId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(file_views_log).where(filter);
  }

  async create(data) {
    return db.insert(file_views_log).values(data).returning();
  }

  async update(logId, data) {
    return db
      .update(file_views_log)
      .set(data)
      .where(eq(file_views_log.log_id, logId))
      .returning();
  }

  async delete(logId) {
    return db
      .delete(file_views_log)
      .where(eq(file_views_log.log_id, logId))
      .returning();
  }
}
