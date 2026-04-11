import { pgTable, uuid, text, timestamp, boolean } from "drizzle-orm/pg-core";

export const chatbot_knowledge = pgTable("chatbot_knowledge", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: text("category"),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  language: text("language").default("ar"),
  keywords: text("keywords").array(),
  is_active: boolean("is_active").default(true),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
export const chatbotKnowledge = chatbot_knowledge;
