import { UserProfileRepository } from "../infra/drizzle/repositories/UserProfileRepository.js";

export class UserProfile {
  constructor() {
    this.repository = new UserProfileRepository();
  }

  async findById(profileId) {
    return this.repository.findById(profileId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(profileId, data) {
    return this.repository.update(profileId, data);
  }

  async delete(profileId) {
    return this.repository.delete(profileId);
  }
}
