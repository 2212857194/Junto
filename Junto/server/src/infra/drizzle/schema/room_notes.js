import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  integer,
  interval,
  pgEnum,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const noteTypeEnum = pgEnum("note_type", [
  "agenda",
  "key_points",
  "action_items",
  "general",
  "decision",
]);
export const notePriorityEnum = pgEnum("note_priority", [
  "low",
  "medium",
  "high",
  "urgent",
]);

export const room_notes = pgTable("room_notes", {
  note_id: uuid("note_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  note_text: text("note_text").notNull(),
  is_shared: boolean("is_shared").default(false),
  time_in_recording: interval("time_in_recording"),
  timestamp: timestamp("timestamp", { withTimezone: true }).defaultNow(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  note_type: noteTypeEnum("note_type").default("general"),
  ai_generated: boolean("ai_generated").default(false),
  section_order: integer("section_order"),
  assigned_to: uuid("assigned_to").references(() => auth_users.id),
  due_date: timestamp("due_date", { withTimezone: true }),
  priority: notePriorityEnum("priority"),
  is_completed: boolean("is_completed").default(false),
});
