import { db } from "../index.js";
import { notifications } from "../schema/notifications.js";
import { eq } from "drizzle-orm";

const NotificationsRepository = {
  async create(data) {
    const res = await db.insert(notifications).values(data).returning();
    return res[0] || null;
  },

  async findById(id) {
    const res = await db
      .select()
      .from(notifications)
      .where(eq(notifications.notification_id, id))
      .limit(1);
    return res[0] || null;
  },

  async update(id, data) {
    const res = await db
      .update(notifications)
      .set(data)
      .where(eq(notifications.notification_id, id))
      .returning();
    return res[0] || null;
  },

  async findUnreadByUser(userId, limit = 20) {
    const res = await db
      .select()
      .from(notifications)
      .where(eq(notifications.user_id, userId))
      .where(eq(notifications.is_read, false))
      .orderBy(notifications.created_at, "desc")
      .limit(limit);
    return res || [];
  },

  async markAsRead(id) {
    const res = await db
      .update(notifications)
      .set({ is_read: true })
      .where(eq(notifications.notification_id, id))
      .returning();
    return res[0] || null;
  },

  async deleteOlderThan(isoDate) {
    const cutoff = new Date(isoDate);
    const res = await db
      .delete(notifications)
      .where(notifications.created_at.lt(cutoff))
      .returning();
    return res || [];
  },
};

export default NotificationsRepository;
