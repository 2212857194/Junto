import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  numeric,
  varchar,
  pgEnum,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";
import { chats } from "./chats.js";

export const workspaceTypeEnum = pgEnum("workspace_type", [
  "meeting",
  "education",
  "business",
  "community",
]);
export const accessModeEnum = pgEnum("workspace_access_mode", [
  "public",
  "private",
  "password_protected",
]);
export const calendarTypeEnum = pgEnum("calendar_type", ["google", "outlook"]);

export const workspaces = pgTable("workspaces", {
  workspace_id: uuid("workspace_id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  type: workspaceTypeEnum("type").default("meeting"),
  created_by: uuid("created_by").references(() => auth_users.id),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  color: text("color").default("#4F46E5"),
  image_url: text("image_url"),
  access_mode: accessModeEnum("access_mode").default("private"),
  default_recording_enabled: boolean("default_recording_enabled").default(
    false
  ),
  default_ai_enabled: boolean("default_ai_enabled").default(false),
  retention_days: integer("retention_days").default(90),
  calendar_integrated: boolean("calendar_integrated").default(false),
  calendar_type: calendarTypeEnum("calendar_type"),
  max_storage_gb: integer("max_storage_gb").default(10),
  current_storage_gb: numeric("current_storage_gb", {
    precision: 10,
    scale: 2,
  }).default(0),
  description: text("description"),
  password_hash: text("password_hash"),
  join_code: text("join_code").unique(),
  is_archived: boolean("is_archived").default(false),
  archived_at: timestamp("archived_at", { withTimezone: true }),
  total_meetings: integer("total_meetings").default(0),
  upcoming_meetings_count: integer("upcoming_meetings_count").default(0),
  past_meetings_count: integer("past_meetings_count").default(0),
  total_members: integer("total_members").default(0),
  settings: jsonb("settings").default({}),
  features_enabled: jsonb("features_enabled").default({
    ai: true,
    chat: true,
    calendar: true,
    recording: true,
  }),
  access_code: varchar("access_code", { length: 10 }),
  ai_enabled: boolean("ai_enabled").default(false),
  auto_recording: boolean("auto_recording").default(false),
  chat_id: uuid("chat_id").references(() => chats.chat_id),
  is_active: boolean("is_active").default(true),
  auto_organize_files: boolean("auto_organize_files").default(false),
  auto_archive_days: integer("auto_archive_days").default(30),
});
