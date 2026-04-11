import { TwoFASettingsRepository } from "../infra/drizzle/repositories/TwoFASettingsRepository.js";

export class TwoFASetting {
  constructor() {
    this.repository = new TwoFASettingsRepository();
  }

  async findById(twofaId) {
    return this.repository.findById(twofaId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(twofaId, data) {
    return this.repository.update(twofaId, data);
  }

  async delete(twofaId) {
    return this.repository.delete(twofaId);
  }
}
