import { pgTable, uuid, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { user_profile } from "./user_profile.js";
import { rooms } from "./rooms.js";

export const media_events_log = pgTable("media_events_log", {
  event_id: uuid("event_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => user_profile.user_id),
  room_id: uuid("room_id").references(() => rooms.room_id),
  event_type: text("event_type"),
  old_state: jsonb("old_state"),
  new_state: jsonb("new_state"),
  triggered_by: uuid("triggered_by").references(() => user_profile.user_id),
  metadata: jsonb("metadata"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const mediaEventsLog = media_events_log;
