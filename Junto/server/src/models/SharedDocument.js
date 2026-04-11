import { SharedDocumentsRepository } from "../infra/drizzle/repositories/SharedDocumentsRepository.js";

export class SharedDocument {
  constructor() {
    this.repository = new SharedDocumentsRepository();
  }

  async findById(documentId) {
    return this.repository.findById(documentId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(documentId, data) {
    return this.repository.update(documentId, data);
  }

  async delete(documentId) {
    return this.repository.delete(documentId);
  }
}
