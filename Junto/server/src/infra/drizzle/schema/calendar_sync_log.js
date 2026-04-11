import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  jsonb,
} from "drizzle-orm/pg-core";
import { calendar_integrations } from "./calendar_integrations.js";
import { auth_users } from "./auth_users.js";

export const calendar_sync_log = pgTable("calendar_sync_log", {
  log_id: uuid("log_id").primaryKey().defaultRandom(),
  integration_id: uuid("integration_id")
    .references(() => calendar_integrations.integration_id)
    .notNull(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  sync_direction: text("sync_direction").notNull(),
  events_synced: integer("events_synced").default(0),
  events_failed: integer("events_failed").default(0),
  status: text("status").notNull(),
  error_details: jsonb("error_details"),
  started_at: timestamp("started_at", { withTimezone: true }).notNull(),
  completed_at: timestamp("completed_at", { withTimezone: true }),
  duration_seconds: integer("duration_seconds"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const calendarSyncLog = calendar_sync_log;
