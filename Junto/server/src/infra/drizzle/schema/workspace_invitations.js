import { pgTable, uuid, text, timestamp, pgEnum } from "drizzle-orm/pg-core";

export const workspaceRoleEnum = pgEnum("workspace_role", [
  "admin",
  "member",
  "guest",
]);
export const workspaceInvitationStatusEnum = pgEnum(
  "workspace_invitation_status",
  ["pending", "accepted", "rejected", "expired"]
);
import { workspaces } from "./workspaces.js";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const workspace_invitations = pgTable("workspace_invitations", {
  invitation_id: uuid("invitation_id").primaryKey().defaultRandom(),
  workspace_id: uuid("workspace_id")
    .references(() => workspaces.workspace_id)
    .notNull(),
  invited_by: uuid("invited_by").references(() => auth_users.id),
  invited_email: text("invited_email").notNull(),
  invited_user_id: uuid("invited_user_id").references(() => auth_users.id),
  invitation_token: text("invitation_token").notNull().unique(),
  role: workspaceRoleEnum("role").default("member"),
  status: workspaceInvitationStatusEnum("status").default("pending"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  expires_at: timestamp("expires_at", { withTimezone: true }).defaultNow(),
  accepted_at: timestamp("accepted_at", { withTimezone: true }),
  message: text("message"),
});
