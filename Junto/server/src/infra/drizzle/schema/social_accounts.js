import { pgTable, uuid, text, timestamp, unique } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";
import { ssoProviderEnum } from "./user_profile.js";

export const social_accounts = pgTable(
  "social_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => auth_users.id),
    provider: ssoProviderEnum("provider").notNull(),
    provider_user_id: text("provider_user_id").notNull(),
    access_token: text("access_token"),
    refresh_token: text("refresh_token"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    // Composite unique constraint for (provider, provider_user_id) — needed for ON CONFLICT targets
    cp: unique("social_accounts_provider_provider_user_id_unique").on(
      table.provider,
      table.provider_user_id
    ),
  })
);
