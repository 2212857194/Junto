import { pgTable, uuid, text, timestamp, inet } from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const room_access_logs = pgTable("room_access_logs", {
  log_id: uuid("log_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id")
    .references(() => rooms.room_id)
    .notNull(),
  user_id: uuid("user_id").references(() => auth_users.id),
  guest_name: text("guest_name"),
  access_decision: text("access_decision").notNull(),
  denial_reason: text("denial_reason"),
  invitation_token: text("invitation_token"),
  ip_address: inet("ip_address"),
  user_agent: text("user_agent"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const roomAccessLogs = room_access_logs;
