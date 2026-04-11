import { db } from "../../index.js";
import { sign_language_translations } from "../schema/sign_language_translations.js";
import { eq } from "drizzle-orm";

export class SignLanguageTranslationsRepository {
  async findById(signId) {
    return db
      .select()
      .from(sign_language_translations)
      .where(eq(sign_language_translations.sign_id, signId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(sign_language_translations).where(filter);
  }

  async create(data) {
    return db.insert(sign_language_translations).values(data).returning();
  }

  async update(signId, data) {
    return db
      .update(sign_language_translations)
      .set(data)
      .where(eq(sign_language_translations.sign_id, signId))
      .returning();
  }

  async delete(signId) {
    return db
      .delete(sign_language_translations)
      .where(eq(sign_language_translations.sign_id, signId))
      .returning();
  }
}
