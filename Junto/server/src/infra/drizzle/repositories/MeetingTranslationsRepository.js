import { db } from "../index.js";
import { meeting_translations } from "../schema/meeting_translations.js";
import { eq } from "drizzle-orm";

const MeetingTranslationsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(meeting_translations)
      .where(eq(meeting_translations.translation_id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByRoom(roomId, { page = 1, limit = 10 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(meeting_translations)
      .where(eq(meeting_translations.room_id, roomId))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async create(data) {
    const res = await db.insert(meeting_translations).values(data).returning();
    return res[0] || null;
  },
};

export default MeetingTranslationsRepository;
