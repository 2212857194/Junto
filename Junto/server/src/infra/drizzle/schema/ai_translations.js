import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  numeric,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const ai_translations = pgTable("ai_translations", {
  translation_id: uuid("translation_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  source_lang: text("source_lang"),
  target_lang: text("target_lang"),
  original_text: text("original_text"),
  translated_text: text("translated_text"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  is_realtime: boolean("is_realtime").default(false),
  translation_quality: numeric("translation_quality", {
    precision: 3,
    scale: 2,
  }),
  is_auto_generated: boolean("is_auto_generated").default(true),
});
