import { db } from "../index.js";
import { user_ai_preferences } from "../schema/user_ai_preferences.js";
import { eq } from "drizzle-orm";

const UserAiPreferencesRepository = {
  async upsertByUserAndRoom(userId, roomId, data) {
    const existing = await db
      .select()
      .from(user_ai_preferences)
      .where(eq(user_ai_preferences.user_id, userId))
      .where(eq(user_ai_preferences.room_id, roomId))
      .limit(1);
    if (existing && existing.length) {
      const res = await db
        .update(user_ai_preferences)
        .set({ ...data, updated_at: new Date().toISOString() })
        .where(eq(user_ai_preferences.user_id, userId))
        .where(eq(user_ai_preferences.room_id, roomId))
        .returning();
      return res[0] || null;
    }
    const res = await db
      .insert(user_ai_preferences)
      .values({ user_id: userId, room_id: roomId, ...data })
      .returning();
    return res[0] || null;
  },

  async findSettings(userId, roomId) {
    const res = await db
      .select({
        translation_settings: user_ai_preferences.translation_settings,
      })
      .from(user_ai_preferences)
      .where(eq(user_ai_preferences.user_id, userId))
      .where(eq(user_ai_preferences.room_id, roomId))
      .limit(1);
    return res[0] || null;
  },
};

export default UserAiPreferencesRepository;
