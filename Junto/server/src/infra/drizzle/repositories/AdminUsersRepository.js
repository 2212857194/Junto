import { db } from "../index.js";
import { admin_users } from "../schema/admin_users.js";
import AuthUsersRepository from "./AuthUsersRepository.js";
import { eq, desc } from "drizzle-orm";

const AdminUsersRepository = {
  async findById(adminId) {
    const res = await db
      .select()
      .from(admin_users)
      .where(eq(admin_users.admin_id, adminId))
      .limit(1);
    const admin = res[0] || null;
    if (!admin) return null;
    admin.user = await AuthUsersRepository.findById(admin.user_id);
    return admin;
  },

  async findMany({ page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(admin_users)
      .orderBy(desc(admin_users.created_at))
      .limit(limit)
      .offset(offset);

    const admins = await Promise.all(
      res.map(async (a) => ({
        ...a,
        user: await AuthUsersRepository.findById(a.user_id),
      }))
    );
    return admins;
  },

  async create(data) {
    const res = await db.insert(admin_users).values(data).returning();
    const admin = res[0] || null;
    if (!admin) return null;
    admin.user = await AuthUsersRepository.findById(admin.user_id);
    return admin;
  },

  async update(adminId, data) {
    const res = await db
      .update(admin_users)
      .set({ ...data, updated_at: new Date() })
      .where(eq(admin_users.admin_id, adminId))
      .returning();
    const admin = res[0] || null;
    if (!admin) return null;
    admin.user = await AuthUsersRepository.findById(admin.user_id);
    return admin;
  },

  async delete(adminId) {
    const res = await db
      .delete(admin_users)
      .where(eq(admin_users.admin_id, adminId))
      .returning();
    return res[0] || null;
  },

  async findByUserId(userId) {
    const res = await db
      .select()
      .from(admin_users)
      .where(eq(admin_users.user_id, userId));

    const admins = await Promise.all(
      res.map(async (a) => ({
        ...a,
        user: await AuthUsersRepository.findById(a.user_id),
      }))
    );
    return admins;
  },
};

export default AdminUsersRepository;
