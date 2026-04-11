import { pgTable, uuid, timestamp } from "drizzle-orm/pg-core";
import { workspace_files } from "./workspace_files.js";
import { auth_users } from "./auth_users.js";

export const file_views_log = pgTable("file_views_log", {
  log_id: uuid("log_id").primaryKey().defaultRandom(),
  file_id: uuid("file_id")
    .references(() => workspace_files.file_id)
    .notNull(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  viewed_at: timestamp("viewed_at", { withTimezone: true }).defaultNow(),
});
