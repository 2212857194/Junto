import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const alertSeverityEnum = pgEnum("alert_severity", [
  "low",
  "medium",
  "high",
  "critical",
]);

export const system_alerts = pgTable("system_alerts", {
  alert_id: uuid("alert_id").primaryKey().defaultRandom(),
  alert_type: text("alert_type").notNull(),
  severity: alertSeverityEnum("severity").default("medium"),
  description: text("description").notNull(),
  source: text("source"),
  metadata: jsonb("metadata"),
  is_resolved: boolean("is_resolved").default(false),
  resolved_by: uuid("resolved_by").references(() => auth_users.id),
  resolved_at: timestamp("resolved_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const systemAlerts = system_alerts;
