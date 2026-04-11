import { db } from "../index.js";
import { attendance } from "../schema/attendance.js";
import { eq, and, desc, gte, lte, isNull, inArray } from "drizzle-orm";

const AttendanceRepository = {
  async create(data) {
    // If user_id present, ensure user exists and fill missing identity fields from user
    if (data.user_id) {
      try {
        const AuthUsersRepository = (await import("./AuthUsersRepository.js"))
          .default;
        const u = await AuthUsersRepository.findById(data.user_id);
        if (!u) {
          console.error(
            "AttendanceRepository.create: referenced user_id does not exist:",
            data.user_id
          );
          throw new Error(
            "AttendanceRepository.create: referenced user_id does not exist"
          );
        }
        data.user_name =
          data.user_name ||
          u.name ||
          (u.raw_user_meta_data && u.raw_user_meta_data.name);
        data.user_email = data.user_email || u.email;
        data.user_type =
          data.user_type ||
          (u.raw_user_meta_data && u.raw_user_meta_data.type) ||
          null;
        if (!data.user_name || !data.user_email) {
          console.error(
            "AttendanceRepository.create: missing user_name or user_email after resolving user:",
            data.user_id
          );
          throw new Error(
            "AttendanceRepository.create: missing user_name or user_email after resolving user"
          );
        }
      } catch (e) {
        throw e;
      }
    } else {
      // if no user_id, we must have a user_name at minimum
      if (!data.user_name) {
        console.error(
          "AttendanceRepository.create: missing user_id and user_name"
        );
        throw new Error(
          "AttendanceRepository.create: missing user_id and user_name"
        );
      }
    }

    const res = await db.insert(attendance).values(data).returning();
    return res[0] || null;
  },

  async findById(attendanceId) {
    const res = await db
      .select()
      .from(attendance)
      .where(eq(attendance.attendance_id, attendanceId))
      .limit(1);
    return res[0] || null;
  },

  async findByRoom(roomId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(attendance)
      .where(eq(attendance.room_id, roomId))
      .orderBy(desc(attendance.join_time))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findByUser(userId, { page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const res = await db
      .select()
      .from(attendance)
      .where(eq(attendance.user_id, userId))
      .orderBy(desc(attendance.join_time))
      .limit(limit)
      .offset(offset);
    return res;
  },

  async findLatestByRoomAndUser(roomId, userId) {
    if (!roomId || !userId) return null;
    const res = await db
      .select()
      .from(attendance)
      .where(eq(attendance.room_id, roomId))
      .where(eq(attendance.user_id, userId))
      .orderBy(desc(attendance.created_at))
      .limit(1);
    return res[0] || null;
  },

  async findActiveAttendees(roomId) {
    const res = await db
      .select()
      .from(attendance)
      .where(and(eq(attendance.room_id, roomId), isNull(attendance.leave_time)))
      .orderBy(attendance.join_time);
    return res;
  },

  async listActiveByRoom(roomId) {
    // Alias for compatibility with existing callers
    return this.findActiveAttendees(roomId);
  },

  async findActiveForUserOrName(roomId, userId = null, userName = null) {
    if (!roomId) return null;
    if (userId) {
      const res = await db
        .select()
        .from(attendance)
        .where(
          and(
            eq(attendance.room_id, roomId),
            eq(attendance.user_id, userId),
            isNull(attendance.leave_time)
          )
        )
        .orderBy(desc(attendance.join_time))
        .limit(1);
      return res[0] || null;
    }
    if (userName) {
      const res = await db
        .select()
        .from(attendance)
        .where(
          and(
            eq(attendance.room_id, roomId),
            eq(attendance.user_name, userName),
            isNull(attendance.leave_time)
          )
        )
        .orderBy(desc(attendance.join_time))
        .limit(1);
      return res[0] || null;
    }
    return null;
  },

  async updateLeaveTime(attendanceId, leaveTime = new Date()) {
    const res = await db
      .update(attendance)
      .set({ leave_time: leaveTime })
      .where(eq(attendance.attendance_id, attendanceId))
      .returning();
    return res[0] || null;
  },

  async getRoomAttendanceStats(roomId) {
    const res = await db
      .select({
        total_attendees: count(attendance.attendance_id),
        avg_duration: avg(attendance.total_duration),
        avg_attention_score: avg(attendance.attention_score),
        total_questions: sum(attendance.questions_asked),
        total_messages: sum(attendance.messages_sent),
      })
      .from(attendance)
      .where(eq(attendance.room_id, roomId));
    return res[0] || null;
  },

  async getUserAttendanceStats(userId) {
    const res = await db
      .select({
        total_meetings: count(attendance.attendance_id),
        total_duration: sum(attendance.total_duration),
        avg_attention_score: avg(attendance.attention_score),
        total_questions: sum(attendance.questions_asked),
        total_messages: sum(attendance.messages_sent),
      })
      .from(attendance)
      .where(eq(attendance.user_id, userId));
    return res[0] || null;
  },

  async delete(attendanceId) {
    const res = await db
      .delete(attendance)
      .where(eq(attendance.attendance_id, attendanceId))
      .returning();
    return res[0] || null;
  },
};

export default AttendanceRepository;
