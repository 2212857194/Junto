import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const breakout_rooms = pgTable("breakout_rooms", {
  breakout_room_id: uuid("breakout_room_id").primaryKey().defaultRandom(),
  parent_room_id: uuid("parent_room_id")
    .references(() => rooms.room_id)
    .notNull(),
  room_name: text("room_name"),
  room_number: integer("room_number").notNull(),
  duration_minutes: integer("duration_minutes"),
  auto_return_enabled: boolean("auto_return_enabled").default(true),
  allow_switching: boolean("allow_switching").default(false),
  is_active: boolean("is_active").default(true),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  ended_at: timestamp("ended_at", { withTimezone: true }),
  created_by: uuid("created_by").references(() => auth_users.id),
});
