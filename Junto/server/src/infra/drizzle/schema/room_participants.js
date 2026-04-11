import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const connectionQualityEnum = pgEnum("connection_quality", [
  "excellent",
  "good",
  "poor",
  "disconnected",
]);

export const room_participants = pgTable("room_participants", {
  participant_id: uuid("participant_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  participant_role: text("participant_role").default("participant"),
  join_time: timestamp("join_time", { withTimezone: true }).defaultNow(),
  leave_time: timestamp("leave_time", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  is_muted: boolean("is_muted").default(false),
  is_video_off: boolean("is_video_off").default(false),
  is_speaking: boolean("is_speaking").default(false),
  is_hand_raised: boolean("is_hand_raised").default(false),
  display_name: text("display_name"),
  connection_quality:
    connectionQualityEnum("connection_quality").default("good"),
  is_screen_sharing: boolean("is_screen_sharing").default(false),
  is_pinned: boolean("is_pinned").default(false),
  reaction_sent: text("reaction_sent"),
  is_active: boolean("is_active").default(true),
  last_activity: timestamp("last_activity", {
    withTimezone: true,
  }).defaultNow(),
  mic_locked_by_host: boolean("mic_locked_by_host").default(false),
  camera_locked_by_host: boolean("camera_locked_by_host").default(false),
  last_media_state: jsonb("last_media_state"),
  user_type: text("user_type"),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  guest_session_id: uuid("guest_session_id"),
  peer_id: text("peer_id"),
});
