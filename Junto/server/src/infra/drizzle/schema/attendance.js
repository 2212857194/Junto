import {
  pgTable,
  uuid,
  timestamp,
  integer,
  text,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const attendance = pgTable("attendance", {
  attendance_id: uuid("attendance_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  join_time: timestamp("join_time", { withTimezone: true }).defaultNow(),
  leave_time: timestamp("leave_time", { withTimezone: true }),
  total_duration: integer("total_duration"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  join_duration: integer("join_duration"),
  attention_score: doublePrecision("attention_score"),
  camera_on_duration: integer("camera_on_duration"),
  participation_level: text("participation_level"),
  questions_asked: integer("questions_asked").default(0),
  messages_sent: integer("messages_sent").default(0),
  user_name: text("user_name"),
  user_email: text("user_email"),
  user_type: text("user_type"),
});
