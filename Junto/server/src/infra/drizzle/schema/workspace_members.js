import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  interval,
  numeric,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";

export const memberRoleEnum = pgEnum("member_role", [
  "owner",
  "admin",
  "moderator",
  "member",
  "guest",
]);
export const memberStatusEnum = pgEnum("member_status", [
  "active",
  "inactive",
  "suspended",
  "left",
]);
import { workspaces } from "./workspaces.js";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const workspace_members = pgTable("workspace_members", {
  member_id: uuid("member_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id").references(() => workspaces.workspace_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  role: memberRoleEnum("role").default("member"),
  joined_at: timestamp("joined_at", { withTimezone: true }).defaultNow(),
  meetings_attended: integer("meetings_attended").default(0),
  chat_participation_count: integer("chat_participation_count").default(0),
  files_uploaded_count: integer("files_uploaded_count").default(0),
  total_meeting_time: interval("total_meeting_time"),
  last_active_at: timestamp("last_active_at", { withTimezone: true }),
  participation_score: numeric("participation_score", {
    precision: 5,
    scale: 2,
  }).default(0),
  screen_share_count: integer("screen_share_count").default(0),
  reactions_sent: integer("reactions_sent").default(0),
  status: memberStatusEnum("status").default("active"),
  left_at: timestamp("left_at", { withTimezone: true }),
  invited_by: uuid("invited_by").references(() => auth_users.id),
  notes: text("notes"),
  permissions: jsonb("permissions").default({}),
  voice_participation_count: integer("voice_participation_count").default(0),
  total_meeting_time_seconds: integer("total_meeting_time_seconds").default(0),
  last_accessed_at: timestamp("last_accessed_at", {
    withTimezone: true,
  }).defaultNow(),
  access_count: integer("access_count").default(0),
});
