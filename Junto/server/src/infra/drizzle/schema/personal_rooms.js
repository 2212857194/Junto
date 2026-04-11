import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  boolean,
  integer,
  jsonb,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const personal_rooms = pgTable("personal_rooms", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull()
    .unique(),
  room_slug: varchar("room_slug").notNull().unique(),
  room_settings: jsonb("room_settings").default({
    password: "",
    permissions: "open",
    mute_on_join: false,
    audio_enabled: true,
    video_enabled: true,
    password_enabled: false,
    hide_video_on_join: false,
    waiting_room_enabled: false,
  }),
  is_active: boolean("is_active").default(true),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  participant_count: integer("participant_count").default(0),
});
