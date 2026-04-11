import { db } from "../../index.js";
import { roomAccessLogs } from "../schema/room_access_logs.js";

export class RoomAccessLogsRepository {
  async findById(logId) {
    return db
      .select()
      .from(roomAccessLogs)
      .where(eq(roomAccessLogs.log_id, logId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(roomAccessLogs).where(filter);
  }

  async create(data) {
    return db.insert(roomAccessLogs).values(data).returning();
  }

  async update(logId, data) {
    return db
      .update(roomAccessLogs)
      .set(data)
      .where(eq(roomAccessLogs.log_id, logId))
      .returning();
  }

  async delete(logId) {
    return db
      .delete(roomAccessLogs)
      .where(eq(roomAccessLogs.log_id, logId))
      .returning();
  }
}
