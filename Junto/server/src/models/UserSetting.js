import { UserSettingsRepository } from "../infra/drizzle/repositories/UserSettingsRepository.js";

export class UserSetting {
  constructor() {
    this.repository = new UserSettingsRepository();
  }

  async findById(settingId) {
    return this.repository.findById(settingId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(settingId, data) {
    return this.repository.update(settingId, data);
  }

  async delete(settingId) {
    return this.repository.delete(settingId);
  }
}
