import WorkspaceMembersRepository from "../../infra/drizzle/repositories/WorkspaceMembersRepository.js";
import UserCalendarEventsRepository from "../../infra/drizzle/repositories/UserCalendarEventsRepository.js";
import WorkspaceCalendarRepository from "../../infra/drizzle/repositories/WorkspaceCalendarRepository.js";

class WorkspaceCalendarService {
  /**
   * مزامنة حدث مساحة عمل جديد أو محدث إلى التقويمات الشخصية لجميع الأعضاء.
   * @param {object} workspaceEvent - بيانات الحدث من جدول workspace_calendar.
   */
  static async syncWorkspaceEventToMembers(workspaceEvent) {
    console.log(
      `[WorkspaceSync] Starting sync for Workspace Event ID: ${workspaceEvent.event_id}`,
    );

    try {
      // 1. جلب أعضاء مساحة العمل النشطين
      const members = await WorkspaceMembersRepository.findByWorkspaceId(
        workspaceEvent.workspace_id,
      );

      if (!members || members.length === 0)
        return console.log(
          "[WorkspaceSync] No active members found to sync to.",
        );

      // 2. إدخال/تحديث (Upsert) الأحداث لكل عضو
      for (const member of members) {
        const payload = {
          user_id: member.user_id,
          source_type: "workspace",
          source_id: workspaceEvent.event_id, // ربط بـ ID الحدث الأصلي
          workspace_id: workspaceEvent.workspace_id,
          title: workspaceEvent.title,
          description: workspaceEvent.description,
          start_time: workspaceEvent.start_time,
          end_time: workspaceEvent.end_time,
          room_id: workspaceEvent.room_id,
          // Use recurrence_pattern if available; fall back to recurrence json if present
          is_recurring: !!(
            workspaceEvent.recurrence_pattern || workspaceEvent.recurrence
          ),
          recurrence_pattern:
            workspaceEvent.recurrence_pattern ||
            (workspaceEvent.recurrence
              ? JSON.stringify(workspaceEvent.recurrence)
              : null),
          recurrence_end_date: workspaceEvent.recurrence_end_date,
          // Default invitation status should use repository/schema enum ('pending')
          invitation_status: "pending",
          event_type: "workspace",
          meeting_type: workspaceEvent.meeting_type,
          color: workspaceEvent.color,
          location: workspaceEvent.location,
          is_all_day: workspaceEvent.is_all_day,
          is_cancelled: workspaceEvent.is_cancelled,
          created_at: new Date(),
          updated_at: new Date(),
        };

        await UserCalendarEventsRepository.upsertByUserAndSource(
          member.user_id,
          "workspace",
          workspaceEvent.event_id,
          payload,
        );
      }

      console.log(
        `[WorkspaceSync] Successfully synced to ${members.length} members.`,
      );
    } catch (error) {
      console.error(
        "[WorkspaceSync] Failed to sync workspace event:",
        error.message,
      );
    }
  }

  /**
   * حذف جميع نسخ الحدث من التقويمات الشخصية للأعضاء.
   * @param {uuid} workspaceEventId - ID الحدث الأصلي في مساحة العمل.
   */
  static async deleteWorkspaceEventFromMembers(workspaceEventId) {
    try {
      await UserCalendarEventsRepository.deleteBySource(
        workspaceEventId,
        "workspace",
      );

      console.log(
        `[WorkspaceSync] Successfully deleted events linked to source ID: ${workspaceEventId}`,
      );
    } catch (error) {
      console.error(
        "[WorkspaceSync] Failed to delete workspace event from members:",
        error.message,
      );
    }
  }

  /**
   * التحقق من صلاحية المستخدم لتعديل حدث في مساحة العمل
   * @param {uuid} userId - ID المستخدم
   * @param {uuid} workspaceId - ID مساحة العمل
   * @returns {boolean} - true إذا كان لديه صلاحية التعديل
   */
  static async canUserModifyWorkspaceEvent(userId, workspaceId) {
    try {
      const member = await WorkspaceMembersRepository.findActiveMember(
        workspaceId,
        userId,
      );

      if (!member) return false;

      // المالكون والإداريون يمكنهم دائمًا التعديل
      if (member.role === "owner" || member.role === "admin") {
        return true;
      }

      // التحقق من الصلاحيات المخصصة إذا كانت موجودة
      if (member.permissions && member.permissions.canModifyEvents) {
        return true;
      }

      return false;
    } catch (error) {
      console.error(
        "[WorkspaceSync] Error checking user permissions:",
        error.message,
      );
      return false;
    }
  }

