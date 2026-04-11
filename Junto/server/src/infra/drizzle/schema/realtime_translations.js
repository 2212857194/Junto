import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  varchar,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const realtime_translations = pgTable("realtime_translations", {
  translation_id: uuid("translation_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  original_text: text("original_text").notNull(),
  translated_text: text("translated_text").notNull(),
  source_lang: varchar("source_lang", { length: 10 }).default("ar"),
  target_lang: varchar("target_lang", { length: 10 }).default("en"),
  speaker_id: uuid("speaker_id").references(() => auth_users.id),
  timestamp: timestamp("timestamp", { withTimezone: true }).defaultNow(),
  is_synthesized: boolean("is_synthesized").default(false),
  audio_url: text("audio_url"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
