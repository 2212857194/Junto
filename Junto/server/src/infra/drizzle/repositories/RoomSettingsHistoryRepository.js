import { db } from "../index.js";
import { room_settings_history } from "../schema/room_settings_history.js";
import { eq } from "drizzle-orm";

const RoomSettingsHistoryRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(room_settings_history)
      .where(eq(room_settings_history.id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByRoomId(roomId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(room_settings_history)
      .where(eq(room_settings_history.room_id, roomId))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async add(entry) {
    const res = await db
      .insert(room_settings_history)
      .values(entry)
      .returning();
    return res[0] || null;
  },
};

export default RoomSettingsHistoryRepository;
