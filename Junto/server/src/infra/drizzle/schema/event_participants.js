import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";
import { user_calendar_events } from "./user_calendar_events.js";
import { auth_users } from "./auth_users.js";

export const invitationStatusEnum = pgEnum("invitation_status", [
  "pending",
  "accepted",
  "declined",
  "tentative",
  "none",
]);

export const event_participants = pgTable("event_participants", {
  participant_id: uuid("participant_id").primaryKey().defaultRandom(),
  event_id: uuid("event_id")
    .references(() => user_calendar_events.event_id)
    .notNull(),
  user_id: uuid("user_id").references(() => auth_users.id),
  guest_email: text("guest_email"),
  participant_role: text("participant_role").default("attendee"),
  invitation_status:
    invitationStatusEnum("invitation_status").default("pending"),
  invitation_sent_at: timestamp("invitation_sent_at", { withTimezone: true }),
  response_at: timestamp("response_at", { withTimezone: true }),
  can_modify_event: boolean("can_modify_event").default(false),
  attended: boolean("attended"),
  join_time: timestamp("join_time", { withTimezone: true }),
  leave_time: timestamp("leave_time", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const eventParticipants = event_participants;
