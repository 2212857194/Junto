import { pgTable, uuid, text, jsonb } from "drizzle-orm/pg-core";

export const chatbot_v_knowledge = pgTable("chatbot_v_knowledge", {
  id: uuid("id").primaryKey().defaultRandom(),
  content: text("content").notNull(),
  metadata: jsonb("metadata"),
  embedding: text("embedding"),
});
