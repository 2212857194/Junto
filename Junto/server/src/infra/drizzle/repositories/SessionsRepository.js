import { db } from "../index.js";
import { sessions } from "../schema/sessions.js";
import { eq } from "drizzle-orm";

const SessionsRepository = {
  async findById(id) {
    if (!id) return null;
    try {
      const res = await db
        .select()
        .from(sessions)
        .where(eq(sessions.id, id))
        .limit(1);
      const record = res[0] || null;
      if (process.env.NODE_ENV !== "production") {
      }
      return record;
    } catch (error) {
      console.error(
        "[SessionsRepository] Error finding session",
        id,
        error && (error.stack || error)
      );
      throw error;
    }
  },

  async findByUserId(userId) {
    const res = await db
      .select()
      .from(sessions)
      .where(eq(sessions.user_id, userId));
    return res || [];
  },

  async deleteByUserId(userId) {
    const res = await db
      .delete(sessions)
      .where(eq(sessions.user_id, userId))
      .returning();
    return res || [];
  },

  async create(data) {
    const res = await db.insert(sessions).values(data).returning();
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(sessions)
      .set({ ...data, updated_at: new Date() })
      .where(eq(sessions.id, id))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(sessions)
      .where(eq(sessions.id, id))
      .returning();
    return res[0] || null;
  },
};

export default SessionsRepository;
