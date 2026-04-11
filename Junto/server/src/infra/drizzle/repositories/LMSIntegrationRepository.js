import { db } from "../../index.js";
import { lms_integration } from "../schema/lms_integration.js";

export class LMSIntegrationRepository {
  async findById(lmsId) {
    return db
      .select()
      .from(lms_integration)
      .where(eq(lms_integration.lms_id, lmsId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(lms_integration).where(filter);
  }

  async create(data) {
    return db.insert(lms_integration).values(data).returning();
  }

  async update(lmsId, data) {
    return db
      .update(lms_integration)
      .set(data)
      .where(eq(lms_integration.lms_id, lmsId))
      .returning();
  }

  async delete(lmsId) {
    return db
      .delete(lms_integration)
      .where(eq(lms_integration.lms_id, lmsId))
      .returning();
  }
}
