import {
  pgTable,
  uuid,
  text,
  timestamp,
  varchar,
  pgEnum,
} from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";
import { auth_users } from "./auth_users.js";

export const itemStatusEnum = pgEnum("item_status", [
  "pending",
  "in_progress",
  "completed",
  "cancelled",
]);
export const itemPriorityEnum = pgEnum("item_priority", [
  "low",
  "medium",
  "high",
  "urgent",
]);

export const meeting_action_items = pgTable("meeting_action_items", {
  item_id: uuid("item_id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  task_text: text("task_text").notNull(),
  assigned_to: uuid("assigned_to").references(() => auth_users.id),
  assigned_by: uuid("assigned_by").references(() => auth_users.id),
  due_date: timestamp("due_date", { withTimezone: true }),
  status: itemStatusEnum("status").default("pending"),
  priority: itemPriorityEnum("priority").default("medium"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
  completed_at: timestamp("completed_at", { withTimezone: true }),
});
