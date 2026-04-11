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

export const notificationTypeEnum = pgEnum("notification_type", [
  "info",
  "success",
  "warning",
  "error",
  "invitation",
  "reminder",
]);
export const entityTypeEnum = pgEnum("entity_type", [
  "room",
  "workspace",
  "user",
  "file",
  "message",
]);

export const notifications = pgTable("notifications", {
  notification_id: uuid("notification_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  type: notificationTypeEnum("type").default("info"),
  related_entity_type: entityTypeEnum("related_entity_type"),
  related_entity_id: uuid("related_entity_id"),
  is_read: boolean("is_read").default(false),
  action_url: varchar("action_url", { length: 500 }),
  scheduled_for: timestamp("scheduled_for", { withTimezone: true }),
  sent_at: timestamp("sent_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
