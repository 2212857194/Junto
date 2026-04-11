import { RoomRecordingsRepository } from "../infra/drizzle/repositories/RoomRecordingsRepository.js";

export class RoomRecording {
  constructor() {
    this.repository = new RoomRecordingsRepository();
  }

  async findById(recordingId) {
    return this.repository.findById(recordingId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(recordingId, data) {
    return this.repository.update(recordingId, data);
  }

  async delete(recordingId) {
    return this.repository.delete(recordingId);
  }
}
