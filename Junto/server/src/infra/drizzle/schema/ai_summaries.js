import { pgTable, uuid, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { room_recordings } from "./room_recordings.js";
import { rooms } from "./rooms.js";

export const ai_summaries = pgTable("ai_summaries", {
  summary_id: uuid("summary_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  recording_id: uuid("recording_id").references(
    () => room_recordings.recording_id
  ),
  summary_text: text("summary_text"),
  detail_level: text("detail_level").default("short"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  summary_type: text("summary_type").default("auto"),
  decisions_made: jsonb("decisions_made"),
  tasks_assigned: jsonb("tasks_assigned"),
  questions_raised: jsonb("questions_raised"),
  action_items: jsonb("action_items"),
  export_format: text("export_format"),
  key_topics: text("key_topics").array(),
  participants_summary: jsonb("participants_summary"),
});
