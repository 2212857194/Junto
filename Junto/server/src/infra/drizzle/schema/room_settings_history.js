import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const room_settings_history = pgTable("room_settings_history", {
  history_id: uuid("history_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id")
    .references(() => rooms.room_id)
    .notNull(),
  changed_by: uuid("changed_by").references(() => auth_users.id),
  setting_name: text("setting_name").notNull(),
  old_value: text("old_value"),
  new_value: text("new_value"),
  changed_at: timestamp("changed_at", { withTimezone: true }).defaultNow(),
});
