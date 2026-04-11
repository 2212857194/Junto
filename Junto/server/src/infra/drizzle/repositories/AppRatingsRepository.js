import { db } from "../index.js";
import { app_ratings } from "../schema/app_ratings.js";
import { eq, and, desc, gte, lte, like, inArray } from "drizzle-orm";

const AppRatingsRepository = {
  async create(data) {
    const res = await db.insert(app_ratings).values(data).returning();
    return res[0] || null;
  },

  async findById(ratingId) {
    const res = await db
      .select()
      .from(app_ratings)
      .where(eq(app_ratings.rating_id, ratingId))
      .limit(1);
    return res[0] || null;
  },

  async findByUser(userId, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(app_ratings)
      .where(eq(app_ratings.user_id, userId))
      .orderBy(desc(app_ratings.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByRatingValue(minRating, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(app_ratings)
      .where(gte(app_ratings.rating_value, minRating))
      .orderBy(desc(app_ratings.rating_value), desc(app_ratings.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findFeatured({ page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(app_ratings)
      .where(
        and(
          eq(app_ratings.is_featured, true),
          eq(app_ratings.is_approved, true)
        )
      )
      .orderBy(desc(app_ratings.rating_value), desc(app_ratings.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async update(ratingId, data) {
    const res = await db
      .update(app_ratings)
      .set({ ...data, updated_at: new Date() })
      .where(eq(app_ratings.rating_id, ratingId))
      .returning();
    return res[0] || null;
  },

  async delete(ratingId) {
    const res = await db
      .delete(app_ratings)
      .where(eq(app_ratings.rating_id, ratingId))
      .returning();
    return res[0] || null;
  },

  async getAverageRating() {
    const res = await db
      .select({
        avg_rating: avg(app_ratings.rating_value),
        total_ratings: count(app_ratings.rating_id),
        five_star: count(app_ratings.rating_id),
        four_star: count(app_ratings.rating_id),
        three_star: count(app_ratings.rating_id),
        two_star: count(app_ratings.rating_id),
        one_star: count(app_ratings.rating_id),
      })
      .from(app_ratings)
      .where(eq(app_ratings.is_approved, true));
    return res[0] || null;
  },

  async incrementHelpfulCount(ratingId) {
    const rating = await this.findById(ratingId);
    if (!rating) return null;

    const res = await db
      .update(app_ratings)
      .set({ helpful_count: (rating.helpful_count || 0) + 1 })
      .where(eq(app_ratings.rating_id, ratingId))
      .returning();
    return res[0] || null;
  },

  async searchRatings(searchTerm, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(app_ratings)
      .where(
        or(
          like(app_ratings.review_title, `%${searchTerm}%`),
          like(app_ratings.review_text, `%${searchTerm}%`)
        )
      )
      .orderBy(desc(app_ratings.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },
};

export default AppRatingsRepository;
