import { pgTable, uuid, text, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";
import { rooms } from "./rooms.js";

export const reportStatusEnum = pgEnum("report_status", [
  "pending",
  "investigating",
  "resolved",
  "dismissed",
]);
export const reportPriorityEnum = pgEnum("report_priority", [
  "low",
  "medium",
  "high",
  "critical",
]);

export const abuse_reports = pgTable("abuse_reports", {
  report_id: uuid("report_id").primaryKey().defaultRandom(),
  reporter_id: uuid("reporter_id").references(() => auth_users.id),
  reported_user_id: uuid("reported_user_id").references(() => auth_users.id),
  room_id: uuid("room_id").references(() => rooms.room_id),
  report_type: text("report_type").notNull(),
  report_details: text("report_details").notNull(),
  status: reportStatusEnum("status").default("pending"),
  priority: reportPriorityEnum("priority").default("medium"),
  admin_notes: text("admin_notes"),
  resolved_by: uuid("resolved_by").references(() => auth_users.id),
  resolved_at: timestamp("resolved_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
