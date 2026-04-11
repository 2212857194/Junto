import { db } from "../index.js";
import { systemSettings } from "../schema/system_settings.js";
import { eq } from "drizzle-orm";

const SystemSettingsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.id, id))
      .limit(1);
    return Array.isArray(res) && res.length ? res[0] : null;
  },

  async findMany(filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      return db.select().from(systemSettings);
    }
    return db.select().from(systemSettings).where(filter);
  },

  async create(data) {
    const res = await db.insert(systemSettings).values(data).returning();
    return Array.isArray(res) && res.length ? res[0] : null;
  },

  async update(id, data) {
    const res = await db
      .update(systemSettings)
      .set(data)
      .where(eq(systemSettings.id, id))
      .returning();
    return Array.isArray(res) && res.length ? res[0] : null;
  },

  async delete(id) {
    const res = await db
      .delete(systemSettings)
      .where(eq(systemSettings.id, id))
      .returning();
    return Array.isArray(res) && res.length ? res[0] : null;
  },
};

export default SystemSettingsRepository;
