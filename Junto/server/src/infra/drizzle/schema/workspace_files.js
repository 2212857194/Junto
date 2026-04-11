import {
  pgTable,
  uuid,
  text,
  timestamp,
  bigint,
  integer,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces.js";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const workspace_files = pgTable("workspace_files", {
  file_id: uuid("file_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id")
    .references(() => workspaces.workspace_id)
    .notNull(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  uploaded_by: uuid("uploaded_by").references(() => auth_users.id),
  file_name: text("file_name").notNull(),
  file_type: text("file_type").notNull(),
  file_size: bigint("file_size", { mode: "number" }).notNull(),
  file_url: text("file_url").notNull(),
  storage_path: text("storage_path").notNull(),
  description: text("description"),
  folder_path: text("folder_path").default("/"),
  is_shared: boolean("is_shared").default(true),
  download_count: integer("download_count").default(0),
  view_count: integer("view_count").default(0),
  metadata: jsonb("metadata").default({}),
  // store uploader and last-updater display names for quick UI rendering
  uploaded_by_name: text("uploaded_by_name"),
  updated_by_name: text("updated_by_name"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
