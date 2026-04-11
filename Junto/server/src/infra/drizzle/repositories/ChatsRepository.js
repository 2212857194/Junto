import { db } from "../index.js";
import { chats } from "../schema/chats.js";
import { eq } from "drizzle-orm";

class ChatsRepository {
  async findById(chatId) {
    const res = await db
      .select()
      .from(chats)
      .where(eq(chats.chat_id, chatId))
      .limit(1);
    return Array.isArray(res) ? res[0] || null : res || null;
  }

  // Accepts signature similar to other repositories: { where, page, limit, orderBy }
  async findMany({ where, page = 1, limit = 50, orderBy } = {}) {
    const offset = (page - 1) * limit;
    let q = db.select().from(chats).limit(limit).offset(offset);

    if (where) {
      for (const [k, v] of Object.entries(where)) {
        // simple equality support: { colName: value }
        if (typeof v !== "object" || v === null) {
          q = q.where(eq(chats[k], v));
        } else {
          // support minimal operators like { in: [] } or { contains: val }
          if (v.in && Array.isArray(v.in)) {
            const { inArray } = await import("drizzle-orm");
            q = q.where(inArray(chats[k], v.in));
          } else if (v.contains) {
            // fallback to LIKE for contains on text columns
            q = q.where(eq(chats[k], v.contains));
          } else {
            // unknown operator - attempt equality (best-effort)
            q = q.where(eq(chats[k], v));
          }
        }
      }
    }

    if (orderBy) {
      const key = Object.keys(orderBy)[0];
      const dir = orderBy[key] === "desc" ? "desc" : "asc";
      q = q.orderBy(chats[key], dir);
    }

    return q;
  }

  async findByIdentifier(identifier) {
    const res = await db
      .select()
      .from(chats)
      .where(eq(chats.chat_identifier, identifier))
      .limit(1);
    if (Array.isArray(res)) return res[0] || null;
    return res || null;
  }

  async create(data) {
    return db.insert(chats).values(data).returning();
  }

  async update(chatId, data) {
    return db
      .update(chats)
      .set(data)
      .where(eq(chats.chat_id, chatId))
      .returning();
  }

  async delete(chatId) {
    return db.delete(chats).where(eq(chats.chat_id, chatId)).returning();
  }
}

export default new ChatsRepository();
