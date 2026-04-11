import { db } from "../../index.js";
import { temp_user_links } from "../schema/temp_user_links.js";
import { eq } from "drizzle-orm";

export class TempUserLinksRepository {
  async findById(id) {
    return db
      .select()
      .from(temp_user_links)
      .where(eq(temp_user_links.id, id))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(temp_user_links).where(filter);
  }

  async create(data) {
    return db.insert(temp_user_links).values(data).returning();
  }

  async update(id, data) {
    return db
      .update(temp_user_links)
      .set(data)
      .where(eq(temp_user_links.id, id))
      .returning();
  }

  async delete(id) {
    return db
      .delete(temp_user_links)
      .where(eq(temp_user_links.id, id))
      .returning();
  }
}

// provide a default instance for convenience (many modules import default)
export default new TempUserLinksRepository();
