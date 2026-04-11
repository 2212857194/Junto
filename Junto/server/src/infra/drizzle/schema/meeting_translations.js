import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";
import { meeting_transcripts } from "./meeting_transcripts.js";

export const meeting_translations = pgTable("meeting_translations", {
  translation_id: uuid("translation_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  transcript_id: uuid("transcript_id").references(
    () => meeting_transcripts.transcript_id
  ),
  user_id: uuid("user_id").references(() => auth_users.id),
  original_text: text("original_text").notNull(),
  translated_text: text("translated_text").notNull(),
  source_language: varchar("source_language", { length: 10 }).default("ar"),
  target_language: varchar("target_language", { length: 10 }).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  is_auto: boolean("is_auto").default(true),
});
