import { db } from "../index.js";
import { breakout_rooms } from "../schema/breakout_rooms.js";
import { eq, and, desc, isNull } from "drizzle-orm";

const BreakoutRoomsRepository = {
  async create(data) {
    const res = await db.insert(breakout_rooms).values(data).returning();
    return res[0] || null;
  },

  async findById(breakoutRoomId) {
    const res = await db
      .select()
      .from(breakout_rooms)
      .where(eq(breakout_rooms.breakout_room_id, breakoutRoomId))
      .limit(1);
    return res[0] || null;
  },

  async findByParentRoom(parentRoomId, { activeOnly = false } = {}) {
    let query = db
      .select()
      .from(breakout_rooms)
      .where(eq(breakout_rooms.parent_room_id, parentRoomId));

    if (activeOnly) {
      query = query.where(eq(breakout_rooms.is_active, true));
    }

    const res = await query.orderBy(breakout_rooms.room_number);
    return res;
  },

  async update(breakoutRoomId, data) {
    const res = await db
      .update(breakout_rooms)
      .set(data)
      .where(eq(breakout_rooms.breakout_room_id, breakoutRoomId))
      .returning();
    return res[0] || null;
  },

  async deactivate(breakoutRoomId) {
    const res = await db
      .update(breakout_rooms)
      .set({
        is_active: false,
        ended_at: new Date(),
      })
      .where(eq(breakout_rooms.breakout_room_id, breakoutRoomId))
      .returning();
    return res[0] || null;
  },

  async delete(breakoutRoomId) {
    const res = await db
      .delete(breakout_rooms)
      .where(eq(breakout_rooms.breakout_room_id, breakoutRoomId))
      .returning();
    return res[0] || null;
  },

  async getActiveBreakoutRooms(parentRoomId) {
    const res = await db
      .select()
      .from(breakout_rooms)
      .where(
        and(
          eq(breakout_rooms.parent_room_id, parentRoomId),
          eq(breakout_rooms.is_active, true)
        )
      )
      .orderBy(breakout_rooms.room_number);
    return res;
  },

  async countByParentRoom(parentRoomId) {
    const res = await db
      .select({ count: count() })
      .from(breakout_rooms)
      .where(eq(breakout_rooms.parent_room_id, parentRoomId));
    return res[0]?.count || 0;
  },
};

export default BreakoutRoomsRepository;
