import { pgTable, uuid, text, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const invitationStatusEnum = pgEnum("invitation_status", [
  "pending",
  "accepted",
  "declined",
  "expired",
]);
export const invitationRoleEnum = pgEnum("invitation_role", [
  "host",
  "co_host",
  "presenter",
  "participant",
  "guest",
]);

export const room_invitations = pgTable("room_invitations", {
  invitation_id: uuid("invitation_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id")
    .references(() => rooms.room_id)
    .notNull(),
  invited_by: uuid("invited_by")
    .references(() => auth_users.id)
    .notNull(),
  invited_email: text("invited_email").notNull(),
  invitation_token: text("invitation_token").notNull().unique(),
  status: invitationStatusEnum("status").default("pending"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  expires_at: timestamp("expires_at", { withTimezone: true }).defaultNow(),
  used_at: timestamp("used_at", { withTimezone: true }),
  role: invitationRoleEnum("role").default("participant"),
});
