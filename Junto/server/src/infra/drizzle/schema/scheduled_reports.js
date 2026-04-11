import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces.js";
import { auth_users } from "./auth_users.js";

export const reportFrequencyEnum = pgEnum("report_frequency", [
  "daily",
  "weekly",
  "monthly",
]);
export const reportFormatEnum = pgEnum("report_format", [
  "pdf",
  "excel",
  "both",
]);

export const scheduled_reports = pgTable("scheduled_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id").references(() => workspaces.workspace_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  report_type: text("report_type").notNull(),
  frequency: reportFrequencyEnum("frequency").notNull(),
  recipient_email: text("recipient_email").notNull(),
  format: reportFormatEnum("format").notNull(),
  is_active: boolean("is_active").default(true),
  next_run: timestamp("next_run", { withTimezone: true }).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
export const scheduledReports = scheduled_reports;
