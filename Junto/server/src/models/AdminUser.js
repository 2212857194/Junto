import AdminUsersRepository from "../../infra/drizzle/repositories/AdminUsersRepository.js";

const AdminUser = {
  async findById(adminId) {
    return await AdminUsersRepository.findById(adminId);
  },

  async findMany(options) {
    return await AdminUsersRepository.findMany(options);
  },

  async create(data) {
    return await AdminUsersRepository.create(data);
  },

  async update(adminId, updateData) {
    return await AdminUsersRepository.update(adminId, updateData);
  },

  async delete(adminId) {
    return await AdminUsersRepository.delete(adminId);
  },

  // Business logic helpers
  isAdmin(admin) {
    if (!admin) return false;
    // treat both 'admin' and 'super_admin' as admin roles
    return admin.role === "admin" || admin.role === "super_admin";
  },

  hasPermission(admin, permission) {
    if (!admin || !admin.permissions) return false;
    const perms = admin.permissions;
    if (Array.isArray(perms)) return perms.includes(permission);
    if (typeof perms === "object") return !!perms[permission];
    return false;
  },

  // Access related user data. Accept either an admin object or an admin id
  async getUser(adminOrId) {
    let admin = adminOrId;
    if (typeof adminOrId === "string") {
      admin = await AdminUsersRepository.findById(adminOrId);
    }
    if (!admin) return null;
    if (admin.user) return admin.user;
    // fallback: fetch via repository
    const fresh = await AdminUsersRepository.findById(admin.admin_id);
    return fresh ? fresh.user : null;
  },
};

export default AdminUser;
