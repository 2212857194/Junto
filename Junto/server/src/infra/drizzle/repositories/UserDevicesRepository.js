import { db } from "../index.js";
import { user_devices } from "../schema/user_devices.js";
import { eq } from "drizzle-orm";

const UserDevicesRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(user_devices)
      .where(eq(user_devices.device_id, id));
    return res[0] || null;
  },

  async findByUserId(userId) {
    const res = await db
      .select()
      .from(user_devices)
      .where(eq(user_devices.user_id, userId));
    return res;
  },

  async create(data) {
    const res = await db.insert(user_devices).values(data).returning();
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(user_devices)
      .set(data)
      .where(eq(user_devices.device_id, id))
      .returning();
    return res[0] || null;
  },

  async delete(id) {
    const res = await db
      .delete(user_devices)
      .where(eq(user_devices.device_id, id))
      .returning();
    return res[0] || null;
  },
};

export default UserDevicesRepository;
