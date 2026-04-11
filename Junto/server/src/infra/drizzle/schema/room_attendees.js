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

export const room_attendees = pgTable("room_attendees", {
  attendee_id: uuid("attendee_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id")
    .references(() => rooms.room_id)
    .notNull(),
  user_id: uuid("user_id").references(() => auth_users.id),
  display_name: text("display_name"),
  email: text("email"),
  role: text("role").default("attendee"),
  joined_at: timestamp("joined_at", { withTimezone: true }).defaultNow(),
  left_at: timestamp("left_at", { withTimezone: true }),
  duration_seconds: integer("duration_seconds"),
  is_invited: boolean("is_invited").default(false),
  invitation_status: text("invitation_status").default("accepted"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
