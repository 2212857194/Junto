import { db } from "../index.js";
import { realtime_translations } from "../schema/realtime_translations.js";
import { eq } from "drizzle-orm";

const RealtimeTranslationsRepository = {
  async create(data) {
    const res = await db.insert(realtime_translations).values(data).returning();
    return res[0] || null;
  },

  async findByRoom(roomId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(realtime_translations)
      .where(eq(realtime_translations.room_id, roomId))
      .orderBy(realtime_translations.created_at, "desc")
      .limit(limit)
      .offset(offset);
    return res;
  },
};

export default RealtimeTranslationsRepository;
