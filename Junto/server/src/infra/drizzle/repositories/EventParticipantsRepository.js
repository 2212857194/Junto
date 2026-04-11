import { db } from "../index.js";
import { event_participants } from "../schema/event_participants.js";
import { eq } from "drizzle-orm";

class EventParticipantsRepository {
  async findById(participantId) {
    return db
      .select()
      .from(event_participants)
      .where(eq(event_participants.participant_id, participantId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(eventParticipants).where(filter);
  }

  async create(data) {
    return db.insert(eventParticipants).values(data).returning();
  }

  async update(participantId, data) {
    return db
      .update(eventParticipants)
      .set(data)
      .where(eq(eventParticipants.participant_id, participantId))
      .returning();
  }

  async delete(participantId) {
    return db
      .delete(eventParticipants)
      .where(eq(eventParticipants.participant_id, participantId))
      .returning();
  }
}

export default new EventParticipantsRepository();
