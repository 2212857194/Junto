import { SearchHistoryRepository } from "../infra/drizzle/repositories/SearchHistoryRepository.js";

export class SearchHistory {
  constructor() {
    this.repository = new SearchHistoryRepository();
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
