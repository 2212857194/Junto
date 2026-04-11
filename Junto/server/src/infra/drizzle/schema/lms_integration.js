import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  pgEnum,
} from "drizzle-orm/pg-core";
import { workspaces } from "./workspaces.js";

export const syncFrequencyEnum = pgEnum("sync_frequency", [
  "hourly",
  "daily",
  "weekly",
  "manual",
]);

export const lms_integration = pgTable("lms_integration", {
  lms_id: uuid("lms_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id").references(() => workspaces.workspace_id),
  lms_type: text("lms_type").notNull(),
  api_key: text("api_key"),
  oauth_token: text("oauth_token"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  auto_sync_enabled: boolean("auto_sync_enabled").default(false),
  sync_frequency: syncFrequencyEnum("sync_frequency").default("daily"),
  auto_upload_recordings: boolean("auto_upload_recordings").default(false),
  last_sync_at: timestamp("last_sync_at", { withTimezone: true }),
});
