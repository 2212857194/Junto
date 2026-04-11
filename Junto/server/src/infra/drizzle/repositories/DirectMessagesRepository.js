import { db } from "../index.js";
import { direct_messages } from "../schema/direct_messages.js";
import { eq, count, inArray } from "drizzle-orm";

class DirectMessagesRepository {
  async findById(messageId) {
    const res = await db
      .select()
      .from(direct_messages)
      .where(eq(direct_messages.message_id, messageId))
      .limit(1);
    return res && res[0];
  }

  // Support signature similar to other repositories: { where, page, limit, orderBy }
  async findMany({ where, page = 1, limit = 50, orderBy } = {}) {
    const offset = (page - 1) * limit;
    let q = db.select().from(direct_messages).limit(limit).offset(offset);

    if (where) {
      for (const [k, v] of Object.entries(where)) {
        if (v && typeof v === "object") {
          if (v.in && Array.isArray(v.in)) {
            q = q.where(inArray(direct_messages[k], v.in));
            continue;
          }
          // unknown operator: fall back to equality if possible
          if (v !== null) {
            q = q.where(eq(direct_messages[k], v));
            continue;
          }
        }

        q = q.where(eq(direct_messages[k], v));
      }
    }

    if (orderBy) {
      const key = Object.keys(orderBy)[0];
      const dir = orderBy[key] === "desc" ? "desc" : "asc";
      q = q.orderBy(direct_messages[key], dir);
    }

    return q;
  }

  async count(filter = {}) {
    let q = db.select({ count: count() }).from(direct_messages);

    if (filter.recipient_id)
      q = q.where(eq(direct_messages.recipient_id, filter.recipient_id));
    if (filter.chat_id) {
      if (Array.isArray(filter.chat_id))
        q = q.where(inArray(direct_messages.chat_id, filter.chat_id));
      else q = q.where(eq(direct_messages.chat_id, filter.chat_id));
    }
    if (typeof filter.is_read !== "undefined")
      q = q.where(eq(direct_messages.is_read, filter.is_read));

    const res = await q;
    return Number(res && res[0] && res[0].count) || 0;
  }

  async create(data) {
    return db.insert(direct_messages).values(data).returning();
  }

  async update(messageId, data) {
    return db
      .update(direct_messages)
      .set(data)
      .where(eq(direct_messages.message_id, messageId))
      .returning();
  }

  async delete(messageId) {
    return db
      .delete(direct_messages)
      .where(eq(direct_messages.message_id, messageId))
      .returning();
  }
}

export default new DirectMessagesRepository();
