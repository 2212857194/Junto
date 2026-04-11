import { db } from "../index.js";
import { chat_members } from "../schema/chat_members.js";
import { eq, and, desc, isNull, not } from "drizzle-orm";

const ChatMembersRepository = {
  async create(data) {
    const res = await db.insert(chat_members).values(data).returning();
    return res[0] || null;
  },

  async findById(memberId) {
    const res = await db
      .select()
      .from(chat_members)
      .where(eq(chat_members.member_id, memberId))
      .limit(1);
    return res[0] || null;
  },

  async findByChat(chatId, { page = 1, limit = 50, active } = {}) {
    const offset = (page - 1) * limit;

    let q = db
      .select()
      .from(chat_members)
      .where(eq(chat_members.chat_id, chatId));

    if (active === true) {
      q = q.where(isNull(chat_members.left_at));
    } else if (active === false) {
      q = q.where(not(isNull(chat_members.left_at)));
    }

    const res = await q
      .orderBy(desc(chat_members.joined_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByUser(userId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(chat_members)
      .where(eq(chat_members.user_id, userId))
      .orderBy(desc(chat_members.joined_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async update(memberId, data) {
    const res = await db
      .update(chat_members)
      .set(data)
      .where(eq(chat_members.member_id, memberId))
      .returning();
    return res[0] || null;
  },

  async delete(memberId) {
    const res = await db
      .delete(chat_members)
      .where(eq(chat_members.member_id, memberId))
      .returning();
    return res[0] || null;
  },
};

export default ChatMembersRepository;
