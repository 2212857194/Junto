import { db } from "../index.js";
import { calendar_reminders } from "../schema/calendar_reminders.js";
import { eq } from "drizzle-orm";

class CalendarRemindersRepository {
  async findById(reminderId) {
    return db
      .select()
      .from(calendar_reminders)
      .where(eq(calendar_reminders.reminder_id, reminderId))
      .limit(1);
  }

  async findMany(filter = {}) {
    // If no filter provided, return all
    const q = db.select().from(calendar_reminders);

    // If filter is an expression (e.g., eq(...)) let caller handle it
    if (
      !filter ||
      (Object.keys(filter).length === 0 && filter.constructor === Object)
    ) {
      return q;
    }

    // If filter is a plain object, convert to eq(...) conditions
    if (filter && typeof filter === "object" && !filter._isDrizzleExpression) {
      let query = q;
      for (const [key, value] of Object.entries(filter)) {
        if (value === undefined) continue;
        // ensure column exists on calendar_reminders
        if (Object.prototype.hasOwnProperty.call(calendar_reminders, key)) {
          query = query.where(eq(calendar_reminders[key], value));
        }
      }
      return query;
    }

    // Fallback: pass as-is
    return q.where(filter);
  }

  async create(data) {
    return db.insert(calendar_reminders).values(data).returning();
  }

  async update(reminderId, data) {
    return db
      .update(calendar_reminders)
      .set(data)
      .where(eq(calendar_reminders.reminder_id, reminderId))
      .returning();
  }

  async delete(reminderId) {
    return db
      .delete(calendar_reminders)
      .where(eq(calendar_reminders.reminder_id, reminderId))
      .returning();
  }
}

export default new CalendarRemindersRepository();
