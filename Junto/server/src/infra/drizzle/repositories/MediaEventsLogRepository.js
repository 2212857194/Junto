import { db } from "../../index.js";
import { media_events_log as mediaEventsLog } from "../schema/media_events_log.js";
import { eq } from "drizzle-orm";

export class MediaEventsLogRepository {
  async findById(eventId) {
    return db
      .select()
      .from(mediaEventsLog)
      .where(eq(mediaEventsLog.event_id, eventId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(mediaEventsLog).where(filter);
  }

  async create(data) {
    return db.insert(mediaEventsLog).values(data).returning();
  }

  async update(eventId, data) {
    return db
      .update(mediaEventsLog)
      .set(data)
      .where(eq(mediaEventsLog.event_id, eventId))
      .returning();
  }

  async delete(eventId) {
    return db
      .delete(mediaEventsLog)
      .where(eq(mediaEventsLog.event_id, eventId))
      .returning();
  }

  // Backward-compatible alias used by services that expect an `insert` method
  async insert(data) {
    return this.create(data);
  }
}

// Export a singleton instance as the default export to match existing import patterns
export default new MediaEventsLogRepository();
