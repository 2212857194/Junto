import { db } from "../index.js";
import { calendar_integrations } from "../schema/calendar_integrations.js";
import { eq, and, desc, gte, lte, isNull, not } from "drizzle-orm";

const CalendarIntegrationsRepository = {
  async create(data) {
    const res = await db.insert(calendar_integrations).values(data).returning();
    return res[0] || null;
  },

  async findById(integrationId) {
    const res = await db
      .select()
      .from(calendar_integrations)
      .where(eq(calendar_integrations.integration_id, integrationId))
      .limit(1);
    return res[0] || null;
  },

  async findByUser(userId, { activeOnly = true } = {}) {
    let query = db
      .select()
      .from(calendar_integrations)
      .where(eq(calendar_integrations.user_id, userId));

    if (activeOnly) {
      query = query.where(eq(calendar_integrations.is_active, true));
    }

    const res = await query.orderBy(desc(calendar_integrations.created_at));
    return res;
  },

  async findByUserAndProvider(userId, provider) {
    const res = await db
      .select()
      .from(calendar_integrations)
      .where(
        and(
          eq(calendar_integrations.user_id, userId),
          eq(calendar_integrations.provider, provider)
        )
      )
      .limit(1);
    return res[0] || null;
  },

  // Compatibility alias expected by controllers
  async findByUserIdAndProvider(userId, provider) {
    return this.findByUserAndProvider(userId, provider);
  },

  // Upsert: update existing by (user_id, provider) or create new
  async upsert(data, { conflictColumns = ["user_id", "provider"] } = {}) {
    // Attempt to find existing integration by user_id & provider
    const existing = await this.findByUserAndProvider(
      data.user_id,
      data.provider
    );

    if (existing) {
      const updated = await this.update(existing.integration_id, data);
      return updated;
    }

    const created = await this.create(data);
    return created;
  },

  async update(integrationId, data) {
    const res = await db
      .update(calendar_integrations)
      .set({ ...data, updated_at: new Date() })
      .where(eq(calendar_integrations.integration_id, integrationId))
      .returning();
    return res[0] || null;
  },

  async updateTokens(
    integrationId,
    accessToken,
    refreshToken = null,
    expiresAt = null
  ) {
    const res = await db
      .update(calendar_integrations)
      .set({
        access_token: accessToken,
        refresh_token: refreshToken,
        token_expires_at: expiresAt,
        updated_at: new Date(),
      })
      .where(eq(calendar_integrations.integration_id, integrationId))
      .returning();
    return res[0] || null;
  },

  async updateLastSync(integrationId, syncTime = new Date()) {
    const res = await db
      .update(calendar_integrations)
      .set({
        last_sync_at: syncTime,
        updated_at: new Date(),
      })
      .where(eq(calendar_integrations.integration_id, integrationId))
      .returning();
    return res[0] || null;
  },

  async deactivate(integrationId) {
    const res = await db
      .update(calendar_integrations)
      .set({
        is_active: false,
        updated_at: new Date(),
      })
      .where(eq(calendar_integrations.integration_id, integrationId))
      .returning();
    return res[0] || null;
  },

  async delete(integrationId) {
    const res = await db
      .delete(calendar_integrations)
      .where(eq(calendar_integrations.integration_id, integrationId))
      .returning();
    return res[0] || null;
  },

  async findExpiredTokens() {
    const res = await db
      .select()
      .from(calendar_integrations)
      .where(
        and(
          eq(calendar_integrations.is_active, true),
          lte(calendar_integrations.token_expires_at, new Date())
        )
      );
    return res;
  },

  async getSyncStats(userId) {
    const res = await db
      .select({
        total_integrations: count(calendar_integrations.integration_id),
        active_integrations: count(calendar_integrations.integration_id),
        google_count: count(calendar_integrations.integration_id),
        outlook_count: count(calendar_integrations.integration_id),
      })
      .from(calendar_integrations)
      .where(eq(calendar_integrations.user_id, userId));
    return res[0] || null;
  },
};

export default CalendarIntegrationsRepository;
