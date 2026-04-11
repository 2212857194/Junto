import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { lms_integration } from "./lms_integration.js";

export const lms_courses = pgTable("lms_courses", {
  course_id: uuid("course_id").primaryKey().defaultRandom(),
  lms_id: uuid("lms_id").references(() => lms_integration.lms_id),
  external_course_id: text("external_course_id"),
  name: text("name").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const lmsCourses = lms_courses;
