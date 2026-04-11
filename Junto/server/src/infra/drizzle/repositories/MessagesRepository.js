import { db } from "../index.js";
import { messages } from "../schema/messages.js";
import { eq, gte, count, inArray } from "drizzle-orm";

const MessagesRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(messages)
      .where(eq(messages.message_id, id))
      .limit(1);
    return res[0] || null;
  },

  async findMany({ where, page = 1, limit = 50, orderBy } = {}) {
    const offset = (page - 1) * limit;
    // Safety: require chat_id (or an explicit filter) to avoid returning all messages
    if (
      !where ||
      (!Object.prototype.hasOwnProperty.call(where, "chat_id") &&
        !Object.prototype.hasOwnProperty.call(where, "recipient_id") &&
        !Object.prototype.hasOwnProperty.call(where, "sender_id"))
    ) {
      console.warn(
        "MessagesRepository.findMany called without chat_id/recipient_id/sender_id filter - refusing to return all messages",
      );
      return [];
    }

    let q = db.select().from(messages).limit(limit).offset(offset);

    if (where) {
      for (const [k, v] of Object.entries(where)) {
        // support simple equality and basic operators like { in: [] }
        if (v && typeof v === "object") {
          if (v.in && Array.isArray(v.in)) {
            q = q.where(inArray(messages[k], v.in));
            continue;
          }
          // unknown operator: fall back to equality if possible
          if (v !== null) {
            q = q.where(eq(messages[k], v));
            continue;
          }
        }

        q = q.where(eq(messages[k], v));
      }
    }

    if (orderBy) {
      // minimal support for simple ordering { created_at: 'desc' }
      const key = Object.keys(orderBy)[0];
      const dir = orderBy[key] === "desc" ? "desc" : "asc";
      q = q.orderBy(messages[key], dir);
    }

    return q;
  },

  async countByChatIdsSince(chatIds = [], since) {
    if (!chatIds || chatIds.length === 0) return 0;
    const res = await db
      .select({ count: count() })
      .from(messages)
      .where(inArray(messages.chat_id, chatIds))
      .where(gte(messages.created_at, since))
      .where(eq(messages.is_deleted, false));

    return Number(res[0]?.count || 0);
  },

  async countByRoomAndSender(roomId, senderId) {
    // Backwards-compatible: some callers pass a roomId (legacy). The messages
    // table uses `chat_id` as the relationship. Use chat_id to count messages
    // from a given sender in a chat.
    const res = await db
      .select({ count: messages.message_id })
      .from(messages)
      .where(eq(messages.chat_id, roomId))
      .where(eq(messages.sender_id, senderId));
    if (Array.isArray(res) && res.length > 0) return Number(res[0].count) || 0;
    return 0;
  },

  async findReactionsByRoomAndSender(roomId, senderId) {
    // Legacy name retained. Query reactions by chat_id (modern schema).
    const rows = await db
      .select({ reactions: messages.reactions })
      .from(messages)
      .where(eq(messages.chat_id, roomId))
      .where(eq(messages.sender_id, senderId));
    return (rows || []).map((r) => r.reactions).filter(Boolean);
  },

  async create(data) {
    // Ensure message is linked to a chat (or direct conversation) to prevent global messages
    if (!data || (!data.chat_id && !data.recipient_id)) {
      throw new Error(
        "MessagesRepository.create requires chat_id or recipient_id to associate message with a conversation",
      );
    }
    const res = await db.insert(messages).values(data).returning();
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(messages)
      .set(data)
      .where(eq(messages.message_id, id))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(messages)
      .where(eq(messages.message_id, id))
      .returning();
    return res[0] || null;
  },

  async updateManyByIds(ids = [], data = {}, senderId = null) {
    if (!ids || ids.length === 0) return 0;
    let q = db
      .update(messages)
      .set(data)
      .where(inArray(messages.message_id, ids));
    if (senderId) {
      q = q.where(eq(messages.sender_id, senderId));
    }
    const res = await q.returning();
    return Array.isArray(res) ? res.length : 0;
  },

  // Count unread messages for a specific chat and user.
  // Note: read_by is an array of user_ids who read the message. For portability
  // we fetch candidate rows and compute presence in JS to avoid relying on
  // database-specific array operators.
  async countUnreadByChat(chatId, userId) {
    if (!chatId || !userId) return 0;
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.chat_id, chatId))
      .where(eq(messages.is_deleted, false));

    let cnt = 0;
    for (const r of rows || []) {
      // skip messages sent by the user
      if (r.sender_id === userId) continue;
      const readBy = r.read_by || [];
      if (!Array.isArray(readBy) || !readBy.includes(userId)) cnt++;
    }
    return cnt;
  },
};

export default MessagesRepository;
