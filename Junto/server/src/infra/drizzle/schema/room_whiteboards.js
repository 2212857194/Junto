import {
  pgTable,
  uuid,
  timestamp,
  boolean,
  jsonb,
  text,
  integer,
  pgEnum,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const editPermissionsEnum = pgEnum("edit_permissions", [
  "all",
  "host_only",
  "co_hosts",
]);

export const room_whiteboards = pgTable("room_whiteboards", {
  whiteboard_id: uuid("whiteboard_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  whiteboard_data: jsonb("whiteboard_data"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  created_by: uuid("created_by").references(() => auth_users.id),
  collaborative_cursors_enabled: boolean(
    "collaborative_cursors_enabled"
  ).default(true),
  edit_permissions: editPermissionsEnum("edit_permissions").default("all"),
  current_tool: text("current_tool").default("pen"),
  current_color: text("current_color").default("#000000"),
  zoom_level: integer("zoom_level").default(100),
  is_locked: boolean("is_locked").default(false),
});
