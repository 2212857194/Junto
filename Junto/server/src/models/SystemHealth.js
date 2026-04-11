import { SystemHealthRepository } from "../infra/drizzle/repositories/SystemHealthRepository.js";

export class SystemHealth {
  constructor() {
    this.repository = new SystemHealthRepository();
  }

  async findById(metricId) {
    return this.repository.findById(metricId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(metricId, data) {
    return this.repository.update(metricId, data);
  }

  async delete(metricId) {
    return this.repository.delete(metricId);
  }
}
