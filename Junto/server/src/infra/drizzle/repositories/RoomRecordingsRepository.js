import { db } from "../index.js";
import { room_recordings } from "../schema/room_recordings.js";
import { eq } from "drizzle-orm";

const RoomRecordingsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(room_recordings)
      .where(eq(room_recordings.recording_id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByRoomId(roomId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(room_recordings)
      .where(eq(room_recordings.room_id, roomId))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async create(data) {
    const res = await db.insert(room_recordings).values(data).returning();
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(room_recordings)
      .set(data)
      .where(eq(room_recordings.recording_id, id))
      .returning();
    return res[0] || null;
  },

  async updateByRoomAndStatus(roomId, statusFilter, data) {
    const res = await db
      .update(room_recordings)
      .set(data)
      .where(eq(room_recordings.room_id, roomId))
      .where(eq(room_recordings.status, statusFilter))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(room_recordings)
      .where(eq(room_recordings.recording_id, id))
      .returning();
    return res[0] || null;
  },
};

export default RoomRecordingsRepository;
