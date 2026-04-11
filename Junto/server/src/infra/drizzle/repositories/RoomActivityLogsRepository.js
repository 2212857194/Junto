import { db } from "../index.js";
import { room_activity_logs } from "../schema/room_activity_logs.js";

const RoomActivityLogsRepository = {
  async create(entry) {
    const res = await db.insert(room_activity_logs).values(entry).returning();
    return res[0] || null;
  },
};

export default RoomActivityLogsRepository;
