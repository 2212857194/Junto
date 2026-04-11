import { db } from "../index.js";
import { ai_translations } from "../schema/ai_translations.js";
import { eq, and, desc, gte, lte, like, count, avg } from "drizzle-orm";

const AiTranslationsRepository = {
  async create(data) {
    const res = await db.insert(ai_translations).values(data).returning();
    return res[0] || null;
  },

  async findById(translationId) {
    const res = await db
      .select()
      .from(ai_translations)
      .where(eq(ai_translations.translation_id, translationId))
      .limit(1);
    return res[0] || null;
  },

  async findByRoom(roomId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(ai_translations)
      .where(eq(ai_translations.room_id, roomId))
      .orderBy(desc(ai_translations.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByRoomAndUser(roomId, userId, { limit = 50, offset = 0 } = {}) {
    const res = await db
      .select()
      .from(ai_translations)
      .where(eq(ai_translations.room_id, roomId))
      .where(eq(ai_translations.user_id, userId))
      .orderBy(desc(ai_translations.created_at))
      .limit(limit)
      .offset(offset);

    return res;
  },

  async countRecentByRoomAndUser(roomId, userId, sinceIso) {
    const res = await db
      .select({ count: count() })
      .from(ai_translations)
      .where(
        and(
          eq(ai_translations.room_id, roomId),
          eq(ai_translations.user_id, userId),
          gte(ai_translations.created_at, new Date(sinceIso))
        )
      );
    return Number(res[0]?.count || 0);
  },

  async findByUser(userId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(ai_translations)
      .where(eq(ai_translations.user_id, userId))
      .orderBy(desc(ai_translations.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findRealtimeTranslations(roomId) {
    const res = await db
      .select()
      .from(ai_translations)
      .where(
        and(
          eq(ai_translations.room_id, roomId),
          eq(ai_translations.is_realtime, true)
        )
      )
      .orderBy(ai_translations.created_at);
    return res;
  },

  async update(translationId, data) {
    const res = await db
      .update(ai_translations)
      .set(data)
      .where(eq(ai_translations.translation_id, translationId))
      .returning();
    return res[0] || null;
  },

  async delete(translationId) {
    const res = await db
      .delete(ai_translations)
      .where(eq(ai_translations.translation_id, translationId))
      .returning();
    return res[0] || null;
  },

  async searchTranslations(searchTerm, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(ai_translations)
      .where(like(ai_translations.original_text, `%${searchTerm}%`))
      .orderBy(desc(ai_translations.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async getTranslationStats(roomId, startDate, endDate) {
    const res = await db
      .select({
        total_translations: count(ai_translations.translation_id),
        avg_quality: avg(ai_translations.translation_quality),
        realtime_count: count(ai_translations.translation_id),
      })
      .from(ai_translations)
      .where(
        and(
          eq(ai_translations.room_id, roomId),
          gte(ai_translations.created_at, startDate),
          lte(ai_translations.created_at, endDate)
        )
      );
    return res[0] || null;
  },
};

export default AiTranslationsRepository;
