import { db } from "../index.js";
import { calendar_settings } from "../schema/calendar_settings.js";
import { eq } from "drizzle-orm";

class CalendarSettingsRepository {
  async findById(userId) {
    const res = await db
      .select()
      .from(calendar_settings)
      .where(eq(calendar_settings.user_id, userId))
      .limit(1);
    return res[0] || null;
  }

  async findMany(filter = {}) {
    const q = db.select().from(calendar_settings);
    if (
      !filter ||
      (Object.keys(filter).length === 0 && filter.constructor === Object)
    ) {
      return q;
    }
    // If filter is a plain object, convert to eq conditions
    let query = q;
    for (const [k, v] of Object.entries(filter)) {
      if (v === undefined) continue;
      if (Object.prototype.hasOwnProperty.call(calendar_settings, k)) {
        query = query.where(eq(calendar_settings[k], v));
      }
    }
    return query;
  }

  async create(data) {
    const res = await db.insert(calendar_settings).values(data).returning();
    return res[0] || null;
  }

  async update(userId, data) {
    const res = await db
      .update(calendar_settings)
      .set(data)
      .where(eq(calendar_settings.user_id, userId))
      .returning();
    return res[0] || null;
  }

  async delete(userId) {
    const res = await db
      .delete(calendar_settings)
      .where(eq(calendar_settings.user_id, userId))
      .returning();
    return res[0] || null;
  }
}

export default new CalendarSettingsRepository();
