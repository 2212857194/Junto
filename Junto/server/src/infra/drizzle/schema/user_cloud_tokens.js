import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const cloudServiceEnum = pgEnum("cloud_service_type", [
  "google-drive",
  "onedrive",
  "dropbox",
]);

export const user_cloud_tokens = pgTable("user_cloud_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  service: cloudServiceEnum("service").notNull(),
  access_token: text("access_token").notNull(),
  refresh_token: text("refresh_token"),
  expires_at: timestamp("expires_at", { withTimezone: true }),
  account_id: text("account_id"),
  metadata: jsonb("metadata").default({}),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