  /**
   * إنشاء حدث جديد في تقويم مساحة العمل
   * @param {object} eventData - بيانات الحدث الجديد
   * @param {uuid} userId - ID المستخدم المنشئ
   * @returns {object} - الحدث المنشأ أو خطأ
   */
  static async createWorkspaceEvent(eventData, userId) {
    try {
      // التحقق من صلاحية المستخدم
      const canModify = await this.canUserModifyWorkspaceEvent(
        userId,
        eventData.workspace_id,
      );
      if (!canModify) {
        throw new Error(
          "User does not have permission to create events in this workspace",
        );
      }

      // Normalize incoming date fields to UTC Date objects
      const normalizedStart = eventData.start_time
        ? new Date(eventData.start_time)
        : null;
      const normalizedEnd = eventData.end_time
        ? new Date(eventData.end_time)
        : null;
      const normalizedRecurrenceEnd = eventData.recurrence_end_date
        ? new Date(eventData.recurrence_end_date)
        : null;

      // إضافة بيانات الإنشاء
      const eventWithCreator = {
        ...eventData,
        start_time: normalizedStart,
        end_time: normalizedEnd,
        recurrence_end_date: normalizedRecurrenceEnd,
        created_by: userId,
        created_at: new Date(),
        updated_at: new Date(),
      };

      const newEvent =
        await WorkspaceCalendarRepository.create(eventWithCreator);

      // مزامنة الحدث مع أعضاء مساحة العمل
      await this.syncWorkspaceEventToMembers(newEvent);

      console.log(
        `[WorkspaceSync] Successfully created workspace event: ${newEvent.event_id}`,
      );
      return newEvent;
    } catch (error) {
      console.error(
        "[WorkspaceSync] Failed to create workspace event:",
        error.message,
      );
      throw error;
    }
  }

  /**
   * تحديث حدث موجود في تقويم مساحة العمل
   * @param {uuid} eventId - ID الحدث المراد تحديثه
   * @param {object} updates - البيانات المحدثة
   * @param {uuid} userId - ID المستخدم المحدث
   * @returns {object} - الحدث المحدث أو خطأ
   */
  static async updateWorkspaceEvent(eventId, updates, userId) {
    try {
      // جلب الحدث الحالي للتحقق من workspace_id
      const currentEvent = await WorkspaceCalendarRepository.findById(eventId);

      if (!currentEvent) throw new Error("Event not found");

      // التحقق من صلاحية المستخدم
      const canModify = await this.canUserModifyWorkspaceEvent(
        userId,
        currentEvent.workspace_id,
      );
      if (!canModify) {
        throw new Error(
          "User does not have permission to update events in this workspace",
        );
      }

      // Normalize date fields and add timestamp
      if (updates.start_time)
        updates.start_time = new Date(updates.start_time).toISOString();
      if (updates.end_time)
        updates.end_time = new Date(updates.end_time).toISOString();
      if (updates.recurrence_end_date)
        updates.recurrence_end_date = new Date(
          updates.recurrence_end_date,
        ).toISOString();

      // إضافة بيانات التحديث
      const updatesWithTimestamp = {
        ...updates,
        updated_at: new Date().toISOString(),
      };

      const updatedEvent = await WorkspaceCalendarRepository.update(
        eventId,
        updatesWithTimestamp,
      );

      // مزامنة التحديثات مع أعضاء مساحة العمل
      await this.syncWorkspaceEventToMembers(updatedEvent);

      console.log(
        `[WorkspaceSync] Successfully updated workspace event: ${eventId}`,
      );
      return updatedEvent;
    } catch (error) {
      console.error(
        "[WorkspaceSync] Failed to update workspace event:",
        error.message,
      );
      throw error;
    }
  }

  /**
   * حذف حدث من تقويم مساحة العمل
   * @param {uuid} eventId - ID الحدث المراد حذفه
   * @param {uuid} userId - ID المستخدم الحاذف
   * @returns {boolean} - true إذا تم الحذف بنجاح
   */
  static async deleteWorkspaceEvent(eventId, userId) {
    try {
      // جلب الحدث الحالي للتحقق من workspace_id
      const currentEvent = await WorkspaceCalendarRepository.findById(eventId);

      if (!currentEvent) throw new Error("Event not found");

      // التحقق من صلاحية المستخدم
      const canModify = await this.canUserModifyWorkspaceEvent(
        userId,
        currentEvent.workspace_id,
      );
      if (!canModify) {
        throw new Error(
          "User does not have permission to delete events from this workspace",
        );
      }

      // حذف الحدث من تقويمات الأعضاء أولاً
      await this.deleteWorkspaceEventFromMembers(eventId);

      // ثم حذف الحدث من تقويم مساحة العمل
      await WorkspaceCalendarRepository.delete(eventId);

      console.log(
        `[WorkspaceSync] Successfully deleted workspace event: ${eventId}`,
      );
      return true;
    } catch (error) {
      console.error(
        "[WorkspaceSync] Failed to delete workspace event:",
        error.message,
      );
      throw error;
    }
  }

  /**
   * جلب أحداث مساحة العمل لعضو معين
   * @param {uuid} workspaceId - ID مساحة العمل
   * @param {uuid} userId - ID المستخدم
   * @param {object} options - خيارات إضافية (تاريخ البدء، تاريخ النهاية، إلخ)
   * @returns {array} - قائمة الأحداث
   */
  static async getWorkspaceEvents(workspaceId, userId, options = {}) {
    try {
      let events = [];

      if (options.startDate || options.endDate) {
        const start = options.startDate || new Date(0).toISOString();
        const end = options.endDate || new Date(8640000000000000).toISOString();
        events = await WorkspaceCalendarRepository.findByWorkspaceAndDateRange(
          workspaceId,
          start,
          end,
        );
      } else {
        events =
          await WorkspaceCalendarRepository.findByWorkspaceId(workspaceId);
      }

      console.log(
        `[WorkspaceSync] Retrieved ${
          events?.length || 0
        } events for workspace: ${workspaceId}`,
      );
      return events || [];
    } catch (error) {
      console.error(
        "[WorkspaceSync] Failed to get workspace events:",
        error.message,
      );
      throw error;
    }
  }
}

export default WorkspaceCalendarService;
