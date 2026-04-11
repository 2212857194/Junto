import { db } from "../../index.js";
import { mediaSessions } from "../schema/media_sessions.js";
import { rooms } from "../schema/rooms.js";
import { eq } from "drizzle-orm";

export class MediaSessionsRepository {
  async findById(sessionId) {
    return db
      .select()
      .from(mediaSessions)
      .where(eq(mediaSessions.session_id, sessionId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(mediaSessions).where(filter);
  }

  // Typed join to include room info when needed
  async findByRoomWithRoom(roomId) {
    if (!roomId) return [];
    return db
      .select()
      .from(mediaSessions)
      .leftJoin(rooms, eq(mediaSessions.room_id, rooms.room_id))
      .where(eq(mediaSessions.room_id, roomId));
  }

  async create(data) {
    return db.insert(mediaSessions).values(data).returning();
  }

  async update(sessionId, data) {
    return db
      .update(mediaSessions)
      .set(data)
      .where(eq(mediaSessions.session_id, sessionId))
      .returning();
  }

  async delete(sessionId) {
    return db
      .delete(mediaSessions)
      .where(eq(mediaSessions.session_id, sessionId))
      .returning();
  }

  async upsert(payload = {}) {
    const { user_id, session_id, room_id } = payload;
    if (!room_id) {
      throw new Error("room_id is required for upsert");
    }

    // Try to find by user_id and room_id
    let existing = null;
    if (user_id) {
      const res = await db
        .select()
        .from(mediaSessions)
        .where(eq(mediaSessions.user_id, user_id))
        .where(eq(mediaSessions.room_id, room_id))
        .limit(1);
      existing = res[0] || null;
    }

    // If not found and session_id provided, try session_id
    if (!existing && session_id) {
      const res = await db
        .select()
        .from(mediaSessions)
        .where(eq(mediaSessions.session_id, session_id))
        .limit(1);
      existing = res[0] || null;
    }

    const payloadWithTimestamps = {
      ...payload,
      // Drizzle expects Date objects for timestamp columns (PgTimestamp). Use Date instance.
      updated_at: new Date(),
    };

    if (existing && existing.session_id) {
      const res = await db
        .update(mediaSessions)
        .set({ ...existing, ...payloadWithTimestamps })
        .where(eq(mediaSessions.session_id, existing.session_id))
        .returning();
      return res[0] || null;
    }

    const res = await db
      .insert(mediaSessions)
      .values(payloadWithTimestamps)
      .returning();
    return res[0] || null;
  }
}

export default new MediaSessionsRepository();
