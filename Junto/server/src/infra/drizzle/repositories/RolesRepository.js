import { db } from "../index.js";
import { roles } from "../schema/roles.js";
import { user_roles } from "../schema/user_roles.js";
import AuthUsersRepository from "./AuthUsersRepository.js";
import { eq, desc, like, count } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";

const RolesRepository = {
  async findById(roleId) {
    const res = await db
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1);
    return res[0] || null;
  },

  async findByName(name) {
    const res = await db
      .select()
      .from(roles)
      .where(eq(roles.name, name))
      .limit(1);
    return res[0] || null;
  },

  async findMany({ search = null, page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    let q = db.select().from(roles);
    if (search && search.length >= 2) {
      q = q.where(like(roles.name, `%${search}%`));
    }
    q = q.orderBy(desc(roles.created_at)).limit(limit).offset(offset);
    const res = await q;
    return res || [];
  },

  async countAll({ search = null } = {}) {
    let q = db.select({ total: count() }).from(roles);
    if (search && search.length >= 2)
      q = q.where(like(roles.name, `%${search}%`));
    const res = await q;
    return (res && res[0] && Number(res[0].total)) || 0;
  },

  async create(data) {
    const payload = { ...data };
    if (!payload.id) payload.id = uuidv4();
    const res = await db.insert(roles).values(payload).returning();
    return res[0] || null;
  },

  async update(roleId, data) {
    const res = await db
      .update(roles)
      .set({ ...data, updated_at: new Date() })
      .where(eq(roles.id, roleId))
      .returning();
    return res[0] || null;
  },

  async delete(roleId) {
    const res = await db.delete(roles).where(eq(roles.id, roleId)).returning();
    return res[0] || null;
  },

  async listUsers(roleId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    // find user_ids from user_roles
    const rows = await db
      .select()
      .from(user_roles)
      .where(eq(user_roles.role_id, roleId))
      .limit(limit)
      .offset(offset);

    const users = await Promise.all(
      rows.map(async (r) => {
        const u = await AuthUsersRepository.findById(r.user_id);
        return u;
      })
    );

    return users.filter(Boolean);
  },
};

export default RolesRepository;
