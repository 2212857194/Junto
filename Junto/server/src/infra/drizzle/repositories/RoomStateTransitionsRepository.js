import { db } from "../../index.js";
import { roomStateTransitions } from "../schema/room_state_transitions.js";

export class RoomStateTransitionsRepository {
  async findById(id) {
    return db
      .select()
      .from(roomStateTransitions)
      .where(eq(roomStateTransitions.id, id))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(roomStateTransitions).where(filter);
  }

  async create(data) {
    return db.insert(roomStateTransitions).values(data).returning();
  }

  async update(id, data) {
    return db
      .update(roomStateTransitions)
      .set(data)
      .where(eq(roomStateTransitions.id, id))
      .returning();
  }

  async delete(id) {
    return db
      .delete(roomStateTransitions)
      .where(eq(roomStateTransitions.id, id))
      .returning();
  }
}
