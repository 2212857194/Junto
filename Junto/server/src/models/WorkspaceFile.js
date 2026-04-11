import { WorkspaceFilesRepository } from "../infra/drizzle/repositories/WorkspaceFilesRepository.js";

export class WorkspaceFile {
  constructor() {
    this.repository = new WorkspaceFilesRepository();
  }

  async findById(fileId) {
    return this.repository.findById(fileId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(fileId, data) {
    return this.repository.update(fileId, data);
  }

  async delete(fileId) {
    return this.repository.delete(fileId);
  }
}
