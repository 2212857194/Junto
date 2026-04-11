import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const syncDirectionEnum = pgEnum("sync_direction", [
  "both",
  "to_calendar",
  "from_calendar",
]);

export const calendar_integrations = pgTable("calendar_integrations", {
  integration_id: uuid("integration_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  provider: varchar("provider", { length: 50 }).notNull(),
  access_token: text("access_token"),
  refresh_token: text("refresh_token"),
  token_expires_at: timestamp("token_expires_at", { withTimezone: true }),
  is_active: boolean("is_active").default(true),
  sync_enabled: boolean("sync_enabled").default(true),
  sync_direction: syncDirectionEnum("sync_direction").default("both"),
  last_sync_at: timestamp("last_sync_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
