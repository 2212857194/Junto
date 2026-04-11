import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";

export const accountLevelEnum = pgEnum("account_level", [
  "guest",
  "registered",
  "verified_email",
  "trusted",
]);

export const auth_users = pgTable("auth_users", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  avatar_url: text("avatar_url"),
  role: text("role").default("user"),
  account_level: accountLevelEnum("account_level").default("registered"),
  email_confirmed_at: timestamp("email_confirmed_at", { withTimezone: true }),
  banned_until: timestamp("banned_until", { withTimezone: true }),
  invited_at: timestamp("invited_at", { withTimezone: true }),
  confirmation_token: text("confirmation_token"),
  confirmation_sent_at: timestamp("confirmation_sent_at", {
    withTimezone: true,
  }),
  recovery_token: text("recovery_token"),
  recovery_sent_at: timestamp("recovery_sent_at", { withTimezone: true }),
  email_change_token: text("email_change_token"),
  email_change: text("email_change"),
  email_change_sent_at: timestamp("email_change_sent_at", {
    withTimezone: true,
  }),
  last_sign_in_at: timestamp("last_sign_in_at", { withTimezone: true }),
  raw_app_meta_data: jsonb("raw_app_meta_data"),
  raw_user_meta_data: jsonb("raw_user_meta_data"),
  is_super_admin: boolean("is_super_admin").default(false),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  phone: text("phone"),
  phone_confirmed_at: timestamp("phone_confirmed_at", { withTimezone: true }),
  phone_change: text("phone_change"),
  phone_change_token: text("phone_change_token"),
  phone_change_sent_at: timestamp("phone_change_sent_at", {
    withTimezone: true,
  }),
  confirmed_at: timestamp("confirmed_at", { withTimezone: true }),
  email_confirmation_sent_at: timestamp("email_confirmation_sent_at", {
    withTimezone: true,
  }),
  reauthentication_token: text("reauthentication_token"),
  reauthentication_sent_at: timestamp("reauthentication_sent_at", {
    withTimezone: true,
  }),
  is_sso_user: boolean("is_sso_user").default(false),
  deleted_at: timestamp("deleted_at", { withTimezone: true }),
  is_anonymous: boolean("is_anonymous").default(false),
});
