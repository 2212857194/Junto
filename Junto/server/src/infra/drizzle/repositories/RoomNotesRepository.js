import { db } from "../index.js";
import { room_notes } from "../schema/room_notes.js";
import { eq } from "drizzle-orm";

const RoomNotesRepository = {
  async create(data) {
    const res = await db.insert(room_notes).values(data).returning();
    return res[0] || null;
  },

  async listByRoom(roomId, { limit = 50, page = 1, direction = "desc" } = {}) {
    const offset = (page - 1) * limit;

    const res = await db
      .select()
      .from(room_notes)
      .where(eq(room_notes.room_id, roomId))
      .orderBy(room_notes.created_at, direction === "asc" ? "asc" : "desc")
      .limit(limit)
      .offset(offset);

    return res;
  },
};

export default RoomNotesRepository;
