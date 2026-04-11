import { db } from "../index.js";
import { user_roles } from "../schema/user_roles.js";
import { eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";

const UserRolesRepository = {
  async assignRoleToUser(userId, roleId) {
    // prevent duplicates
    const existing = await db
      .select()
      .from(user_roles)
      .where(eq(user_roles.user_id, userId), eq(user_roles.role_id, roleId))
      .limit(1);

    if (existing && existing.length > 0) return existing[0];

    const payload = { id: uuidv4(), user_id: userId, role_id: roleId };
    const res = await db.insert(user_roles).values(payload).returning();
    return res[0] || null;
  },

  async removeRoleFromUser(userId, roleId) {
    const res = await db
      .delete(user_roles)
      .where(eq(user_roles.user_id, userId), eq(user_roles.role_id, roleId))
      .returning();
    return res || [];
  },

  async findRolesByUserId(userId) {
    const res = await db
      .select()
      .from(user_roles)
      .where(eq(user_roles.user_id, userId));
    return res || [];
  },

  async findByUserAndRole(userId, roleId) {
    const res = await db
      .select()
      .from(user_roles)
      .where(eq(user_roles.user_id, userId), eq(user_roles.role_id, roleId))
      .limit(1);
    return res[0] || null;
  },
};

export default UserRolesRepository;
