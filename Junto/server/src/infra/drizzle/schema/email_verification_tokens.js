import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const email_verification_tokens = pgTable("email_verification_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  email: text("email").notNull(),
  token: text("token").notNull().unique(),
  expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
export const emailVerificationTokens = email_verification_tokens;
