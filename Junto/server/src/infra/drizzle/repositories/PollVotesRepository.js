import { db } from "../../index.js";
import { pollVotes } from "../schema/poll_votes.js";

export class PollVotesRepository {
  async findById(voteId) {
    return db
      .select()
      .from(pollVotes)
      .where(eq(pollVotes.vote_id, voteId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(pollVotes).where(filter);
  }

  async create(data) {
    return db.insert(pollVotes).values(data).returning();
  }

  async update(voteId, data) {
    return db
      .update(pollVotes)
      .set(data)
      .where(eq(pollVotes.vote_id, voteId))
      .returning();
  }

  async delete(voteId) {
    return db
      .delete(pollVotes)
      .where(eq(pollVotes.vote_id, voteId))
      .returning();
  }
}
