import { RoomParticipantsRepository } from "../infra/drizzle/repositories/RoomParticipantsRepository.js";

export class RoomParticipant {
  constructor() {
    this.repository = new RoomParticipantsRepository();
  }

  async findById(participantId) {
    return this.repository.findById(participantId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(participantId, data) {
    return this.repository.update(participantId, data);
  }

  async delete(participantId) {
    return this.repository.delete(participantId);
  }
}
