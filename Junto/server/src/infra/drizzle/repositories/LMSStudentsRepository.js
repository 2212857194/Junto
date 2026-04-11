import { db } from "../../index.js";
import { lms_students } from "../schema/lms_students.js";

export class LMSStudentsRepository {
  async findById(lmsStudentId) {
    return db
      .select()
      .from(lms_students)
      .where(eq(lms_students.lms_student_id, lmsStudentId))
      .limit(1);
  }

  async findMany(filter = {}) {
    return db.select().from(lms_students).where(filter);
  }

  async create(data) {
    return db.insert(lms_students).values(data).returning();
  }

  async update(lmsStudentId, data) {
    return db
      .update(lms_students)
      .set(data)
      .where(eq(lms_students.lms_student_id, lmsStudentId))
      .returning();
  }

  async delete(lmsStudentId) {
    return db
      .delete(lms_students)
      .where(eq(lms_students.lms_student_id, lmsStudentId))
      .returning();
  }
}
