import { db } from "../index.js";
import { waiting_room } from "../schema/waiting_room.js";
import { eq, gt, or } from "drizzle-orm";

const WaitingRoomRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(waiting_room)
      .where(eq(waiting_room.id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByRoomAndUserOrSession(roomId, userIdOrSession) {
    // try user_id first
    const resUser = await db
      .select()
      .from(waiting_room)
      .where(eq(waiting_room.room_id, roomId))
      .where(eq(waiting_room.user_id, userIdOrSession))
      .where(eq(waiting_room.status, "waiting"))
      .limit(1);
    if (resUser && resUser[0]) return resUser[0];

    const resGuest = await db
      .select()
      .from(waiting_room)
      .where(eq(waiting_room.room_id, roomId))
      .where(eq(waiting_room.guest_session_id, userIdOrSession))
      .where(eq(waiting_room.status, "waiting"))
      .limit(1);
    return (resGuest && resGuest[0]) || null;
  },

  async create(data) {
    const res = await db.insert(waiting_room).values(data).returning();
    return res[0] || null;
  },

  async findPendingByRoom(roomId) {
    const res = await db
      .select()
      .from(waiting_room)
      .where(eq(waiting_room.room_id, roomId))
      .where(eq(waiting_room.status, "waiting"))
      .orderBy(waiting_room.position, "asc");
    return res;
  },

  async findLatestProcessedByRoomAndUserOrSession(roomId, userIdOrSession) {
    if (!userIdOrSession) return null;

    // First try matching by user_id
    const resUser = await db
      .select()
      .from(waiting_room)
      .where(eq(waiting_room.room_id, roomId))
      .where(eq(waiting_room.user_id, userIdOrSession))
      .where(
        or(
          eq(waiting_room.status, "approved"),
          eq(waiting_room.status, "rejected")
        )
      )
      .orderBy(waiting_room.processed_at, "desc")
      .limit(1);
    if (resUser && resUser[0]) return resUser[0];

    // Fallback: try matching by guest_session_id
    const resGuest = await db
      .select()
      .from(waiting_room)
      .where(eq(waiting_room.room_id, roomId))
      .where(eq(waiting_room.guest_session_id, userIdOrSession))
      .where(
        or(
          eq(waiting_room.status, "approved"),
          eq(waiting_room.status, "rejected")
        )
      )
      .orderBy(waiting_room.processed_at, "desc")
      .limit(1);

    return (resGuest && resGuest[0]) || null;
  },

  async updateById(id, data) {
    const res = await db
      .update(waiting_room)
      .set(data)
      .where(eq(waiting_room.id, id))
      .returning();
    return res[0] || null;
  },

  async deleteByRoomAndUser(roomId, userId) {
    const res = await db
      .delete(waiting_room)
      .where(eq(waiting_room.room_id, roomId))
      .where(eq(waiting_room.user_id, userId))
      .where(eq(waiting_room.status, "waiting"))
      .returning();
    return res;
  },

  async countPending(roomId) {
    const res = await db
      .select({ count: waiting_room.id })
      .from(waiting_room)
      .where(eq(waiting_room.room_id, roomId))
      .where(eq(waiting_room.status, "waiting"));
    return res?.length || 0;
  },

  async getMaxPosition(roomId) {
    const rows = await db
      .select()
      .from(waiting_room)
      .where(eq(waiting_room.room_id, roomId))
      .where(eq(waiting_room.status, "waiting"))
      .orderBy(waiting_room.position, "desc")
      .limit(1);
    return (rows[0] && rows[0].position) || 0;
  },

  async deleteOlderThan(cutoffIso) {
    const res = await db
      .delete(waiting_room)
      .where(gt(waiting_room.join_requested_at, cutoffIso));
    return res;
  },
};

export default WaitingRoomRepository;
