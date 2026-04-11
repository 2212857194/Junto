import { WorkspaceActivityLogRepository } from "../infra/drizzle/repositories/WorkspaceActivityLogRepository.js";

export class WorkspaceActivityLog {
  constructor() {
    this.repository = new WorkspaceActivityLogRepository();
  }

  async findById(activityId) {
    return this.repository.findById(activityId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(activityId, data) {
    return this.repository.update(activityId, data);
  }

  async delete(activityId) {
    return this.repository.delete(activityId);
  }
}
