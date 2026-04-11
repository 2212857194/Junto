import { pgTable, uuid, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces.js";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const workspace_permissions = pgTable("workspace_permissions", {
  permission_id: uuid("permission_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id").references(() => workspaces.workspace_id),
  role: text("role").notNull(),
  permission_key: text("permission_key").notNull(),
  permission_value: boolean("permission_value").default(true),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
