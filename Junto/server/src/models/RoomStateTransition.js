import { RoomStateTransitionsRepository } from "../infra/drizzle/repositories/RoomStateTransitionsRepository.js";

export class RoomStateTransition {
  constructor() {
    this.repository = new RoomStateTransitionsRepository();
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
