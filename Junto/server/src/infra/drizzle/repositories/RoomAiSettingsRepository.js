import { db } from "../index.js";
import { room_ai_settings } from "../schema/room_ai_settings.js";
import { eq } from "drizzle-orm";

const RoomAiSettingsRepository = {
  async upsertByRoom(roomId, settings) {
    const existing = await db
      .select()
      .from(room_ai_settings)
      .where(eq(room_ai_settings.room_id, roomId))
      .limit(1);

    if (existing && existing.length) {
      const res = await db
        .update(room_ai_settings)
        .set({ ...settings, updated_at: new Date() })
        .where(eq(room_ai_settings.room_id, roomId))
        .returning();
      return res[0] || null;
    }

    const res = await db
      .insert(room_ai_settings)
      .values({ ...settings, room_id: roomId })
      .returning();

    return res[0] || null;
  },

  async findByRoom(roomId) {
    const res = await db
      .select()
      .from(room_ai_settings)
      .where(eq(room_ai_settings.room_id, roomId))
      .limit(1);
    return res[0] || null;
  },
};

export default RoomAiSettingsRepository;
