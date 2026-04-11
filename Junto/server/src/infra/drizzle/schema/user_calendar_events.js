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
import { workspaces } from "./workspaces.js";
import { rooms } from "./rooms.js";

export const eventTypeEnum = pgEnum("event_type", [
  "meeting",
  "workshop",
  "webinar",
  "personal",
  "holiday",
]);
export const invitationStatusType = pgEnum("invitation_status_type", [
  "pending",
  "accepted",
  "declined",
  "tentative",
]);

export const user_calendar_events = pgTable("user_calendar_events", {
  event_id: uuid("event_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  source_type: text("source_type").notNull(),
  source_id: uuid("source_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  start_time: timestamp("start_time", { withTimezone: true }).notNull(),
  end_time: timestamp("end_time", { withTimezone: true }).notNull(),
  event_type: eventTypeEnum("event_type").notNull(),
  meeting_type: text("meeting_type"),
  color: text("color"),
  location: text("location"),
  is_recurring: boolean("is_recurring").default(false),
  recurrence_pattern: text("recurrence_pattern"),
  workspace_id: uuid("workspace_id").references(() => workspaces.workspace_id),
  is_all_day: boolean("is_all_day").default(false),
  // Explicit meeting status to track lifecycle (scheduled | in-progress | finished | cancelled)
  meeting_status: text("meeting_status").default("scheduled"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  recurrence_end_date: timestamp("recurrence_end_date", { withTimezone: true }),
  parent_event_id: uuid("parent_event_id").references(
    () => user_calendar_events.event_id
  ),
  physical_location: text("physical_location"),
  external_calendar_id: text("external_calendar_id"),
  external_calendar_type: text("external_calendar_type"),
  last_synced_at: timestamp("last_synced_at", { withTimezone: true }),
  is_cancelled: boolean("is_cancelled").default(false),
  cancellation_reason: text("cancellation_reason"),
  room_id: uuid("room_id").references(() => rooms.room_id),
  attachments: jsonb("attachments").default([]),
  recording_url: text("recording_url"),
  exceptions: jsonb("exceptions").default([]),
  invitation_status:
    invitationStatusType("invitation_status").default("accepted"),
});
