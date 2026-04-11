import { pgTable, uuid, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { rooms } from "./rooms.js";

export const room_state_transitions = pgTable("room_state_transitions", {
  id: uuid("id").primaryKey().defaultRandom(),
  room_id: uuid("room_id").references(() => rooms.room_id),
  user_id: text("user_id").notNull(),
  from_state: text("from_state").notNull(),
  to_state: text("to_state").notNull(),
  metadata: jsonb("metadata"),
  timestamp: timestamp("timestamp", { withTimezone: true }).defaultNow(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const roomStateTransitions = room_state_transitions;
