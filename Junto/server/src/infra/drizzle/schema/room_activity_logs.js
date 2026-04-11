import { pgTable, uuid, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const room_activity_logs = pgTable("room_activity_logs", {
  log_id: uuid("log_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id")
    .references(() => rooms.room_id)
    .notNull(),
  user_id: uuid("user_id").references(() => auth_users.id),
  activity_type: text("activity_type").notNull(),
  activity_details: jsonb("activity_details"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
