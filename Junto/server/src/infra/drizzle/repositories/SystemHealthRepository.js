import { db } from "../../index.js";
import { system_health } from "../schema/system_health.js";
import { eq } from "drizzle-orm";

export class SystemHealthRepository {
  async findById(metricId) {
    return db
      .select()
      .from(system_health)
      .where(eq(system_health.metric_id, metricId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(system_health).where(filter);
  }

  async create(data) {
    return db.insert(system_health).values(data).returning();
  }

  async update(metricId, data) {
    return db
      .update(system_health)
      .set(data)
      .where(eq(system_health.metric_id, metricId))
      .returning();
  }

  async delete(metricId) {
    return db
      .delete(system_health)
      .where(eq(system_health.metric_id, metricId))
      .returning();
  }
}
