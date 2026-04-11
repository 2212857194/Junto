import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces.js";

export const detailLevelEnum = pgEnum("ai_detail_level", [
  "brief",
  "medium",
  "detailed",
]);

export const ai_settings = pgTable("ai_settings", {
  ai_setting_id: uuid("ai_setting_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id").references(() => workspaces.workspace_id),
  languages_enabled: jsonb("languages_enabled"),
  summary_detail_level: text("summary_detail_level").default("short"),
  translation_enabled: boolean("translation_enabled").default(false),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  auto_transcription_enabled: boolean("auto_transcription_enabled").default(
    false
  ),
  auto_summary_enabled: boolean("auto_summary_enabled").default(false),
  auto_agenda_enabled: boolean("auto_agenda_enabled").default(false),
  detail_level: detailLevelEnum("detail_level").default("medium"),
  default_translation_language: text("default_translation_language").default(
    "ar"
  ),
  realtime_translation_enabled: boolean("realtime_translation_enabled").default(
    false
  ),
  caption_language: text("caption_language"),
});
