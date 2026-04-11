import { db } from "../index.js";
import { auth_users } from "../schema/auth_users.js";
import { eq, and, desc, like, gte, lte, isNull, not } from "drizzle-orm";
import { count } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";

const AuthUsersRepository = {
  async findById(userId) {
    const res = await db
      .select()
      .from(auth_users)
      .where(eq(auth_users.id, userId))
      .limit(1);
    return res[0] || null;
  },

  async findByEmail(email) {
    const res = await db
      .select()
      .from(auth_users)
      .where(eq(auth_users.email, email))
      .limit(1);
    return res[0] || null;
  },

  async create(data) {
    // Ensure a UUID primary key is present (schema does not set a DB default)
    const payload = { ...data };
    if (!payload.id) payload.id = uuidv4();

    // Normalize any user metadata that may be a JSON string and extract common fields
    const normalizeMeta = (meta) => {
      if (!meta) return {};
      if (typeof meta === "string") {
        try {
          return JSON.parse(meta);
        } catch (e) {
          return {};
        }
      }
      return meta;
    };

    const meta = normalizeMeta(
      payload.raw_user_meta_data || payload.user_metadata
    );
    if (meta && Object.keys(meta).length > 0) {
      // store normalized meta as JSON object
      payload.raw_user_meta_data = meta;
      payload.user_metadata = meta;

      // Map common fields into dedicated columns if not already provided
      if (!payload.name && (meta.full_name || meta.name)) {
        payload.name = meta.full_name || meta.name;
      }
      if (!payload.email && meta.email) {
        payload.email = meta.email;
      }
      if (!payload.avatar_url && (meta.avatar_url || meta.picture)) {
        payload.avatar_url = meta.avatar_url || meta.picture;
      }
    }

    const res = await db.insert(auth_users).values(payload).returning();
    return res[0] || null;
  },

  async update(userId, data) {
    const payload = { ...data };

    // Normalize meta if present as string and map to columns
    const normalizeMeta = (meta) => {
      if (!meta) return {};
      if (typeof meta === "string") {
        try {
          return JSON.parse(meta);
        } catch (e) {
          return {};
        }
      }
      return meta;
    };

    const meta = normalizeMeta(
      payload.raw_user_meta_data || payload.user_metadata
    );
    if (meta && Object.keys(meta).length > 0) {
      payload.raw_user_meta_data = meta;
      payload.user_metadata = meta;
      if (!payload.name && (meta.full_name || meta.name))
        payload.name = meta.full_name || meta.name;
      if (!payload.email && meta.email) payload.email = meta.email;
      if (!payload.avatar_url && (meta.avatar_url || meta.picture))
        payload.avatar_url = meta.avatar_url || meta.picture;
    }

    const res = await db
      .update(auth_users)
      .set({ ...payload, updated_at: new Date() })
      .where(eq(auth_users.id, userId))
      .returning();
    return res[0] || null;
  },

  async delete(userId) {
    const res = await db
      .delete(auth_users)
      .where(eq(auth_users.id, userId))
      .returning();
    return res[0] || null;
  },

  async findMany({ page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(auth_users)
      .orderBy(desc(auth_users.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findActiveUsers({ page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(auth_users)
      .where(isNull(auth_users.deleted_at))
      .orderBy(desc(auth_users.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByConfirmationToken(token) {
    const res = await db
      .select()
      .from(auth_users)
      .where(eq(auth_users.confirmation_token, token))
      .limit(1);
    return res[0] || null;
  },

  async findByRecoveryToken(token) {
    const res = await db
      .select()
      .from(auth_users)
      .where(eq(auth_users.recovery_token, token))
      .limit(1);
    return res[0] || null;
  },

  async confirmEmail(userId) {
    const res = await db
      .update(auth_users)
      .set({
        email_confirmed_at: new Date(),
        confirmed_at: new Date(),
      })
      .where(eq(auth_users.id, userId))
      .returning();
    return res[0] || null;
  },

  async updateLastSignIn(userId) {
    const res = await db
      .update(auth_users)
      .set({ last_sign_in_at: new Date() })
      .where(eq(auth_users.id, userId))
      .returning();
    return res[0] || null;
  },

  async searchUsers(searchTerm, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(auth_users)
      .where(like(auth_users.email, `%${searchTerm}%`))
      .orderBy(desc(auth_users.created_at))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async searchWithFilters({
    search,
    email,
    role,
    status,
    page = 1,
    limit = 50,
  } = {}) {
    const offset = (page - 1) * limit;
    const conditions = [];

    if (search && search.length >= 2) {
      conditions.push(like(auth_users.email, `%${search}%`));
    }

    if (email) {
      conditions.push(like(auth_users.email, `%${email}%`));
    }

    if (role) {
      conditions.push(eq(auth_users.role, role));
    }

    // status: active | banned | deleted | all
    if (status === "active") {
      conditions.push(isNull(auth_users.deleted_at));
      conditions.push(isNull(auth_users.banned_until));
    } else if (status === "banned") {
      // banned_until >= now
      const now = new Date();
      conditions.push(not(isNull(auth_users.banned_until)));
      conditions.push(gte(auth_users.banned_until, now));
    } else if (status === "deleted") {
      conditions.push(not(isNull(auth_users.deleted_at)));
    }

    let q = db.select().from(auth_users);
    if (conditions.length) q = q.where(...conditions);

    q = q.orderBy(desc(auth_users.created_at)).limit(limit).offset(offset);

    const res = await q;
    return res || [];
  },

  async countWithFilters({ search, email, role, status } = {}) {
    const conditions = [];

    if (search && search.length >= 2) {
      conditions.push(like(auth_users.email, `%${search}%`));
    }

    if (email) {
      conditions.push(like(auth_users.email, `%${email}%`));
    }

    if (role) {
      conditions.push(eq(auth_users.role, role));
    }

    if (status === "active") {
      conditions.push(isNull(auth_users.deleted_at));
      conditions.push(isNull(auth_users.banned_until));
    } else if (status === "banned") {
      const now = new Date();
      conditions.push(not(isNull(auth_users.banned_until)));
      conditions.push(gte(auth_users.banned_until, now));
    } else if (status === "deleted") {
      conditions.push(not(isNull(auth_users.deleted_at)));
    }

    let q = db.select({ total: count() }).from(auth_users);
    if (conditions.length) q = q.where(...conditions);

    const res = await q;
    return (res && res[0] && Number(res[0].total)) || 0;
  },

  async getStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const res = await db
      .select({
        total_users: count(),
        confirmed_users: count(),
        today_signups: count(),
        active_today: count(),
      })
      .from(auth_users)
      .where(
        and(isNull(auth_users.deleted_at), gte(auth_users.created_at, today))
      );
    return res[0] || null;
  },
};

export default AuthUsersRepository;
