import { db } from "../index.js";
import { calendar_sync_log } from "../schema/calendar_sync_log.js";
import { eq } from "drizzle-orm";

class CalendarSyncLogRepository {
  async findById(logId) {
    const res = await db
      .select()
      .from(calendar_sync_log)
      .where(eq(calendar_sync_log.log_id, logId))
      .limit(1);
    return res[0] || null;
  }

  async findMany(filter = {}) {
    const q = db.select().from(calendar_sync_log);
    if (
      !filter ||
      (Object.keys(filter).length === 0 && filter.constructor === Object)
    ) {
      return q;
    }
    let query = q;
    for (const [k, v] of Object.entries(filter)) {
      if (v === undefined) continue;
      if (Object.prototype.hasOwnProperty.call(calendar_sync_log, k)) {
        query = query.where(eq(calendar_sync_log[k], v));
      }
    }
    return query;
  }

  async create(data) {
    const res = await db.insert(calendar_sync_log).values(data).returning();
    return res[0] || null;
  }

  async update(logId, data) {
    const res = await db
      .update(calendar_sync_log)
      .set(data)
      .where(eq(calendar_sync_log.log_id, logId))
      .returning();
    return res[0] || null;
  }

  async delete(logId) {
    const res = await db
      .delete(calendar_sync_log)
      .where(eq(calendar_sync_log.log_id, logId))
      .returning();
    return res[0] || null;
  }
}

export default new CalendarSyncLogRepository();
