import { db } from "../../index.js";
import { search_history } from "../schema/search_history.js";
import { eq, count, desc } from "drizzle-orm";

export class SearchHistoryRepository {
  async findById(id) {
    const res = await db
      .select()
      .from(search_history)
      .where(eq(search_history.id, id))
      .limit(1);
    return Array.isArray(res) ? res[0] : res;
  }

  async findMany(filter = {}) {
    return db.select().from(search_history).where(filter);
  }

  async findRecentByUser(userId, limit = 5) {
    return db
      .select({
        query: search_history.query,
        searched_at: search_history.searched_at,
        results_count: search_history.results_count,
      })
      .from(search_history)
      .where(eq(search_history.user_id, userId))
      .orderBy(search_history.searched_at, "desc")
      .limit(limit);
  }

  async getPopularSearches(limit = 10, days = 7) {
    const date = new Date();
    date.setDate(date.getDate() - days);

    return (
      db
        .select({ query: search_history.query, count: count() })
        .from(search_history)
        // pass Date object instead of ISO string to avoid driver mapping issues
        .where(search_history.searched_at.gte(date))
        .groupBy(search_history.query)
        .orderBy(desc(count()))
        .limit(limit)
    );
  }

  async create(data) {
    const res = await db.insert(search_history).values(data).returning();
    return Array.isArray(res) ? res[0] : res;
  }

  async update(id, data) {
    const res = await db
      .update(search_history)
      .set(data)
      .where(eq(search_history.id, id))
      .returning();
    return Array.isArray(res) ? res[0] : res;
  }

  async delete(id) {
    const res = await db
      .delete(search_history)
      .where(eq(search_history.id, id))
      .returning();
    return res;
  }

  async deleteByUser(userId) {
    const res = await db
      .delete(search_history)
      .where(eq(search_history.user_id, userId))
      .returning();
    return res;
  }

  async deleteByUserAndQuery(userId, query) {
    const res = await db
      .delete(search_history)
      .where(eq(search_history.user_id, userId))
      .where(eq(search_history.query, query))
      .returning();
    return res;
  }
}

// Export a default instance for compatibility with existing imports
const searchHistoryRepositoryInstance = new SearchHistoryRepository();
export default searchHistoryRepositoryInstance;
