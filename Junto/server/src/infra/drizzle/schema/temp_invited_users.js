import { pgTable, varchar, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { room_invitations } from "./room_invitations.js";
import { rooms } from "./rooms.js";

export const temp_invited_users = pgTable("temp_invited_users", {
  id: varchar("id", { length: 255 }).primaryKey(),
  email: varchar("email", { length: 255 }).notNull(),
  name: varchar("name", { length: 255 }),
  invitation_id: uuid("invitation_id").references(
    () => room_invitations.invitation_id
  ),
  room_id: uuid("room_id").references(() => rooms.room_id),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
});
