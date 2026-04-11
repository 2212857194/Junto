import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  varchar,
  jsonb,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";

export const room_ai_settings = pgTable("room_ai_settings", {
  setting_id: uuid("setting_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  enabled_features: jsonb("enabled_features").default([
    "transcription",
    "translation",
    "copilot",
  ]),
  default_source_lang: varchar("default_source_lang", { length: 10 }).default(
    "ar"
  ),
  default_target_lang: varchar("default_target_lang", { length: 10 }).default(
    "en"
  ),
  auto_transcribe: boolean("auto_transcribe").default(true),
  auto_translate: boolean("auto_translate").default(false),
  copilot_enabled: boolean("copilot_enabled").default(true),
  sign_language_enabled: boolean("sign_language_enabled").default(false),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  translation_enabled: boolean("translation_enabled").default(true),
  summary_enabled: boolean("summary_enabled").default(true),
  transcription_enabled: boolean("transcription_enabled").default(true),
});
