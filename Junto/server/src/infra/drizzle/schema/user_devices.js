import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  inet,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const user_devices = pgTable("user_devices", {
  device_id: uuid("device_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  device_name: text("device_name"),
  user_agent: text("user_agent"),
  ip_address: inet("ip_address"),
  last_login: timestamp("last_login", { withTimezone: true }),
  is_active: boolean("is_active").default(true),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
