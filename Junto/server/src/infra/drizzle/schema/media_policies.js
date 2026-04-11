import { pgTable, uuid, timestamp, boolean } from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { user_profile } from "./user_profile.js";

export const media_policies = pgTable("media_policies", {
  policy_id: uuid("policy_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  host_id: uuid("host_id").references(() => user_profile.user_id),
  mic_enabled_for_all: boolean("mic_enabled_for_all").default(true),
  camera_enabled_for_all: boolean("camera_enabled_for_all").default(true),
  allow_participant_override: boolean("allow_participant_override").default(
    true
  ),
  host_override_allowed: boolean("host_override_allowed").default(true),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const mediaPolicies = media_policies;
