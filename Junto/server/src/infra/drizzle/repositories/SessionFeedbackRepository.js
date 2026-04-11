import { db } from "../index.js";
import { session_feedback } from "../schema/session_feedback.js";
import { eq } from "drizzle-orm";

const SessionFeedbackRepository = {
  async create(data) {
    const res = await db.insert(session_feedback).values(data).returning();
    return res[0] || null;
  },

  async findById(id) {
    const res = await db
      .select()
      .from(session_feedback)
      .where(eq(session_feedback.session_feedback_id, id))
      .limit(1);
    return res[0] || null;
  },
};

export default SessionFeedbackRepository;
