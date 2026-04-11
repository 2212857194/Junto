import { db } from "../index.js";
import { auth_credentials } from "../schema/auth_credentials.js";
import { eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";

const AuthCredentialsRepository = {
  async findByUserId(userId) {
    const res = await db
      .select()
      .from(auth_credentials)
      .where(eq(auth_credentials.user_id, userId))
      .limit(1);
    return res[0] || null;
  },

  async create(data) {
    const payload = { ...data };
    if (!payload.credential_id) payload.credential_id = uuidv4();
    const res = await db.insert(auth_credentials).values(payload).returning();
    return res[0] || null;
  },

  async updateByUserId(userId, data) {
    const res = await db
      .update(auth_credentials)
      .set({ ...data, updated_at: new Date() })
      .where(eq(auth_credentials.user_id, userId))
      .returning();
    return res[0] || null;
  },

  async deleteByUserId(userId) {
    const res = await db
      .delete(auth_credentials)
      .where(eq(auth_credentials.user_id, userId))
      .returning();
    return res[0] || null;
  },
};

export default AuthCredentialsRepository;
