import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";

export const auth_credentials = pgTable("auth_credentials", {
  credential_id: uuid("credential_id").primaryKey(),
  user_id: uuid("user_id").notNull(),
  password_hash: text("password_hash").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
