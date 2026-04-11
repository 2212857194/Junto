import { pgTable, serial, varchar, uuid, timestamp } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const temp_user_links = pgTable("temp_user_links", {
  id: serial("id").primaryKey(),
  temp_user_id: varchar("temp_user_id", { length: 255 }).notNull(),
  real_user_id: uuid("real_user_id").references(() => auth_users.id),
  linked_at: timestamp("linked_at", { withTimezone: true }).defaultNow(),
});
