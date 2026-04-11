import { db } from "../../index.js";
import { poll_options } from "../schema/poll_options.js";

export class PollOptionsRepository {
  async findById(optionId) {
    return db
      .select()
      .from(poll_options)
      .where(eq(poll_options.option_id, optionId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(poll_options).where(filter);
  }

  async create(data) {
    return db.insert(poll_options).values(data).returning();
  }

  async update(optionId, data) {
    return db
      .update(poll_options)
      .set(data)
      .where(eq(poll_options.option_id, optionId))
      .returning();
  }

  async delete(optionId) {
    return db
      .delete(poll_options)
      .where(eq(poll_options.option_id, optionId))
      .returning();
  }
}
