import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const meeting_copilot_logs = pgTable("meeting_copilot_logs", {
  log_id: uuid("log_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  query_type: varchar("query_type", { length: 50 }),
  user_query: text("user_query").notNull(),
  ai_response: text("ai_response").notNull(),
  context: jsonb("context"),
  is_private: boolean("is_private").default(true),
  action_items: jsonb("action_items"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
