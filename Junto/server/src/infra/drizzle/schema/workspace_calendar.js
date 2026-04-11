import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";

export const workspaceEventTypeEnum = pgEnum("workspace_event_type", [
  "workspace",
  "meeting",
  "holiday",
  "deadline",
]);

import { workspaces } from "./workspaces.js";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const workspace_calendar = pgTable("workspace_calendar", {
  event_id: uuid("event_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id").references(() => workspaces.workspace_id),
  title: text("title"),
  description: text("description"),
  start_time: timestamp("start_time", { withTimezone: true }),
  end_time: timestamp("end_time", { withTimezone: true }),
  recurrence: jsonb("recurrence"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  color: text("color"),
  meeting_type: text("meeting_type").default("online"),
  location: text("location"),
  is_all_day: boolean("is_all_day").default(false),
  created_by: uuid("created_by").references(() => auth_users.id),
  recurrence_pattern: text("recurrence_pattern"),
  parent_event_id: uuid("parent_event_id").references(
    () => workspace_calendar.event_id
  ),
  is_cancelled: boolean("is_cancelled").default(false),
  room_id: uuid("room_id").references(() => rooms.room_id),
  reminder_settings: jsonb("reminder_settings").default({
    enabled: true,
    minutes_before: [15, 60, 1440],
  }),
  attendees: jsonb("attendees"),
  is_recurring: boolean("is_recurring").default(false),
  recurrence_end_date: timestamp("recurrence_end_date", { withTimezone: true }),
  event_type: workspaceEventTypeEnum("event_type").default("workspace"),
});
