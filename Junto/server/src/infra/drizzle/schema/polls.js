import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";
import { chats } from "./chats.js";

export const resultsModeEnum = pgEnum("results_mode", [
  "realtime",
  "after_close",
  "hidden",
]);

export const polls = pgTable("polls", {
  poll_id: uuid("poll_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  question: text("question").notNull(),
  created_by: uuid("created_by").references(() => auth_users.id),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  show_results_mode: resultsModeEnum("show_results_mode").default("realtime"),
  export_format: text("export_format"),
  total_votes: integer("total_votes").default(0),
  allow_multiple_choice: boolean("allow_multiple_choice").default(false),
  is_quiz_mode: boolean("is_quiz_mode").default(false),
  explanation: text("explanation"),
  chat_id: uuid("chat_id").references(() => chats.chat_id),
  is_anonymous: boolean("is_anonymous").default(false),
});
