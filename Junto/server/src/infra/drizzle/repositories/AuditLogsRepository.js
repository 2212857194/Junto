import { db } from "../index.js";
import { audit_logs } from "../schema/audit_logs.js";
import { eq, and, desc, gte, lte, like } from "drizzle-orm";

const AuditLogsRepository = {
  async create(data) {
    const res = await db.insert(audit_logs).values(data).returning();
    return res[0] || null;
  },

  async findById(logId) {
    const res = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.log_id, logId))
      .limit(1);
    return res[0] || null;
  },

  async findByUser(userId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.user_id, userId))
      .orderBy(desc(audit_logs.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByActionType(actionType, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.action_type, actionType))
      .orderBy(desc(audit_logs.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByResource(
    resourceType,
    resourceId,
    { page = 1, limit = 50 } = {}
  ) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(audit_logs)
      .where(
        and(
          eq(audit_logs.resource_type, resourceType),
          eq(audit_logs.resource_id, resourceId)
        )
      )
      .orderBy(desc(audit_logs.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async searchLogs(filters = {}, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    let query = db.select().from(audit_logs);

    if (filters.user_id) {
      query = query.where(eq(audit_logs.user_id, filters.user_id));
    }

    if (filters.action_type) {
      query = query.where(eq(audit_logs.action_type, filters.action_type));
    }

    if (filters.resource_type) {
      query = query.where(eq(audit_logs.resource_type, filters.resource_type));
    }

    if (filters.start_date && filters.end_date) {
      query = query.where(
        and(
          gte(audit_logs.created_at, filters.start_date),
          lte(audit_logs.created_at, filters.end_date)
        )
      );
    }

    if (filters.search_term) {
      query = query.where(
        like(audit_logs.action_details, `%${filters.search_term}%`)
      );
    }

    const res = await query
      .orderBy(desc(audit_logs.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async deleteOldLogs(beforeDate) {
    const res = await db
      .delete(audit_logs)
      .where(lte(audit_logs.created_at, beforeDate))
      .returning();
    return res;
  },

  async getStatsByActionType(startDate, endDate) {
    const res = await db
      .select({
        action_type: audit_logs.action_type,
        count: count(audit_logs.log_id),
      })
      .from(audit_logs)
      .where(
        and(
          gte(audit_logs.created_at, startDate),
          lte(audit_logs.created_at, endDate)
        )
      )
      .groupBy(audit_logs.action_type);
    return res;
  },
};

export default AuditLogsRepository;
