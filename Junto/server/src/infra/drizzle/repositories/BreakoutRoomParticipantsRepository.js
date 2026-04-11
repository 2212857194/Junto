import { db } from "../index.js";
import { breakout_room_participants } from "../schema/breakout_room_participants.js";
import { eq, and, desc, inArray, isNull } from "drizzle-orm";

const BreakoutRoomParticipantsRepository = {
  async create(data) {
    const res = await db
      .insert(breakout_room_participants)
      .values(data)
      .returning();
    return res[0] || null;
  },

  async findById(id) {
    const res = await db
      .select()
      .from(breakout_room_participants)
      .where(eq(breakout_room_participants.id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByBreakoutRoom(breakoutRoomId, { activeOnly = true } = {}) {
    let query = db
      .select()
      .from(breakout_room_participants)
      .where(eq(breakout_room_participants.breakout_room_id, breakoutRoomId));

    if (activeOnly) {
      query = query.where(isNull(breakout_room_participants.left_at));
    }

    const res = await query.orderBy(breakout_room_participants.joined_at);
    return res;
  },

  async findByUser(userId, { activeOnly = true } = {}) {
    let query = db
      .select()
      .from(breakout_room_participants)
      .where(eq(breakout_room_participants.user_id, userId));

    if (activeOnly) {
      query = query.where(isNull(breakout_room_participants.left_at));
    }

    const res = await query.orderBy(desc(breakout_room_participants.joined_at));
    return res;
  },

  async updateLeaveTime(id, leftAt = new Date()) {
    const res = await db
      .update(breakout_room_participants)
      .set({ left_at: leftAt })
      .where(eq(breakout_room_participants.id, id))
      .returning();
    return res[0] || null;
  },

  async moveParticipant(userId, fromBreakoutRoomId, toBreakoutRoomId) {
    // Mark as left in old room
    await db
      .update(breakout_room_participants)
      .set({ left_at: new Date() })
      .where(
        and(
          eq(breakout_room_participants.user_id, userId),
          eq(breakout_room_participants.breakout_room_id, fromBreakoutRoomId),
          isNull(breakout_room_participants.left_at)
        )
      );

    // Create new entry in new room
    const res = await db
      .insert(breakout_room_participants)
      .values({
        breakout_room_id: toBreakoutRoomId,
        user_id: userId,
        joined_at: new Date(),
      })
      .returning();

    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(breakout_room_participants)
      .where(eq(breakout_room_participants.id, id))
      .returning();
    return res[0] || null;
  },

  async getActiveParticipantsCount(breakoutRoomId) {
    const res = await db
      .select({ count: count() })
      .from(breakout_room_participants)
      .where(
        and(
          eq(breakout_room_participants.breakout_room_id, breakoutRoomId),
          isNull(breakout_room_participants.left_at)
        )
      );
    return res[0]?.count || 0;
  },
};

export default BreakoutRoomParticipantsRepository;
