import { db } from "../../index.js";
import { temp_invited_users } from "../schema/temp_invited_users.js";
import { eq } from "drizzle-orm";

export class TempInvitedUsersRepository {
  async findById(id) {
    return db
      .select()
      .from(temp_invited_users)
      .where(eq(temp_invited_users.id, id))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(temp_invited_users).where(filter);
  }

  async create(data) {
    return db.insert(temp_invited_users).values(data).returning();
  }

  async update(id, data) {
    return db
      .update(temp_invited_users)
      .set(data)
      .where(eq(temp_invited_users.id, id))
      .returning();
  }

  async delete(id) {
    return db
      .delete(temp_invited_users)
      .where(eq(temp_invited_users.id, id))
      .returning();
  }
}
