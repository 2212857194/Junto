import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  inet,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const audit_logs = pgTable("audit_logs", {
  log_id: uuid("log_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  action_type: text("action_type").notNull(),
  resource_type: text("resource_type"),
  resource_id: uuid("resource_id"),
  action_details: jsonb("action_details"),
  ip_address: inet("ip_address"),
  user_agent: text("user_agent"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
