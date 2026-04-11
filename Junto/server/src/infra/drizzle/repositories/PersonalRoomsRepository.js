import { db } from "../index.js";
import { personal_rooms } from "../schema/personal_rooms.js";
import { eq } from "drizzle-orm";

const PersonalRoomsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(personal_rooms)
      .where(eq(personal_rooms.id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByRoomSlug(roomSlug) {
    const res = await db
      .select()
      .from(personal_rooms)
      .where(eq(personal_rooms.room_slug, roomSlug))
      .limit(1);
    return res[0] || null;
  },

  async findMany({ where, page = 1, limit = 10 } = {}) {
    const offset = (page - 1) * limit;
    let q = db.select().from(personal_rooms).limit(limit).offset(offset);
    if (where) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(personal_rooms[k], v));
      }
    }
    return q;
  },

  async create(data) {
    const res = await db.insert(personal_rooms).values(data).returning();
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(personal_rooms)
      .set(data)
      .where(eq(personal_rooms.id, id))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(personal_rooms)
      .where(eq(personal_rooms.id, id))
      .returning();
    return res[0] || null;
  },
};

export default PersonalRoomsRepository;
