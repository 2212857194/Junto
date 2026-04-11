import { WorkspacePermissionsRepository } from "../infra/drizzle/repositories/WorkspacePermissionsRepository.js";

export class WorkspacePermission {
  constructor() {
    this.repository = new WorkspacePermissionsRepository();
  }

  async findById(permissionId) {
    return this.repository.findById(permissionId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(permissionId, data) {
    return this.repository.update(permissionId, data);
  }

  async delete(permissionId) {
    return this.repository.delete(permissionId);
  }
}
