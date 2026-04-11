import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
import { user_calendar_events } from "./user_calendar_events.js";
import { auth_users } from "./auth_users.js";

export const reminderStatusEnum = pgEnum("reminder_status", [
  "pending",
  "sent",
  "failed",
  "cancelled",
]);

export const calendar_reminders = pgTable("calendar_reminders", {
  reminder_id: uuid("reminder_id").primaryKey().defaultRandom(),
  event_id: uuid("event_id")
    .references(() => user_calendar_events.event_id)
    .notNull(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  reminder_type: text("reminder_type").notNull(),
  minutes_before: integer("minutes_before").notNull(),
  remind_at: timestamp("remind_at", { withTimezone: true }).notNull(),
  status: reminderStatusEnum("status").default("pending"),
  sent_at: timestamp("sent_at", { withTimezone: true }),
  message_template: text("message_template"),
  delivery_metadata: jsonb("delivery_metadata"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const calendarReminders = calendar_reminders;
