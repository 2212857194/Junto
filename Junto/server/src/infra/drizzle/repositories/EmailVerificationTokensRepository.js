import { db } from "../index.js";
import {
  email_verification_tokens,
  emailVerificationTokens,
} from "../schema/email_verification_tokens.js";
import { eq } from "drizzle-orm";

class EmailVerificationTokensRepository {
  async findById(id) {
    const res = await db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.id, id))
      .limit(1);
    return Array.isArray(res) ? res[0] : res;
  }

  async findByToken(token) {
    const res = await db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.token, token))
      .limit(1);
    return Array.isArray(res) ? res[0] : res;
  }

  async findMany(filter = {}) {
    return db.select().from(emailVerificationTokens).where(filter);
  }

  async create(data) {
    const res = await db
      .insert(emailVerificationTokens)
      .values(data)
      .returning();
    return Array.isArray(res) ? res[0] : res;
  }

  async update(id, data) {
    const res = await db
      .update(emailVerificationTokens)
      .set(data)
      .where(eq(emailVerificationTokens.id, id))
      .returning();
    return Array.isArray(res) ? res[0] : res;
  }

  async delete(id) {
    const res = await db
      .delete(emailVerificationTokens)
      .where(eq(emailVerificationTokens.id, id))
      .returning();
    return res;
  }

  async deleteExpired(beforeIso) {
    const cutoff = new Date(beforeIso);
    const res = await db
      .delete(emailVerificationTokens)
      .where(emailVerificationTokens.expires_at.lt(cutoff))
      .returning();
    return res;
  }
}

export default new EmailVerificationTokensRepository();
