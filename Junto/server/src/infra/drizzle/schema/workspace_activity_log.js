import { pgTable, uuid, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces.js";
import { auth_users } from "./auth_users.js";

export const workspace_activity_log = pgTable("workspace_activity_log", {
  activity_id: uuid("activity_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id")
    .references(() => workspaces.workspace_id)
    .notNull(),
  user_id: uuid("user_id").references(() => auth_users.id),
  activity_type: text("activity_type").notNull(),
  activity_description: text("activity_description").notNull(),
  entity_type: text("entity_type"),
  entity_id: uuid("entity_id"),
  metadata: jsonb("metadata").default({}),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
