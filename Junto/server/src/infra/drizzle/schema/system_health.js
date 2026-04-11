import {
  pgTable,
  uuid,
  text,
  timestamp,
  numeric,
  boolean,
} from "drizzle-orm/pg-core";

export const system_health = pgTable("system_health", {
  metric_id: uuid("metric_id").primaryKey().defaultRandom(),
  metric_name: text("metric_name").notNull(),
  metric_value: numeric("metric_value", { precision: 10, scale: 2 }).notNull(),
  metric_unit: text("metric_unit"),
  recorded_at: timestamp("recorded_at", { withTimezone: true }).defaultNow(),
  alert_threshold: numeric("alert_threshold", { precision: 10, scale: 2 }),
  is_critical: boolean("is_critical").default(false),
});
