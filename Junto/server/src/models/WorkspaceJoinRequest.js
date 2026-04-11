import { WorkspaceJoinRequestsRepository } from "../infra/drizzle/repositories/WorkspaceJoinRequestsRepository.js";

export class WorkspaceJoinRequest {
  constructor() {
    this.repository = new WorkspaceJoinRequestsRepository();
  }

  async findById(requestId) {
    return this.repository.findById(requestId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(requestId, data) {
    return this.repository.update(requestId, data);
  }

  async delete(requestId) {
    return this.repository.delete(requestId);
  }
}
