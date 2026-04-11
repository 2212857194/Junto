import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";
import { rooms } from "./rooms.js";

export const session_feedback = pgTable("session_feedback", {
  session_feedback_id: uuid("session_feedback_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  room_id: uuid("room_id").references(() => rooms.room_id),
  overall_rating: integer("overall_rating").notNull(),
  audio_quality: integer("audio_quality"),
  video_quality: integer("video_quality"),
  feature_rating: jsonb("feature_rating"),
  likes_text: text("likes_text"),
  improvements_text: text("improvements_text"),
  would_recommend: boolean("would_recommend"),
  issues_faced: text("issues_faced").array(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
