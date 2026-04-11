import { db, pgPool } from "../index.js";
import { chatbot_knowledge } from "../schema/chatbot_knowledge.js";
import { eq } from "drizzle-orm";

class ChatbotKnowledgeRepository {
  async findById(id) {
    const res = await db
      .select()
      .from(chatbot_knowledge)
      .where(eq(chatbot_knowledge.id, id))
      .limit(1);
    return res[0] || null;
  }

  async findMany(filter = {}) {
    return db.select().from(chatbot_knowledge).where(filter);
  }

  async findByKeyword(query, language) {
    const res = await pgPool.query(
      `SELECT id, question, answer, language, category, keywords
       FROM chatbot_knowledge
       WHERE keywords @> $1::text[]
         AND language = $2
         AND is_active = true
       LIMIT 1`,
      [[query], language],
    );

    return res.rows[0] || null;
  }

  async searchByQuestion(query, limit = 3) {
    // Use parameterized PG ILIKE query to avoid relying on a missing helper on the
    // drizzle column object (some build/runtime combos don't expose .ilike)
    const sql = `
      SELECT id, question, answer, language, category
      FROM chatbot_knowledge
      WHERE question ILIKE $1
        AND is_active = true
      LIMIT $2
    `;
    const res = await pgPool.query(sql, [`%${query}%`, limit]);
    return res.rows || [];
  }

  async create(data) {
    const res = await db.insert(chatbot_knowledge).values(data).returning();
    return res[0] || null;
  }

  async update(id, data) {
    const res = await db
      .update(chatbot_knowledge)
      .set(data)
      .where(eq(chatbot_knowledge.id, id))
      .returning();
    return res[0] || null;
  }

  async delete(id) {
    const res = await db
      .delete(chatbot_knowledge)
      .where(eq(chatbot_knowledge.id, id))
      .returning();
    return res[0] || null;
  }

  // Check if there are any active knowledge base entries
  async hasActiveEntries() {
    const res = await pgPool.query(
      `SELECT 1 FROM chatbot_knowledge WHERE is_active = true LIMIT 1`,
    );
    return (res && res.rowCount && res.rowCount > 0) || false;
  }
}

export default new ChatbotKnowledgeRepository();
