import { pgTable, uuid, text, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const sourceEnum = pgEnum("chatbot_source", [
  "knowledge_base",
  "ai_model",
]);

export const chatbot_conversations = pgTable("chatbot_conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  user_message: text("user_message").notNull(),
  bot_response: text("bot_response").notNull(),
  source: sourceEnum("source"),
  topic: text("topic"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
export const chatbotConversations = chatbot_conversations;
