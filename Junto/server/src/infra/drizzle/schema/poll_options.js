import { pgTable, uuid, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { polls } from "./polls.js";

export const poll_options = pgTable("poll_options", {
  option_id: uuid("option_id").primaryKey().defaultRandom(),
  poll_id: uuid("poll_id").references(() => polls.poll_id),
  option_text: text("option_text").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  is_correct: boolean("is_correct").default(false),
});
