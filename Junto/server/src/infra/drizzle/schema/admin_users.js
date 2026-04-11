import { pgTable, uuid, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const admin_users = pgTable("admin_users", {
  admin_id: uuid("admin_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .notNull()
    .references(() => auth_users.id),
  role: text("role").notNull(),
  permissions: jsonb("permissions").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
