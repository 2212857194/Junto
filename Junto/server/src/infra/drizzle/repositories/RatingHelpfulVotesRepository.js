import { db } from "../../index.js";
import { ratingHelpfulVotes } from "../schema/rating_helpful_votes.js";

export class RatingHelpfulVotesRepository {
  async findById(voteId) {
    return db
      .select()
      .from(ratingHelpfulVotes)
      .where(eq(ratingHelpfulVotes.vote_id, voteId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(ratingHelpfulVotes).where(filter);
  }

  async create(data) {
    return db.insert(ratingHelpfulVotes).values(data).returning();
  }

  async update(voteId, data) {
    return db
      .update(ratingHelpfulVotes)
      .set(data)
      .where(eq(ratingHelpfulVotes.vote_id, voteId))
      .returning();
  }

  async delete(voteId) {
    return db
      .delete(ratingHelpfulVotes)
      .where(eq(ratingHelpfulVotes.vote_id, voteId))
      .returning();
  }
}
