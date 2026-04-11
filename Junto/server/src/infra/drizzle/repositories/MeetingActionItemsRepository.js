import { db } from "../../index.js";
import { meeting_action_items } from "../schema/meeting_action_items.js";
import { eq } from "drizzle-orm";

export class MeetingActionItemsRepository {
  async findById(itemId) {
    return db
      .select()
      .from(meeting_action_items)
      .where(eq(meeting_action_items.item_id, itemId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(meeting_action_items).where(filter);
  }

  async create(data) {
    return db.insert(meeting_action_items).values(data).returning();
  }

  async update(itemId, data) {
    return db
      .update(meeting_action_items)
      .set(data)
      .where(eq(meeting_action_items.item_id, itemId))
      .returning();
  }

  async delete(itemId) {
    return db
      .delete(meeting_action_items)
      .where(eq(meeting_action_items.item_id, itemId))
      .returning();
  }

  async findByRoom(roomId, { page = 1, limit = 100, where = {} } = {}) {
    const offset = (page - 1) * limit;
    let q = db
      .select()
      .from(meeting_action_items)
      .where(eq(meeting_action_items.room_id, roomId))
      .limit(limit)
      .offset(offset);
    if (where && Object.keys(where).length) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(meeting_action_items[k], v));
      }
    }
    const res = await q;
    return res || [];
  }

  async countByRoom(roomId, where = {}) {
    let q = db
      .select()
      .from(meeting_action_items)
      .where(eq(meeting_action_items.room_id, roomId));
    if (where && Object.keys(where).length) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(meeting_action_items[k], v));
      }
    }
    const res = await q;
    return res.length;
  }
}

export default new MeetingActionItemsRepository();
