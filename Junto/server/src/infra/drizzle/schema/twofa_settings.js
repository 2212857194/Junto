import { pgTable, uuid, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const twofa_settings = pgTable("twofa_settings", {
  twofa_id: uuid("twofa_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .unique(),
  enabled: boolean("enabled").default(false),
  method: text("method"),
  secret: text("secret"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const twofaSettings = twofa_settings;
