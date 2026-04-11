import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  time,
  boolean,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const calendar_settings = pgTable("calendar_settings", {
  user_id: uuid("user_id")
    .primaryKey()
    .references(() => auth_users.id),
  default_view: varchar("default_view", { length: 20 }).default("month"),
  first_day_of_week: integer("first_day_of_week").default(0),
  working_hours_start: time("working_hours_start").default("09:00:00"),
  working_hours_end: time("working_hours_end").default("17:00:00"),
  timezone: varchar("timezone", { length: 50 }).default("Africa/Tripoli"),
  enable_notifications: boolean("enable_notifications").default(true),
  notification_before: integer("notification_before").default(15),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
export const calendarSettings = calendar_settings;
