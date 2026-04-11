import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";
import { chats } from "./chats.js";
import { user_profile } from "./user_profile.js";

export const memberRoleEnum = pgEnum("chat_member_role", [
  "admin",
  "moderator",
  "member",
  "guest",
]);

export const chat_members = pgTable("chat_members", {
  member_id: uuid("member_id").primaryKey().defaultRandom(),
  chat_id: uuid("chat_id")
    .references(() => chats.chat_id)
    .notNull(),
  user_id: uuid("user_id")
    .references(() => user_profile.user_id)
    .notNull(),
  role: memberRoleEnum("role").default("member"),
  joined_at: timestamp("joined_at", { withTimezone: true }).defaultNow(),
  left_at: timestamp("left_at", { withTimezone: true }),
  is_muted: boolean("is_muted").default(false),
  notifications_enabled: boolean("notifications_enabled").default(true),
  last_read_at: timestamp("last_read_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
