import { pgTable, uuid, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";
import { rooms } from "./rooms.js";

export const user_ai_preferences = pgTable("user_ai_preferences", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  translation_settings: jsonb("translation_settings").default({}),
  summary_settings: jsonb("summary_settings").default({}),
  transcription_settings: jsonb("transcription_settings").default({}),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
