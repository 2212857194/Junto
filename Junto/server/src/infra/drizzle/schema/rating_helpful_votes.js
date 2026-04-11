import { pgTable, uuid, timestamp, boolean } from "drizzle-orm/pg-core";
import { app_ratings } from "./app_ratings.js";
import { auth_users } from "./auth_users.js";

export const rating_helpful_votes = pgTable("rating_helpful_votes", {
  vote_id: uuid("vote_id").primaryKey().defaultRandom(),
  rating_id: uuid("rating_id").references(() => app_ratings.rating_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  is_helpful: boolean("is_helpful").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const ratingHelpfulVotes = rating_helpful_votes;
