import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  numeric,
  boolean,
  varchar,
  pgEnum,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";
import { rooms } from "./rooms.js";

export const userTypeEnum = pgEnum("user_type", [
  "admin",
  "registered",
  "guest",
]);
export const privacyEnum = pgEnum("privacy_setting", [
  "public",
  "private",
  "connections_only",
]);
export const ssoProviderEnum = pgEnum("sso_provider", [
  "google",
  "github",
  "discord",
]);

export const user_profile = pgTable("user_profile", {
  profile_id: uuid("profile_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .unique(),
  full_name: text("full_name"),
  avatar_url: text("avatar_url"),
  phone_number: text("phone_number"),
  status: text("status").default("متاح"),
  privacy_setting: privacyEnum("privacy_setting").default("public"),
  user_role: text("user_role").default("user"),
  total_ratings_given: integer("total_ratings_given").default(0),
  avg_rating_received: numeric("avg_rating_received", {
    precision: 3,
    scale: 2,
  }).default(0.0),
  feedback_score: integer("feedback_score").default(100),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  user_type: userTypeEnum("user_type").default("registered"),
  personal_room_id: uuid("personal_room_id").references(() => rooms.room_id),
  bio: text("bio"),
  job_title: text("job_title"),
  sso_provider: ssoProviderEnum("sso_provider"),
  sso_provider_id: text("sso_provider_id"),
  status_custom: text("status_custom"),
  preferred_display_name: text("preferred_display_name"),
  location: varchar("location", { length: 255 }),
  web_profile_link: text("web_profile_link"),
  updated_at_location: timestamp("updated_at_location", { withTimezone: true }),
  banner_url: text("banner_url"),
  account_deletion_requested: boolean("account_deletion_requested").default(
    false
  ),
  deletion_scheduled_date: timestamp("deletion_scheduled_date", {
    withTimezone: true,
  }),
  email: text("email"),
});
