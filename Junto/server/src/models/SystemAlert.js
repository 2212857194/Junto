import { SystemAlertsRepository } from "../infra/drizzle/repositories/SystemAlertsRepository.js";

export class SystemAlert {
  constructor() {
    this.repository = new SystemAlertsRepository();
  }

  async findById(alertId) {
    return this.repository.findById(alertId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(alertId, data) {
    return this.repository.update(alertId, data);
  }

  async delete(alertId) {
    return this.repository.delete(alertId);
  }
}
