import { pgTable, uuid, text, timestamp, integer } from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const search_history = pgTable("search_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  query: text("query").notNull(),
  results_count: integer("results_count").default(0),
  searched_at: timestamp("searched_at", { withTimezone: true }).defaultNow(),
});
