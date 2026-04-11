import { db } from "../index.js";
import { room_attendees } from "../schema/room_attendees.js";
import { inArray } from "drizzle-orm";

const RoomAttendeesRepository = {
  async findByRoomIds(roomIds = []) {
    if (!roomIds || roomIds.length === 0) return [];
    const res = await db
      .select()
      .from(room_attendees)
      .where(inArray(room_attendees.room_id, roomIds));
    return res || [];
  },
};

export default RoomAttendeesRepository;
