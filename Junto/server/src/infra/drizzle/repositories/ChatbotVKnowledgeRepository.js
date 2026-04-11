import { db, pgPool } from "../index.js";
import { chatbot_v_knowledge } from "../schema/chatbot_v_knowledge.js";
import { eq } from "drizzle-orm";

class ChatbotVKnowledgeRepository {
  async findById(id) {
    const res = await db
      .select()
      .from(chatbot_v_knowledge)
      .where(eq(chatbot_v_knowledge.id, id))
      .limit(1);
    return res[0] || null;
  }

  async findMany(filter = {}) {
    return db.select().from(chatbot_v_knowledge).where(filter);
  }

  async findPendingEmbeddings(limit = 50) {
    const res = await db
      .select()
      .from(chatbot_v_knowledge)
      .where(eq(chatbot_v_knowledge.embedding, null))
      .limit(limit);
    return res || [];
  }

  async create(data) {
    const res = await db.insert(chatbot_v_knowledge).values(data).returning();
    return res[0] || null;
  }

  async update(id, data) {
    const res = await db
      .update(chatbot_v_knowledge)
      .set(data)
      .where(eq(chatbot_v_knowledge.id, id))
      .returning();
    return res[0] || null;
  }

  async delete(id) {
    const res = await db
      .delete(chatbot_v_knowledge)
      .where(eq(chatbot_v_knowledge.id, id))
      .returning();
    return res[0] || null;
  }

  /**
   * Call the DB RPC function `match_knowledge` to perform vector similarity search.
   * Uses the raw PG pool because the RPC is defined at the DB level.
   */
  async matchKnowledge(queryEmbedding, matchThreshold = 0.45, matchCount = 3) {
    if (!Array.isArray(queryEmbedding)) return [];

    const res = await pgPool.query(
      "SELECT * FROM match_knowledge($1::double precision[], $2::double precision, $3::int)",
      [queryEmbedding, matchThreshold, matchCount]
    );

    return res.rows || [];
  }
}

export default new ChatbotVKnowledgeRepository();
