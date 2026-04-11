import { pgTable, varchar, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { room_invitations } from "./room_invitations.js";

export const invitation_sessions = pgTable("invitation_sessions", {
  session_id: varchar("session_id", { length: 255 }).primaryKey(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  invitation_id: uuid("invitation_id").references(
    () => room_invitations.invitation_id
  ),
  invited_email: varchar("invited_email", { length: 255 }).notNull(),
  temp_user_id: varchar("temp_user_id", { length: 255 }),
  expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const invitationSessions = invitation_sessions;
