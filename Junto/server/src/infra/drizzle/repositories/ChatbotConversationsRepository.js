import { db } from "../index.js";
import { chatbot_conversations } from "../schema/chatbot_conversations.js";
import { eq, desc } from "drizzle-orm";

class ChatbotConversationsRepository {
  async findById(id) {
    const res = await db
      .select()
      .from(chatbot_conversations)
      .where(eq(chatbot_conversations.id, id))
      .limit(1);
    return res[0] || null;
  }

  async findMany(filter = {}) {
    return db.select().from(chatbot_conversations).where(filter);
  }

  async findByUserId(userId, limit = 50) {
    const res = await db
      .select()
      .from(chatbot_conversations)
      .where(eq(chatbot_conversations.user_id, userId))
      .orderBy(desc(chatbot_conversations.created_at))
      .limit(limit);
    return res || [];
  }

  async create(data) {
    const res = await db.insert(chatbot_conversations).values(data).returning();
    return res;
  }

  async update(id, data) {
    const res = await db
      .update(chatbot_conversations)
      .set(data)
      .where(eq(chatbot_conversations.id, id))
      .returning();
    return res;
  }

  async delete(id) {
    const res = await db
      .delete(chatbot_conversations)
      .where(eq(chatbot_conversations.id, id))
      .returning();
    return res;
  }

  async deleteByUserId(userId) {
    const res = await db
      .delete(chatbot_conversations)
      .where(eq(chatbot_conversations.user_id, userId))
      .returning();
    return res;
  }
}

export default new ChatbotConversationsRepository();
