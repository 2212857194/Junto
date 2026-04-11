import { db } from "../index.js";
import { ai_summaries } from "../schema/ai_summaries.js";
import { eq, and, desc, like, count } from "drizzle-orm";

const AiSummariesRepository = {
  async create(data) {
    const res = await db.insert(ai_summaries).values(data).returning();
    return res[0] || null;
  },

  async findById(summaryId) {
    const res = await db
      .select()
      .from(ai_summaries)
      .where(eq(ai_summaries.summary_id, summaryId))
      .limit(1);
    return res[0] || null;
  },

  async findByRecording(recordingId, { page = 1, limit = 10 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(ai_summaries)
      .where(eq(ai_summaries.recording_id, recordingId))
      .orderBy(desc(ai_summaries.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async update(summaryId, data) {
    const res = await db
      .update(ai_summaries)
      .set({ ...data, updated_at: new Date() })
      .where(eq(ai_summaries.summary_id, summaryId))
      .returning();
    return res[0] || null;
  },

  async delete(summaryId) {
    const res = await db
      .delete(ai_summaries)
      .where(eq(ai_summaries.summary_id, summaryId))
      .returning();
    return res[0] || null;
  },

  async findByDetailLevel(detailLevel, { page = 1, limit = 10 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(ai_summaries)
      .where(eq(ai_summaries.detail_level, detailLevel))
      .orderBy(desc(ai_summaries.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async searchByText(searchTerm, { page = 1, limit = 10 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(ai_summaries)
      .where(like(ai_summaries.summary_text, `%${searchTerm}%`))
      .orderBy(desc(ai_summaries.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async countByRecording(recordingId) {
    const res = await db
      .select({ count: count() })
      .from(ai_summaries)
      .where(eq(ai_summaries.recording_id, recordingId));
    return Number(res[0]?.count || 0);
  },

  async countByRoom(roomId) {
    const { count } = await import("drizzle-orm");
    const res = await db
      .select({ count: count() })
      .from(ai_summaries)
      .where(eq(ai_summaries.room_id, roomId));
    return Number(res[0]?.count || 0);
  },
};

export default AiSummariesRepository;
