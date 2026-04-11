import { UserCalendarEventsRepository } from "../infra/drizzle/repositories/UserCalendarEventsRepository.js";

export class UserCalendarEvent {
  constructor() {
    this.repository = new UserCalendarEventsRepository();
  }

  async findById(eventId) {
    return this.repository.findById(eventId);
  }

  async findMany(filter = {}) {
    return this.repository.findMany(filter);
  }

  async create(data) {
    return this.repository.create(data);
  }

  async update(eventId, data) {
    return this.repository.update(eventId, data);
  }

  async delete(eventId) {
    return this.repository.delete(eventId);
  }
}
