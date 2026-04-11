import {
  pgTable,
  uuid,
  integer,
  text,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const app_ratings = pgTable("app_ratings", {
  rating_id: uuid("rating_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  rating_value: integer("rating_value").notNull(),
  review_title: text("review_title"),
  review_text: text("review_text"),
  is_approved: boolean("is_approved").default(true),
  is_featured: boolean("is_featured").default(false),
  helpful_count: integer("helpful_count").default(0),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
