import { db } from "../index.js";
import { polls } from "../schema/polls.js";

const PollsRepository = {
  async create(data) {
    const res = await db.insert(polls).values(data).returning();
    return res && res[0];
  },

  async findById(pollId) {
    const res = await db
      .select()
      .from(polls)
      .where(eq(polls.poll_id, pollId))
      .limit(1);
    return res && res[0];
  },
};

export default PollsRepository;
