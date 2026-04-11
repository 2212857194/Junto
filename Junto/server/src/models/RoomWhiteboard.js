import { RoomWhiteboardsRepository } from "../infra/drizzle/repositories/RoomWhiteboardsRepository.js";

export class RoomWhiteboard {
  constructor() {
    this.repository = new RoomWhiteboardsRepository();
  }

  async findById(whiteboardId) {
    return this.repository.findById(whiteboardId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(whiteboardId, data) {
    return this.repository.update(whiteboardId, data);
  }

  async delete(whiteboardId) {
    return this.repository.delete(whiteboardId);
  }
}
