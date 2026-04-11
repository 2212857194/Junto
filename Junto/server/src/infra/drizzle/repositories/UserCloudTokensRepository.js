import { db } from "../index.js";
import { user_cloud_tokens } from "../schema/user_cloud_tokens.js";
import { eq } from "drizzle-orm";

const UserCloudTokensRepository = {
  async findByUserIdAndService(userId, service) {
    const res = await db
      .select()
      .from(user_cloud_tokens)
      .where(eq(user_cloud_tokens.user_id, userId))
      .where(eq(user_cloud_tokens.service, service))
      .limit(1);
    return res[0] || null;
  },

  async upsertForService(userId, service, data) {
    // Try to find existing
    const existing = await this.findByUserIdAndService(userId, service);
    if (existing) {
      const updated = await db
        .update(user_cloud_tokens)
        .set({
          access_token: data.access_token,
          refresh_token: data.refresh_token || existing.refresh_token,
          expires_at: data.expires_at || existing.expires_at,
          account_id: data.account_id || existing.account_id,
          metadata: data.metadata || existing.metadata,
          updated_at: new Date(),
        })
        .where(eq(user_cloud_tokens.id, existing.id))
        .returning();
      return updated[0] || null;
    }

    const created = await db
      .insert(user_cloud_tokens)
      .values({
        user_id: userId,
        service,
        access_token: data.access_token,
        refresh_token: data.refresh_token || null,
        expires_at: data.expires_at || null,
        account_id: data.account_id || null,
        metadata: data.metadata || null,
      })
      .returning();

    return created[0] || null;
  },

  async deleteByUserIdAndService(userId, service) {
    const res = await db
      .delete(user_cloud_tokens)
      .where(eq(user_cloud_tokens.user_id, userId))
      .where(eq(user_cloud_tokens.service, service))
      .returning();
    return res[0] || null;
  },
};

export default UserCloudTokensRepository;
