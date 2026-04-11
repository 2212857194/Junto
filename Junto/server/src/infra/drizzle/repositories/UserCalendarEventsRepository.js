// infra/drizzle/repositories/UserCalendarEventsRepository.js
import { db } from "../index.js";
import { user_calendar_events } from "../schema/user_calendar_events.js";
import { eq, and, gte, lte } from "drizzle-orm";

const UserCalendarEventsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(user_calendar_events)
      .where(eq(user_calendar_events.event_id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByIdAndUserId(eventId, userId) {
    const res = await db
      .select()
      .from(user_calendar_events)
      .where(
        and(
          eq(user_calendar_events.event_id, eventId),
          eq(user_calendar_events.user_id, userId)
        )
      )
      .limit(1);
    return res[0] || null;
  },

  async findByUserId(userId, { page = 1, limit = 100 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(user_calendar_events)
      .where(eq(user_calendar_events.user_id, userId))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByUserIdAndDateRange(userId, startDate, endDate) {
    const res = await db
      .select()
      .from(user_calendar_events)
      .where(
        and(
          eq(user_calendar_events.user_id, userId),
          eq(user_calendar_events.is_cancelled, false),
          gte(user_calendar_events.start_time, startDate),
          lte(user_calendar_events.start_time, endDate)
        )
      )
      .orderBy(user_calendar_events.start_time);
    return res;
  },

  async findMany({ where, page = 1, limit = 100 } = {}) {
    const offset = (page - 1) * limit;
    let q = db.select().from(user_calendar_events).limit(limit).offset(offset);
    if (where) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(user_calendar_events[k], v));
      }
    }
    return q;
  },

  async create(data) {
    const res = await db.insert(user_calendar_events).values(data).returning();
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(user_calendar_events)
      .set(data)
      .where(eq(user_calendar_events.event_id, id))
      .returning();
    return res[0] || null;
  },

  async cancel(id, data) {
    const res = await db
      .update(user_calendar_events)
      .set(data)
      .where(eq(user_calendar_events.event_id, id))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(user_calendar_events)
      .where(eq(user_calendar_events.event_id, id))
      .returning();
    return res[0] || null;
  },

  async findByUserAndSource(userId, sourceType, sourceId) {
    const res = await db
      .select()
      .from(user_calendar_events)
      .where(
        and(
          eq(user_calendar_events.user_id, userId),
          eq(user_calendar_events.source_type, sourceType),
          eq(user_calendar_events.source_id, sourceId)
        )
      )
      .limit(1);
    return res[0] || null;
  },

  async upsertByUserAndSource(userId, sourceType, sourceId, data) {
    const existing = await this.findByUserAndSource(
      userId,
      sourceType,
      sourceId
    );
    if (existing) {
      return this.update(existing.event_id, data);
    }
    return this.create(data);
  },

  async deleteBySource(sourceId, sourceType) {
    const res = await db
      .delete(user_calendar_events)
      .where(eq(user_calendar_events.source_id, sourceId))
      .where(eq(user_calendar_events.source_type, sourceType))
      .returning();
    return res || [];
  },
};

export default UserCalendarEventsRepository;
