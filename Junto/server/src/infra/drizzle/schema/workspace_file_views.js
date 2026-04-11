import { pgTable, uuid, timestamp, integer } from "drizzle-orm/pg-core";
import { workspace_files } from "./workspace_files.js";
import { auth_users } from "./auth_users.js";

export const workspace_file_views = pgTable("workspace_file_views", {
  view_id: uuid("view_id").primaryKey().defaultRandom(),
  file_id: uuid("file_id")
    .references(() => workspace_files.file_id)
    .notNull(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  viewed_at: timestamp("viewed_at", { withTimezone: true }).defaultNow(),
  view_count: integer("view_count").default(1),
});
