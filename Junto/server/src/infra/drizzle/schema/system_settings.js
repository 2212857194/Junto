import {
  pgTable,
  integer,
  text,
  timestamp,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";

export const system_settings = pgTable("system_settings", {
  id: integer("id").primaryKey().default(1),

  // Basic UI / locale defaults
  default_language: text("default_language").default("ar"),
  default_theme: text("default_theme").default("light"),
  default_timezone: text("default_timezone").default("Africa/Tripoli"),

  // Maintenance / downtime control
  maintenance_enabled: boolean("maintenance_enabled").default(false),
  maintenance_message: text("maintenance_message"),

  // Limits and quotas (stored both as dedicated columns and as json blob for future extension)
  max_concurrent_meetings: integer("max_concurrent_meetings").default(10),
  max_participants_per_meeting: integer("max_participants_per_meeting").default(
    100
  ),
  max_meeting_duration_minutes: integer("max_meeting_duration_minutes").default(
    180
  ),
  limits: jsonb("limits"),

  // Recording & AI defaults
  recording_enabled_by_default: boolean("recording_enabled_by_default").default(
    false
  ),
  ai_features_enabled: boolean("ai_features_enabled").default(true),

  // Generic storage for other global settings
  meta: jsonb("meta"),

  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const systemSettings = system_settings;
