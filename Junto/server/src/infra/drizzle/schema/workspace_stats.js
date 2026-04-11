import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces.js";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const workspace_stats = pgTable("workspace_stats", {
  stat_id: uuid("stat_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id").references(() => workspaces.workspace_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  participation_rate: doublePrecision("participation_rate"),
  attendance_count: integer("attendance_count"),
  messages_count: integer("messages_count"),
  files_shared: integer("files_shared"),
  period_start: timestamp("period_start", { withTimezone: true }),
  period_end: timestamp("period_end", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});
