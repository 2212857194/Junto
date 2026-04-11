// infra/drizzle/repositories/WorkspaceCalendarRepository.js
import { db } from "../index.js";
import { workspace_calendar } from "../schema/workspace_calendar.js";
import { eq, and, gte, lte } from "drizzle-orm";

const WorkspaceCalendarRepository = {
  async create(data) {
    // Normalize timestamp fields to Date instances to satisfy driver expectations
    const normalized = { ...data };
    const tsFields = [
      "start_time",
      "end_time",
      "created_at",
      "updated_at",
      "recurrence_end_date",
    ];

    for (const f of tsFields) {
      if (Object.prototype.hasOwnProperty.call(normalized, f)) {
        const v = normalized[f];
        if (v === null || typeof v === "undefined") {
          normalized[f] = null;
        } else if (v instanceof Date) {
          // keep
        } else if (typeof v === "string" || typeof v === "number") {
          const d = new Date(v);
          if (!isNaN(d)) normalized[f] = d;
          else normalized[f] = null;
        } else {
          // unexpected type, attempt to extract ISO string
          try {
            normalized[f] = new Date(String(v));
          } catch (e) {
            normalized[f] = null;
          }
        }
      }
    }

    const res = await db
      .insert(workspace_calendar)
      .values(normalized)
      .returning();
    return res[0] || null;
  },

  async findById(eventId) {
    const res = await db
      .select()
      .from(workspace_calendar)
      .where(eq(workspace_calendar.event_id, eventId))
      .limit(1);
    return res[0] || null;
  },

  async findByWorkspaceAndDateRange(workspaceId, startDate, endDate) {
    const res = await db
      .select()
      .from(workspace_calendar)
      .where(
        and(
          eq(workspace_calendar.workspace_id, workspaceId),
          eq(workspace_calendar.is_cancelled, false),
          gte(workspace_calendar.start_time, startDate),
          lte(workspace_calendar.start_time, endDate)
        )
      )
      .orderBy(workspace_calendar.start_time);
    return res;
  },

  async update(eventId, data) {
    // Normalize timestamp fields in update payload as well
    const normalized = { ...data };
    const tsFields = [
      "start_time",
      "end_time",
      "created_at",
      "updated_at",
      "recurrence_end_date",
    ];
    for (const f of tsFields) {
      if (Object.prototype.hasOwnProperty.call(normalized, f)) {
        const v = normalized[f];
        if (v === null || typeof v === "undefined") {
          normalized[f] = null;
        } else if (v instanceof Date) {
        } else if (typeof v === "string" || typeof v === "number") {
          const d = new Date(v);
          if (!isNaN(d)) normalized[f] = d;
          else normalized[f] = null;
        } else {
          try {
            normalized[f] = new Date(String(v));
          } catch (e) {
            normalized[f] = null;
          }
        }
      }
    }

    const res = await db
      .update(workspace_calendar)
      .set(normalized)
      .where(eq(workspace_calendar.event_id, eventId))
      .returning();
    return res[0] || null;
  },

  async delete(eventId) {
    const res = await db
      .delete(workspace_calendar)
      .where(eq(workspace_calendar.event_id, eventId))
      .returning();
    return res[0] || null;
  },

  async findByWorkspaceId(workspaceId) {
    const res = await db
      .select()
      .from(workspace_calendar)
      .where(
        and(
          eq(workspace_calendar.workspace_id, workspaceId),
          eq(workspace_calendar.is_cancelled, false)
        )
      );
    return res;
  },
};

export default WorkspaceCalendarRepository;
