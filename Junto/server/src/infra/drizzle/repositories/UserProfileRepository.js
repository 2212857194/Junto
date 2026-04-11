import { db } from "../index.js";
import { user_profile } from "../schema/user_profile.js";
import { eq, inArray } from "drizzle-orm";

const UserProfileRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(user_profile)
      .where(eq(user_profile.profile_id, id));
    return res[0] || null;
  },

  async findByUserId(userId) {
    const res = await db
      .select()
      .from(user_profile)
      .where(eq(user_profile.user_id, userId))
      .limit(1);
    return res[0] || null;
  },

  async findMany({ where, page = 1, limit = 10 } = {}) {
    const offset = (page - 1) * limit;
    let q = db.select().from(user_profile).limit(limit).offset(offset);
    if (where) {
      for (const [k, v] of Object.entries(where)) {
        q = q.where(eq(user_profile[k], v));
      }
    }
    return q;
  },

  async findByUserIds(userIds = []) {
    if (!userIds || userIds.length === 0) return [];
    const res = await db
      .select()
      .from(user_profile)
      .where(inArray(user_profile.user_id, userIds));
    return res || [];
  },

  async create(data) {
    const res = await db.insert(user_profile).values(data).returning();
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(user_profile)
      .set(data)
      .where(eq(user_profile.profile_id, id))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(user_profile)
      .where(eq(user_profile.profile_id, id))
      .returning();
    return res[0] || null;
  },
};

export default UserProfileRepository;
