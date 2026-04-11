import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const meeting_transcripts = pgTable("meeting_transcripts", {
  transcript_id: uuid("transcript_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  speaker_name: varchar("speaker_name", { length: 255 }),
  text: text("text").notNull(),
  language: varchar("language", { length: 10 }).default("ar"),
  start_time: timestamp("start_time", { withTimezone: true }),
  end_time: timestamp("end_time", { withTimezone: true }),
  confidence: doublePrecision("confidence"),
  is_final: boolean("is_final").default(false),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  is_private: boolean("is_private").default(false),
});
