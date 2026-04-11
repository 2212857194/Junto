import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";
import { breakout_rooms } from "./breakout_rooms.js";
import { auth_users } from "./auth_users.js";

export const breakout_room_participants = pgTable(
  "breakout_room_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    breakout_room_id: uuid("breakout_room_id")
      .references(() => breakout_rooms.breakout_room_id)
      .notNull(),
    user_id: uuid("user_id")
      .references(() => auth_users.id)
      .notNull(),
    joined_at: timestamp("joined_at", { withTimezone: true }).defaultNow(),
    left_at: timestamp("left_at", { withTimezone: true }),
  }
);
