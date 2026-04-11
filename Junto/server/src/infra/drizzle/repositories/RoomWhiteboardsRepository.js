import { db } from "../../index.js";
import { room_whiteboards } from "../schema/room_whiteboards.js";
import { eq, desc } from "drizzle-orm";

export class RoomWhiteboardsRepository {
  async findById(whiteboardId) {
    const res = await db
      .select()
      .from(room_whiteboards)
      .where(eq(room_whiteboards.whiteboard_id, whiteboardId))
      .limit(1);
    return res[0] || null;
  }

  async findMany(filter = {}) {
    let q = db.select().from(room_whiteboards);
    if (filter && Object.keys(filter).length) {
      for (const [k, v] of Object.entries(filter)) {
        q = q.where(eq(room_whiteboards[k], v));
      }
    }
    const res = await q;
    return res || [];
  }

  async findRecentForRoom(roomId, limit = 10) {
    const res = await db
      .select()
      .from(room_whiteboards)
      .where(eq(room_whiteboards.room_id, roomId))
      .orderBy(desc(room_whiteboards.created_at))
      .limit(limit);
    return res || [];
  }

  async create(data) {
    const res = await db.insert(room_whiteboards).values(data).returning();
    return res[0] || null;
  }

  async update(whiteboardId, data) {
    const res = await db
      .update(room_whiteboards)
      .set(data)
      .where(eq(room_whiteboards.whiteboard_id, whiteboardId))
      .returning();
    return res[0] || null;
  }

  async delete(whiteboardId) {
    const res = await db
      .delete(room_whiteboards)
      .where(eq(room_whiteboards.whiteboard_id, whiteboardId))
      .returning();
    return res[0] || null;
  }
}
