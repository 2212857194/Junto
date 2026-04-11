import { pgTable, uuid, timestamp, integer } from "drizzle-orm/pg-core";
import { workspace_files } from "./workspace_files.js";
import { auth_users } from "./auth_users.js";

export const file_downloads = pgTable("file_downloads", {
  download_id: uuid("download_id").primaryKey().defaultRandom(),
  file_id: uuid("file_id")
    .references(() => workspace_files.file_id)
    .notNull(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  downloaded_at: timestamp("downloaded_at", {
    withTimezone: true,
  }).defaultNow(),
  download_count: integer("download_count").default(1),
});
