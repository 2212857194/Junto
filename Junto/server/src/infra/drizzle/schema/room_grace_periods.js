import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";

export const room_grace_periods = pgTable("room_grace_periods", {
  id: uuid("id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  user_id: text("user_id").notNull(),
  grace_period_end: timestamp("grace_period_end", {
    withTimezone: true,
  }).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const roomGracePeriods = room_grace_periods;
