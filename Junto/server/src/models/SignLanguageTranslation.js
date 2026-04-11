import { SignLanguageTranslationsRepository } from "../infra/drizzle/repositories/SignLanguageTranslationsRepository.js";

export class SignLanguageTranslation {
  constructor() {
    this.repository = new SignLanguageTranslationsRepository();
  }

  async findById(signId) {
    return this.repository.findById(signId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(signId, data) {
    return this.repository.update(signId, data);
  }

  async delete(signId) {
    return this.repository.delete(signId);
  }
}
