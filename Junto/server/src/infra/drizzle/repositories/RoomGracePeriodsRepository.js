import { db } from "../../index.js";
import { roomGracePeriods } from "../schema/room_grace_periods.js";

export class RoomGracePeriodsRepository {
  async findById(id) {
    return db
      .select()
      .from(roomGracePeriods)
      .where(eq(roomGracePeriods.id, id))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(roomGracePeriods).where(filter);
  }

  async create(data) {
    return db.insert(roomGracePeriods).values(data).returning();
  }

  async update(id, data) {
    return db
      .update(roomGracePeriods)
      .set(data)
      .where(eq(roomGracePeriods.id, id))
      .returning();
  }

  async delete(id) {
    return db
      .delete(roomGracePeriods)
      .where(eq(roomGracePeriods.id, id))
      .returning();
  }
}
