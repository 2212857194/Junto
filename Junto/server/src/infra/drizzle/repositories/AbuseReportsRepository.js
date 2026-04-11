import { db } from "../index.js";
import { abuse_reports } from "../schema/abuse_reports.js";
import { eq, and, desc, like, gte, lte, isNull, inArray } from "drizzle-orm";

const AbuseReportsRepository = {
  async create(data) {
    const res = await db.insert(abuse_reports).values(data).returning();
    return res[0] || null;
  },

  async findById(reportId) {
    const res = await db
      .select()
      .from(abuse_reports)
      .where(eq(abuse_reports.report_id, reportId))
      .limit(1);
    return res[0] || null;
  },

  async findByReporter(reporterId, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(abuse_reports)
      .where(eq(abuse_reports.reporter_id, reporterId))
      .orderBy(desc(abuse_reports.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByReportedUser(userId, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(abuse_reports)
      .where(eq(abuse_reports.reported_user_id, userId))
      .orderBy(desc(abuse_reports.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByRoom(roomId, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(abuse_reports)
      .where(eq(abuse_reports.room_id, roomId))
      .orderBy(desc(abuse_reports.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByStatus(status, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(abuse_reports)
      .where(eq(abuse_reports.status, status))
      .orderBy(desc(abuse_reports.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async update(reportId, data) {
    const res = await db
      .update(abuse_reports)
      .set({ ...data, updated_at: new Date() })
      .where(eq(abuse_reports.report_id, reportId))
      .returning();
    return res[0] || null;
  },

  async resolve(reportId, adminId, notes = null) {
    const res = await db
      .update(abuse_reports)
      .set({
        status: "resolved",
        resolved_by: adminId,
        resolved_at: new Date(),
        admin_notes: notes,
      })
      .where(eq(abuse_reports.report_id, reportId))
      .returning();
    return res[0] || null;
  },

  async delete(reportId) {
    const res = await db
      .delete(abuse_reports)
      .where(eq(abuse_reports.report_id, reportId))
      .returning();
    return res[0] || null;
  },

  async findByFilters(filters = {}, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    let query = db.select().from(abuse_reports);

    if (filters.status) {
      query = query.where(eq(abuse_reports.status, filters.status));
    }

    if (filters.priority) {
      query = query.where(eq(abuse_reports.priority, filters.priority));
    }

    if (filters.report_type) {
      query = query.where(eq(abuse_reports.report_type, filters.report_type));
    }

    if (filters.start_date && filters.end_date) {
      query = query.where(
        and(
          gte(abuse_reports.created_at, filters.start_date),
          lte(abuse_reports.created_at, filters.end_date)
        )
      );
    }

    const res = await query
      .orderBy(desc(abuse_reports.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async countByStatus(status = null) {
    let query = db.select({ count: count() }).from(abuse_reports);

    if (status) {
      query = query.where(eq(abuse_reports.status, status));
    }

    const res = await query;
    return res[0]?.count || 0;
  },
};

export default AbuseReportsRepository;
