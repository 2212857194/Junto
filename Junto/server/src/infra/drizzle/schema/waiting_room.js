import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  integer,
  pgEnum,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const waitingStatusEnum = pgEnum("waiting_status", [
  "waiting",
  "approved",
  "rejected",
]);

export const waiting_room = pgTable("waiting_room", {
  id: uuid("id").primaryKey().defaultRandom(),
  room_id: uuid("room_id")
    .references(() => rooms.room_id)
    .notNull(),
  user_id: uuid("user_id").references(() => auth_users.id),
  guest_name: text("guest_name"),
  join_requested_at: timestamp("join_requested_at", {
    withTimezone: true,
  }).defaultNow(),
  status: waitingStatusEnum("status").default("waiting"),
  processed_by: uuid("processed_by").references(() => auth_users.id),
  processed_at: timestamp("processed_at", { withTimezone: true }),
  invitation_token: text("invitation_token"),
  request_message: text("request_message"),
  denial_reason: text("denial_reason"),
  is_invited_user: boolean("is_invited_user").default(false),
  guest_session_id: text("guest_session_id"),
  position: integer("position"),
  approved: boolean("approved").default(false),
  rejection_reason: text("rejection_reason"),
  handled_at: timestamp("handled_at", { withTimezone: true }),
});
