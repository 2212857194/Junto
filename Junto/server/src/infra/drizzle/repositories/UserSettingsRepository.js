import { db } from "../index.js";
import { user_settings } from "../schema/user_settings.js";
import { eq } from "drizzle-orm";

const UserSettingsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(user_settings)
      .where(eq(user_settings.setting_id, id));
    return res[0] || null;
  },

  async findByUserId(userId) {
    const res = await db
      .select()
      .from(user_settings)
      .where(eq(user_settings.user_id, userId))
      .limit(1);
    return res[0] || null;
  },

  async create(data) {
    const res = await db.insert(user_settings).values(data).returning();
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(user_settings)
      .set(data)
      .where(eq(user_settings.setting_id, id))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(user_settings)
      .where(eq(user_settings.setting_id, id))
      .returning();
    return res[0] || null;
  },
};

export default UserSettingsRepository;
