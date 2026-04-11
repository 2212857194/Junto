import { TempUserLinksRepository } from "../infra/drizzle/repositories/TempUserLinksRepository.js";

export class TempUserLink {
  constructor() {
    this.repository = new TempUserLinksRepository();
  }

  async findById(id) {
    return this.repository.findById(id);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(id, data) {
    return this.repository.update(id, data);
  }

  async delete(id) {
    return this.repository.delete(id);
  }
}
