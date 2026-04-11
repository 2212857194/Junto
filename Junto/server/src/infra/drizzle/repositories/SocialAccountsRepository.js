import { db } from "../index.js";
import { social_accounts } from "../schema/social_accounts.js";
import { eq, and } from "drizzle-orm";

const SocialAccountsRepository = {
  async findById(id) {
    const res = await db
      .select()
      .from(social_accounts)
      .where(eq(social_accounts.id, id))
      .limit(1);
    return res[0] || null;
  },

  async findByUserId(userId) {
    const res = await db
      .select()
      .from(social_accounts)
      .where(eq(social_accounts.user_id, userId));
    return res || [];
  },

  async findByProviderAndProviderId(provider, providerUserId) {
    // Strict lookup: both provider and providerUserId are required
    if (!provider || !providerUserId) {
      throw new Error(
        "findByProviderAndProviderId requires both provider and providerUserId"
      );
    }
    const res = await db
      .select()
      .from(social_accounts)
      .where(
        and(
          eq(social_accounts.provider, provider),
          eq(social_accounts.provider_user_id, providerUserId)
        )
      )
      .limit(1);
    return res[0] || null;
  },

  // في ملف SocialAccountsRepository.js
  async create(data) {
    try {
      const res = await db
        .insert(social_accounts)
        .values({
          user_id: data.user_id,
          provider: data.provider,
          provider_user_id: String(data.provider_user_id),
          access_token: data.access_token || null,
          refresh_token: data.refresh_token || null,
          updated_at: new Date(),
        })
        .onConflictDoUpdate({
          target: [social_accounts.provider, social_accounts.provider_user_id],
          set: {
            access_token: data.access_token || null,
            refresh_token: data.refresh_token || null,
            updated_at: new Date(),
          },
        })
        .returning();

      return res[0] || null;
    } catch (error) {
      console.error("[DB-FATAL] Insert failed:", error);
      throw error;
    }
  },

  async createOrUpdateByProvider(provider, providerUserId, data) {
    // Strict: lookup MUST be by (provider, providerUserId) only
    if (!provider || !providerUserId) {
      throw new Error(
        "createOrUpdateByProvider requires provider and providerUserId"
      );
    }

    // If a social account exists for the provider+providerUserId, update tokens; else create
    const existing = await this.findByProviderAndProviderId(
      provider,
      providerUserId
    );
    if (existing) {
      // Forbid changing the mapped user_id — this must never be changed via OAuth flows
      if (
        data.user_id &&
        existing.user_id &&
        data.user_id !== existing.user_id
      ) {
        console.error(
          `[AUTH-IDENTITY] Attempt to change mapped user_id for social_account ${existing.id} from ${existing.user_id} to ${data.user_id} — rejected`
        );
        throw new Error(
          "Changing user_id for existing social_account is forbidden"
        );
      }

      const payload = { ...data, updated_at: new Date() };
      // Ensure we do not overwrite user_id inadvertently
      payload.user_id = existing.user_id;

      const res = await db
        .update(social_accounts)
        .set(payload)
        .where(eq(social_accounts.id, existing.id))
        .returning();
      return res[0] || null;
    }

    // Create new mapping. Do not accept missing user_id here — caller must provide user_id for new mapping.
    if (!data.user_id) {
      throw new Error("Cannot create social_account mapping without user_id");
    }

    return await this.create(data);
  },

  async delete(id) {
    const res = await db
      .delete(social_accounts)
      .where(eq(social_accounts.id, id))
      .returning();
    return res[0] || null;
  },
};

export default SocialAccountsRepository;
