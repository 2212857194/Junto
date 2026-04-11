import { db } from "../../index.js";
import { recurring_event_exceptions } from "../schema/recurring_event_exceptions.js";
import { eq } from "drizzle-orm";

export class RecurringEventExceptionsRepository {
  async findById(exceptionId) {
    return db
      .select()
      .from(recurring_event_exceptions)
      .where(eq(recurring_event_exceptions.exception_id, exceptionId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(recurring_event_exceptions).where(filter);
  }

  async create(data) {
    return db.insert(recurring_event_exceptions).values(data).returning();
  }

  async update(exceptionId, data) {
    return db
      .update(recurring_event_exceptions)
      .set(data)
      .where(eq(recurring_event_exceptions.exception_id, exceptionId))
      .returning();
  }

  async delete(exceptionId) {
    return db
      .delete(recurring_event_exceptions)
      .where(eq(recurring_event_exceptions.exception_id, exceptionId))
      .returning();
  }
}
