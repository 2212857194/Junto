import { pgTable, uuid, timestamp, jsonb, text } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  data: jsonb("data"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  expires_at: timestamp("expires_at", { withTimezone: true }),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
