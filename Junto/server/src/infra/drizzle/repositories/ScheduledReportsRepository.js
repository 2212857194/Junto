import { db } from "../../index.js";
import { scheduledReports } from "../schema/scheduled_reports.js";

export class ScheduledReportsRepository {
  async findById(id) {
    return db
      .select()
      .from(scheduledReports)
      .where(eq(scheduledReports.id, id))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(scheduledReports).where(filter);
  }

  async create(data) {
    return db.insert(scheduledReports).values(data).returning();
  }

  async update(id, data) {
    return db
      .update(scheduledReports)
      .set(data)
      .where(eq(scheduledReports.id, id))
      .returning();
  }

  async delete(id) {
    return db
      .delete(scheduledReports)
      .where(eq(scheduledReports.id, id))
      .returning();
  }
}
