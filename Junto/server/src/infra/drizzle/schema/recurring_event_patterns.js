import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
} from "drizzle-orm/pg-core";
import { user_calendar_events } from "./user_calendar_events.js";

export const recurring_event_patterns = pgTable("recurring_event_patterns", {
  pattern_id: uuid("pattern_id").primaryKey().defaultRandom(),
  event_id: uuid("event_id").references(() => user_calendar_events.event_id),
  frequency: varchar("frequency", { length: 20 }).notNull(),
  interval: integer("interval").default(1),
  by_week_day: varchar("by_week_day", { length: 10 }).array().default([]),
  until_date: timestamp("until_date", { withTimezone: true }),
  count: integer("count"),
  exclusion_dates: timestamp("exclusion_dates", { withTimezone: true })
    .array()
    .default([]),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
