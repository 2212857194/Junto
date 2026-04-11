import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";
import { user_profile } from "./user_profile.js";

export const chatTypeEnum = pgEnum("chat_type", [
  "direct",
  "group",
  "room",
  "workspace",
]);

export const chats = pgTable("chats", {
  chat_id: uuid("chat_id").primaryKey().defaultRandom(),
  chat_type: chatTypeEnum("chat_type").notNull(),
  name: text("name").notNull(),
  created_by: uuid("created_by").references(() => user_profile.user_id),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }),
  is_archived: boolean("is_archived").default(false),
  chat_identifier: text("chat_identifier").unique(),
});
