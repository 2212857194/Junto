import { db } from "../../index.js";
import { systemAlerts } from "../schema/system_alerts.js";

export class SystemAlertsRepository {
  async findById(alertId) {
    return db
      .select()
      .from(systemAlerts)
      .where(eq(systemAlerts.alert_id, alertId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(systemAlerts).where(filter);
  }

  async create(data) {
    return db.insert(systemAlerts).values(data).returning();
  }

  async update(alertId, data) {
    return db
      .update(systemAlerts)
      .set(data)
      .where(eq(systemAlerts.alert_id, alertId))
      .returning();
  }

  async delete(alertId) {
    return db
      .delete(systemAlerts)
      .where(eq(systemAlerts.alert_id, alertId))
      .returning();
  }
}
