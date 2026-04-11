import { WorkspaceStatsRepository } from "../infra/drizzle/repositories/WorkspaceStatsRepository.js";

export class WorkspaceStat {
  constructor() {
    this.repository = new WorkspaceStatsRepository();
  }

  async findById(statId) {
    return this.repository.findById(statId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(statId, data) {
    return this.repository.update(statId, data);
  }

  async delete(statId) {
    return this.repository.delete(statId);
  }
}
