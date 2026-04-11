import { pgTable, uuid, text, timestamp, pgEnum } from "drizzle-orm/pg-core";

export const joinRequestStatusEnum = pgEnum("join_request_status", [
  "pending",
  "approved",
  "rejected",
]);
import { workspaces } from "./workspaces.js";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const workspace_join_requests = pgTable("workspace_join_requests", {
  request_id: uuid("request_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id")
    .references(() => workspaces.workspace_id)
    .notNull(),
  user_id: uuid("user_id")
    .references(() => auth_users.id)
    .notNull(),
  message: text("message"),
  status: joinRequestStatusEnum("status").default("pending"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  processed_at: timestamp("processed_at", { withTimezone: true }),
  processed_by: uuid("processed_by").references(() => auth_users.id),
  rejection_reason: text("rejection_reason"),
});
