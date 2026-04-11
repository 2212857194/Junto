import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";
import { chats } from "./chats.js";

export const direct_messages = pgTable("direct_messages", {
  message_id: uuid("message_id").primaryKey().defaultRandom(),
  sender_id: uuid("sender_id")
    .references(() => auth_users.id)
    .notNull(),
  recipient_id: uuid("recipient_id")
    .references(() => auth_users.id)
    .notNull(),
  message_text: text("message_text").notNull(),
  is_read: boolean("is_read").default(false),
  read_at: timestamp("read_at", { withTimezone: true }),
  has_attachments: boolean("has_attachments").default(false),
  attachments: jsonb("attachments"),
  // reactions stored as array of objects: { emoji, user_id, created_at }
  reactions: jsonb("reactions").default([]),
  // support replies and edits for parity with workspace messages
  reply_to_message_id: uuid("reply_to_message_id").references(
    () => direct_messages.message_id,
  ),
  is_edited: boolean("is_edited").default(false),
  edited_at: timestamp("edited_at", { withTimezone: true }),
  is_pinned: boolean("is_pinned").default(false),
  pinned_at: timestamp("pinned_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  is_deleted: boolean("is_deleted").default(false),
  chat_id: uuid("chat_id")
    .references(() => chats.chat_id)
    .notNull(),
});
