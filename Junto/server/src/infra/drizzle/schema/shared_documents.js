import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const documentTypeEnum = pgEnum("document_type", [
  "google_docs",
  "google_sheets",
  "google_slides",
  "word_online",
  "excel_online",
  "powerpoint_online",
  "pdf",
  "other",
]);
export const cloudServiceEnum = pgEnum("cloud_service", [
  "google_drive",
  "onedrive",
  "dropbox",
  "box",
  "sharepoint",
]);
export const shareModeEnum = pgEnum("share_mode", [
  "view_only",
  "collaborative_edit",
]);

export const shared_documents = pgTable("shared_documents", {
  document_id: uuid("document_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id")
    .references(() => rooms.room_id)
    .notNull(),
  shared_by: uuid("shared_by").references(() => auth_users.id),
  document_type: documentTypeEnum("document_type").notNull(),
  document_name: text("document_name").notNull(),
  document_url: text("document_url").notNull(),
  cloud_service: cloudServiceEnum("cloud_service"),
  share_mode: shareModeEnum("share_mode").default("view_only"),
  is_active: boolean("is_active").default(true),
  viewer_count: integer("viewer_count").default(0),
  editor_count: integer("editor_count").default(0),
  last_accessed_at: timestamp("last_accessed_at", { withTimezone: true }),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  metadata: jsonb("metadata"),
});
