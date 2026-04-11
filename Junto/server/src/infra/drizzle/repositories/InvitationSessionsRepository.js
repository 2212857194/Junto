import { db } from "../../index.js";
import { invitation_sessions } from "../schema/invitation_sessions.js";
import { eq } from "drizzle-orm";

const InvitationSessionsRepository = {
  async findById(sessionId) {
    const res = await db
      .select()
      .from(invitation_sessions)
      .where(eq(invitation_sessions.session_id, sessionId))
      .limit(1);
    return res[0] || null;
  },

  async findMany(filter = {}) {
    const res = await db.select().from(invitation_sessions).where(filter);
    return res;
  },

  async create(data) {
    const res = await db.insert(invitation_sessions).values(data).returning();
    return res[0] || null;
  },

  async update(sessionId, data) {
    const res = await db
      .update(invitation_sessions)
      .set(data)
      .where(eq(invitation_sessions.session_id, sessionId))
      .returning();
    return res[0] || null;
  },

  async updateByTempUser(tempUserId, data) {
    const res = await db
      .update(invitation_sessions)
      .set(data)
      .where(eq(invitation_sessions.temp_user_id, tempUserId))
      .returning();
    return res;
  },

  async delete(sessionId) {
    const res = await db
      .delete(invitation_sessions)
      .where(eq(invitation_sessions.session_id, sessionId))
      .returning();
    return res[0] || null;
  },
};

export default InvitationSessionsRepository;
