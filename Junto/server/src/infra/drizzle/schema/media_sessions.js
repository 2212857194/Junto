import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { user_profile } from "./user_profile.js";
import { rooms } from "./rooms.js";
import { user_devices } from "./user_devices.js";

export const media_sessions = pgTable("media_sessions", {
  session_id: uuid("session_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => user_profile.user_id),
  room_id: uuid("room_id").references(() => rooms.room_id),
  device_id: uuid("device_id").references(() => user_devices.device_id),
  stream_id: text("stream_id"),
  peer_connection_id: text("peer_connection_id"),
  audio_enabled: boolean("audio_enabled").default(false),
  video_enabled: boolean("video_enabled").default(false),
  audio_constraints: jsonb("audio_constraints"),
  video_constraints: jsonb("video_constraints"),
  audio_processing_settings: jsonb("audio_processing_settings"),
  connection_state: text("connection_state"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
export const mediaSessions = media_sessions;
