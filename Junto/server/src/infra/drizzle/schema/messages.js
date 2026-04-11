import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
import { chats } from "./chats.js";
import { user_profile } from "./user_profile.js";

export const messageTypeEnum = pgEnum("message_type", [
  "text",
  "file",
  "announcement",
  "system",
  "public",
]);

export const messages = pgTable("messages", {
  message_id: uuid("message_id").primaryKey().defaultRandom(),
  chat_id: uuid("chat_id")
    .references(() => chats.chat_id)
    .notNull(),
  sender_id: uuid("sender_id").references(() => user_profile.user_id),
  message_text: text("message_text"),
  message_type: messageTypeEnum("message_type").default("text").notNull(),
  reply_to_message_id: uuid("reply_to_message_id").references(
    () => messages.message_id
  ),
  is_pinned: boolean("is_pinned").default(false),
  is_edited: boolean("is_edited").default(false),
  is_deleted: boolean("is_deleted").default(false),
  edited_at: timestamp("edited_at", { withTimezone: true }),
  deleted_at: timestamp("deleted_at", { withTimezone: true }),
  has_attachments: boolean("has_attachments").default(false),
  attachments: jsonb("attachments").default([]),
  mentioned_users: uuid("mentioned_users").array(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  reactions: jsonb("reactions").default([]),
  // array of user_ids who have read this message (per-user read tracking)
  read_by: uuid("read_by").array(),
  is_read: boolean("is_read").default(false),
  read_at: timestamp("read_at", { withTimezone: true }),
});
