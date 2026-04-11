import {
  pgTable,
  uuid,
  text,
  timestamp,
  bigint,
  integer,
  boolean,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";

export const recordingTypeEnum = pgEnum("recording_type", [
  "video",
  "audio_only",
  "screen_only",
]);
export const qualityEnum = pgEnum("recording_quality", ["sd", "hd", "full_hd"]);
export const processingStatusEnum = pgEnum("processing_status", [
  "pending",
  "processing",
  "completed",
  "failed",
]);

export const room_recordings = pgTable("room_recordings", {
  recording_id: uuid("recording_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  file_url: text("file_url"),
  transcript: jsonb("transcript"),
  ai_summary: text("ai_summary"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  recording_type: recordingTypeEnum("recording_type").default("video"),
  quality: qualityEnum("quality").default("hd"),
  size_bytes: bigint("size_bytes", { mode: "number" }),
  views_count: integer("views_count").default(0),
  download_count: integer("download_count").default(0),
  has_captions: boolean("has_captions").default(false),
  processing_status:
    processingStatusEnum("processing_status").default("pending"),
});
