import { SessionFeedbackRepository } from "../infra/drizzle/repositories/SessionFeedbackRepository.js";

export class SessionFeedback {
  constructor() {
    this.repository = new SessionFeedbackRepository();
  }

  async findById(sessionFeedbackId) {
    return this.repository.findById(sessionFeedbackId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(sessionFeedbackId, data) {
    return this.repository.update(sessionFeedbackId, data);
  }

  async delete(sessionFeedbackId) {
    return this.repository.delete(sessionFeedbackId);
  }
}
