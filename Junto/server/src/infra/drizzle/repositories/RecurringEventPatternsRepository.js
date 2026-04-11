import { db } from "../../index.js";
import { recurring_event_patterns } from "../schema/recurring_event_patterns.js";
import { eq } from "drizzle-orm";

export class RecurringEventPatternsRepository {
  async findById(patternId) {
    return db
      .select()
      .from(recurring_event_patterns)
      .where(eq(recurring_event_patterns.pattern_id, patternId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(recurring_event_patterns).where(filter);
  }

  async create(data) {
    return db.insert(recurring_event_patterns).values(data).returning();
  }

  async update(patternId, data) {
    return db
      .update(recurring_event_patterns)
      .set(data)
      .where(eq(recurring_event_patterns.pattern_id, patternId))
      .returning();
  }

  async delete(patternId) {
    return db
      .delete(recurring_event_patterns)
      .where(eq(recurring_event_patterns.pattern_id, patternId))
      .returning();
  }
}
