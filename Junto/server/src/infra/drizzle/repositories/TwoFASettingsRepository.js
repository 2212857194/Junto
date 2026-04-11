import { db } from "../../index.js";
import { twofaSettings } from "../schema/twofa_settings.js";

export class TwoFASettingsRepository {
  async findById(twofaId) {
    return db
      .select()
      .from(twofaSettings)
      .where(eq(twofaSettings.twofa_id, twofaId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(twofaSettings).where(filter);
  }

  async create(data) {
    return db.insert(twofaSettings).values(data).returning();
  }

  async update(twofaId, data) {
    return db
      .update(twofaSettings)
      .set(data)
      .where(eq(twofaSettings.twofa_id, twofaId))
      .returning();
  }

  async delete(twofaId) {
    return db
      .delete(twofaSettings)
      .where(eq(twofaSettings.twofa_id, twofaId))
      .returning();
  }
}
