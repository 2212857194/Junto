import { pgTable, uuid, timestamp, boolean, text } from "drizzle-orm/pg-core";
import { recurring_event_patterns } from "./recurring_event_patterns.js";

export const recurring_event_exceptions = pgTable(
  "recurring_event_exceptions",
  {
    exception_id: uuid("exception_id").primaryKey().defaultRandom(),
    pattern_id: uuid("pattern_id").references(
      () => recurring_event_patterns.pattern_id
    ),
    original_date: timestamp("original_date", { withTimezone: true }).notNull(),
    new_date: timestamp("new_date", { withTimezone: true }),
    is_cancelled: boolean("is_cancelled").default(false),
    reason: text("reason"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  }
);
