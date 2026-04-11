import { db } from "../index.js";
import { meeting_copilot_logs } from "../schema/meeting_copilot_logs.js";
import { eq } from "drizzle-orm";

const MeetingCopilotLogsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(meeting_copilot_logs)
      .where(eq(meeting_copilot_logs.log_id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByRoom(roomId, { page = 1, limit = 50, where = {} } = {}) {
    const offset = (page - 1) * limit;
    let q = db
      .select()
      .from(meeting_copilot_logs)
      .where(eq(meeting_copilot_logs.room_id, roomId))
      .limit(limit)
      .offset(offset);
    if (where && Object.keys(where).length) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(meeting_copilot_logs[k], v));
      }
    }
    const res = await q;
    return res;
  },

  async create(data) {
    const res = await db.insert(meeting_copilot_logs).values(data).returning();
    return res[0] || null;
  },

  async deleteByRoom(roomId) {
    const res = await db
      .delete(meeting_copilot_logs)
      .where(eq(meeting_copilot_logs.room_id, roomId))
      .returning();
    return res;
  },

  async countByRoom(roomId, where = {}) {
    let q = db
      .select()
      .from(meeting_copilot_logs)
      .where(eq(meeting_copilot_logs.room_id, roomId));
    if (where && Object.keys(where).length) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(meeting_copilot_logs[k], v));
      }
    }
    const res = await q;
    return res.length;
  },
};

export default MeetingCopilotLogsRepository;
