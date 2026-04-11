import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";
import { auth_users } from "./auth_users.js";

export const feedbackTypeEnum = pgEnum("feedback_type", [
  "suggestion",
  "bug",
  "compliment",
  "question",
]);
export const urgencyEnum = pgEnum("feedback_urgency", [
  "low",
  "medium",
  "high",
  "critical",
]);
export const feedbackStatusEnum = pgEnum("feedback_status", [
  "new",
  "reviewed",
  "planned",
  "in_progress",
  "completed",
  "rejected",
]);

export const feature_feedback = pgTable("feature_feedback", {
  feedback_id: uuid("feedback_id").primaryKey().defaultRandom(),
  user_id: uuid("user_id").references(() => auth_users.id),
  feature_name: text("feature_name").notNull(),
  feedback_type: feedbackTypeEnum("feedback_type").default("suggestion"),
  rating: integer("rating"),
  comment_text: text("comment_text").notNull(),
  urgency: urgencyEnum("urgency").default("low"),
  status: feedbackStatusEnum("status").default("new"),
  admin_response: text("admin_response"),
  admin_responded_at: timestamp("admin_responded_at", { withTimezone: true }),
  metadata: jsonb("metadata"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const featureFeedback = feature_feedback;
