import { UserDevicesRepository } from "../infra/drizzle/repositories/UserDevicesRepository.js";

export class UserDevice {
  constructor() {
    this.repository = new UserDevicesRepository();
  }

  async findById(deviceId) {
    return this.repository.findById(deviceId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(deviceId, data) {
    return this.repository.update(deviceId, data);
  }

  async delete(deviceId) {
    return this.repository.delete(deviceId);
  }
}
