import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";
import { polls } from "./polls.js";
import { poll_options } from "./poll_options.js";
import { auth_users } from "./auth_users.js";

export const poll_votes = pgTable("poll_votes", {
  vote_id: uuid("vote_id").primaryKey().defaultRandom(),
  poll_id: uuid("poll_id").references(() => polls.poll_id),
  option_id: uuid("option_id").references(() => poll_options.option_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  voted_at: timestamp("voted_at", { withTimezone: true }).defaultNow(),
});

export const pollVotes = poll_votes;
