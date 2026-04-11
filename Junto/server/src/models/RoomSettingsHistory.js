import { RoomSettingsHistoryRepository } from "../infra/drizzle/repositories/RoomSettingsHistoryRepository.js";

export class RoomSettingsHistory {
  constructor() {
    this.repository = new RoomSettingsHistoryRepository();
  }

  async findById(historyId) {
    return this.repository.findById(historyId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(historyId, data) {
    return this.repository.update(historyId, data);
  }

  async delete(historyId) {
    return this.repository.delete(historyId);
  }
}
