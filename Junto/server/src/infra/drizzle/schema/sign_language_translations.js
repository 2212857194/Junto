import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  varchar,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";

export const sign_language_translations = pgTable(
  "sign_language_translations",
  {
    sign_id: uuid("sign_id").primaryKey().defaultRandom(),
    room_id: uuid("room_id").references(() => rooms.room_id),
    text_content: text("text_content").notNull(),
    sign_language: varchar("sign_language", { length: 20 }).default("arabic"),
    avatar_animation_url: text("avatar_animation_url"),
    video_url: text("video_url"),
    duration_seconds: integer("duration_seconds"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  }
);
