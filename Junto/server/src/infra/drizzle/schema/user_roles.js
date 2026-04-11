import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";

export const user_roles = pgTable("user_roles", {
  id: uuid("id").primaryKey(),
  user_id: uuid("user_id").notNull(),
  role_id: uuid("role_id").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
