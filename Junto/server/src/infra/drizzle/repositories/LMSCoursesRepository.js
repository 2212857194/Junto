import { db } from "../../index.js";
import { lmsCourses } from "../schema/lms_courses.js";

export class LMSCoursesRepository {
  async findById(courseId) {
    return db
      .select()
      .from(lmsCourses)
      .where(eq(lmsCourses.course_id, courseId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(lmsCourses).where(filter);
  }

  async create(data) {
    return db.insert(lmsCourses).values(data).returning();
  }

  async update(courseId, data) {
    return db
      .update(lmsCourses)
      .set(data)
      .where(eq(lmsCourses.course_id, courseId))
      .returning();
  }

  async delete(courseId) {
    return db
      .delete(lmsCourses)
      .where(eq(lmsCourses.course_id, courseId))
      .returning();
  }
}
