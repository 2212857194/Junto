import { WorkspaceMembersRepository } from "../infra/drizzle/repositories/WorkspaceMembersRepository.js";

export class WorkspaceMember {
  constructor() {
    this.repository = new WorkspaceMembersRepository();
  }

  async findById(memberId) {
    return this.repository.findById(memberId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(memberId, data) {
    return this.repository.update(memberId, data);
  }

  async delete(memberId) {
    return this.repository.delete(memberId);
  }
}
