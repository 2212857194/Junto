import { db } from "../index.js";
import { meeting_transcripts } from "../schema/meeting_transcripts.js";
import { eq, gte } from "drizzle-orm";

const MeetingTranscriptsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(meeting_transcripts)
      .where(eq(meeting_transcripts.transcript_id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByRoom(roomId, { page = 1, limit = 10, where = {} } = {}) {
    const offset = (page - 1) * limit;
    let q = db
      .select()
      .from(meeting_transcripts)
      .where(eq(meeting_transcripts.room_id, roomId))
      .limit(limit)
      .offset(offset);
    if (where && Object.keys(where).length) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(meeting_transcripts[k], v));
      }
    }
    const res = await q;
    return res;
  },

  async searchByRoomText(roomId, query, limit = 5) {
    // use ILIKE for case-insensitive search
    const q = db
      .select()
      .from(meeting_transcripts)
      .where(eq(meeting_transcripts.room_id, roomId))
      .where(meeting_transcripts.text.ilike(`%${query}%`))
      .orderBy(meeting_transcripts.created_at, "desc")
      .limit(limit);
    const res = await q;
    return res;
  },

  async findByRoomSince(roomId, sinceIso, { limit = 1000 } = {}) {
    if (!sinceIso) return this.findByRoom(roomId, { page: 1, limit });
    const sinceDate = new Date(sinceIso);
    const q = db
      .select()
      .from(meeting_transcripts)
      .where(eq(meeting_transcripts.room_id, roomId))
      .where(gte(meeting_transcripts.created_at, sinceDate))
      .orderBy(meeting_transcripts.created_at, "asc")
      .limit(limit);
    const res = await q;
    return res;
  },

  async findEarliestByRoom(roomId) {
    const res = await db
      .select()
      .from(meeting_transcripts)
      .where(eq(meeting_transcripts.room_id, roomId))
      .orderBy(meeting_transcripts.created_at, "asc")
      .limit(1);

    return res[0] || null;
  },

  async create(data) {
    const res = await db.insert(meeting_transcripts).values(data).returning();
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(meeting_transcripts)
      .set(data)
      .where(eq(meeting_transcripts.transcript_id, id))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(meeting_transcripts)
      .where(eq(meeting_transcripts.transcript_id, id))
      .returning();
    return res[0] || null;
  },

  async countByRoom(roomId, where = {}) {
    let q = db
      .select()
      .from(meeting_transcripts)
      .where(eq(meeting_transcripts.room_id, roomId));
    if (where && Object.keys(where).length) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(meeting_transcripts[k], v));
      }
    }
    const res = await q;
    return res.length;
  },
};

export default MeetingTranscriptsRepository;
