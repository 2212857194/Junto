import { pgTable, uuid, text, timestamp } from "drizzle-orm/pg-core";
import { lms_courses } from "./lms_courses.js";
import { auth_users } from "./auth_users.js";

export const lms_students = pgTable("lms_students", {
  lms_student_id: uuid("lms_student_id").primaryKey().defaultRandom(),
  course_id: uuid("course_id").references(() => lms_courses.course_id),
  user_id: uuid("user_id").references(() => auth_users.id),
  external_student_ref: text("external_student_ref"),
  enrolled_at: timestamp("enrolled_at", { withTimezone: true }).defaultNow(),
});
