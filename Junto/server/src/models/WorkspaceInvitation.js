import { WorkspaceInvitationsRepository } from "../infra/drizzle/repositories/WorkspaceInvitationsRepository.js";

export class WorkspaceInvitation {
  constructor() {
    this.repository = new WorkspaceInvitationsRepository();
  }

  async findById(invitationId) {
    return this.repository.findById(invitationId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(invitationId, data) {
    return this.repository.update(invitationId, data);
  }

  async delete(invitationId) {
    return this.repository.delete(invitationId);
  }
}
