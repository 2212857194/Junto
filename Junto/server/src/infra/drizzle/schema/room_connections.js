import { pgTable, uuid, varchar, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const connectionStatusEnum = pgEnum("connection_status", [
  "connected",
  "disconnected",
  "failed",
  "reconnecting",
]);

export const room_connections = pgTable("room_connections", {
  connection_id: uuid("connection_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id")
    .references(() => rooms.room_id)
    .notNull(),
  user_id: uuid("user_id").references(() => auth_users.id),
  peer_id: varchar("peer_id", { length: 255 }).notNull(),
  socket_id: varchar("socket_id", { length: 255 }).notNull(),
  connected_at: timestamp("connected_at", { withTimezone: true }).defaultNow(),
  disconnected_at: timestamp("disconnected_at", { withTimezone: true }),
  connection_status:
    connectionStatusEnum("connection_status").default("connected"),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
