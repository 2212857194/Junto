// server/src/controllers/calendarController.js
import RecurringEventsService from "../services/calendar/recurringEventsService.js";
import WorkspaceCalendarService from "../services/calendar/WorkspaceCalendarService.js";
import GoogleCalendarService from "../services/calendar/googleCalendarService.js";
import googleCalendarConfig from "../config/google-calendar.js";
import CalendarSyncManager from "../services/calendar/calendarSyncManager.js";

// استيراد Repositories
import { CalendarIntegrationsRepository } from "../infra/drizzle/repositories/index.js";
import { WorkspaceCalendarRepository } from "../infra/drizzle/repositories/index.js";
import { WorkspaceMembersRepository } from "../infra/drizzle/repositories/index.js";
import { UserCalendarEventsRepository } from "../infra/drizzle/repositories/index.js";
import { UserCloudTokensRepository } from "../infra/drizzle/repositories/index.js";
import { EventParticipantsRepository } from "../infra/drizzle/repositories/index.js";
import RoomsRepository from "../infra/drizzle/repositories/RoomsRepository.js";
import { PersonalRoomsRepository } from "../infra/drizzle/repositories/index.js";

class CalendarController {
  /**
   * الخطوة 5: تطبيق الفصل الزمني (Upcoming vs Past) والترتيب النهائي
   */
  sortAndSegmentEvents(events) {
    const now = new Date();
    const upcomingEvents = [];
    const pastEvents = [];

    for (const event of events) {
      const startTime = new Date(event.start_time);
      if (startTime >= now) {
        upcomingEvents.push(event);
      } else {
        pastEvents.push(event);
      }
    }

    // القادمة: ترتيب تصاعدي (الأقرب للوقت الحالي أولاً)
    upcomingEvents.sort(
      (a, b) => new Date(a.start_time) - new Date(b.start_time),
    );

    // السابقة: ترتيب تنازلي (الأحدث من الماضي أولاً)
    pastEvents.sort((a, b) => new Date(b.start_time) - new Date(a.start_time));

    return {
      upcoming: upcomingEvents,
      past: pastEvents,
      totalCount: events.length,
    };
  }

  async getGoogleIntegrationStatus(userId) {
    if (!userId) {
      console.warn("User ID is missing for integration status check.");
      return false;
    }

    try {
      const integration =
        await CalendarIntegrationsRepository.findByUserIdAndProvider(
          userId,
          "google",
        );

      // إرجاع 'صحيح' إذا تم العثور على تكامل وكان نشطاً
      return !!integration && integration.is_active;
    } catch (error) {
      console.error("❌ Error fetching Google integration status:", error);
      return false;
    }
  }

  async getCalendarPage(req, res) {
    try {
      const userId = req.user.id;

      // Fetch detailed integration info (do not use as a gate to hide local calendar)
      const integration =
        await CalendarIntegrationsRepository.findByUserIdAndProvider(
          userId,
          "google",
        );

      // جلب بيانات إضافية إذا لزم
      const userData = {
        id: req.user.id,
        email: req.user.email,
        name: req.user.user_metadata?.name || req.user.email,
      };

      // Pass down user settings from middleware (timezone, language, etc.)
      const userSettings = res.locals.appSettings || {};

      res.render("pages/user-dashboard/pages/calendar", {
        title: "Junto - Calendar",
        user: req.user,
        userData: userData,
        hasGoogleIntegration: !!(integration && integration.is_active),
        integration: integration || null,
        userSettings,
      });
    } catch (error) {
      console.error("Error in getCalendarPage:", error);
      res.status(500).render("pages/errors/500", {
        user: req.user,
        message: "Failed to load calendar page",
      });
    }
  }

  async getEvents(req, res) {
    const { start_date, end_date, workspace_id } = req.query;
    const userId = req.user.id;

    if (!userId) {
      const msg =
        res && typeof res.__ === "function"
          ? res.__("user_id_required")
          : "User ID is required";
      if (req.accepts("html")) {
        return res
          .status(401)
          .render("pages/errors/401", { user: req.user, message: msg });
      }
      return res.status(401).json({ error: msg });
    }

    if (!start_date || !end_date) {
      const msg =
        res && typeof res.__ === "function"
          ? res.__("start_end_date_required")
          : "Start date and end date are required";
      if (req.accepts("html")) {
        return res
          .status(400)
          .render("pages/errors/400", { user: req.user, message: msg });
      }
      return res.status(400).json({ error: msg });
    }

    try {
      let events = [];

      // Normalize start/end to Date objects in UTC
      const startObj = new Date(start_date);
      const endObj = new Date(end_date);

      if (workspace_id && workspace_id !== "all") {
        // ------------------------------------------------
        // المسار الثاني: تقويم مساحة العمل (Segmentation)
        // ------------------------------------------------

        // 1. التحقق من العضوية باستخدام Repository
        const isMember = await WorkspaceMembersRepository.findActiveMember(
          workspace_id,
          userId,
        );

        if (!isMember) {
          const msg =
            res && typeof res.__ === "function"
              ? res.__("not_workspace_member")
              : "Not a member of this workspace";
          return res.status(403).json({ error: msg });
        }

        // 2. الاستعلام من workspace_calendar باستخدام Repository
        events = await WorkspaceCalendarRepository.findByWorkspaceAndDateRange(
          workspace_id,
          startObj,
          endObj,
        );
      } else {
        // ------------------------------------------------
        // المسار الأول: التقويم الشخصي (Unification & Segmentation)
        // ------------------------------------------------

        // 1. الاستعلام الأولي (توحيد الأحداث من جميع المصادر)
        events = await UserCalendarEventsRepository.findByUserIdAndDateRange(
          userId,
          startObj,
          endObj,
        );

        // 2. تصفية القبول (تطبيق الشرط الدقيق)
        events = events.filter(
          (event) =>
            event.source_type === "personal" ||
            event.source_type === "workspace" ||
            event.invitation_status === "accepted",
        );
      }

      // 3. معالجة التكرار (توليد النسخ) - مشتركة لكلا المسارين
      const processedEvents = RecurringEventsService.processRecurringEvents(
        events,
        start_date,
        end_date,
      );

      // 4. تطبيق الفصل الزمني والترتيب (Upcoming vs Past)
      const segmentedEvents = this.sortAndSegmentEvents(processedEvents);

      // 5. ✅ التصحيح: إضافة جملة الإرجاع النهائية للبيانات المجهزة
      return res.status(200).json(segmentedEvents);
    } catch (error) {
      console.error("❌ Error in getEvents:", error);
      const msg =
        res && typeof res.__ === "function"
          ? res.__("internal_server_error")
          : "Internal server error";

      // ✅ التأكد من إرجاع استجابة 500 في حالة الخطأ
      return res.status(500).json({ error: msg, details: error.message });
    }
  }

  /**
   * إنشاء حدث جديد في تقويم مساحة العمل
   */
  async createWorkspaceEvent(req, res) {
    const { workspace_id } = req.params;
    const eventData = req.body;
    const userId = req.user.id;

    if (!workspace_id) {
      const msg =
        res && typeof res.__ === "function"
          ? res.__("workspace_id_required")
          : "Workspace ID is required";
      return res.status(400).json({ error: msg });
    }

    try {
      // التحقق من صلاحية المستخدم باستخدام Repository
      const member = await WorkspaceMembersRepository.findActiveMember(
        workspace_id,
        userId,
      );

      if (!member) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("not_workspace_member")
            : "You are not a member of this workspace";
        return res.status(403).json({ error: msg });
      }

      // التحقق من الدور: فقط owner, admin, moderator يمكنهم إنشاء الأحداث
      const allowedRoles = ["owner", "admin", "moderator"];
      const hasCustomPermission =
        member.permissions?.can_create_events === true;

      if (!allowedRoles.includes(member.role) && !hasCustomPermission) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("no_permission_create_events")
            : "You don't have permission to create events in this workspace";
        return res.status(403).json({ error: msg });
      }

      // Sanitise and normalise incoming fields before DB insert
      const isValidUUID = (v) =>
        typeof v === "string" &&
        /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(
          v,
        );

      const sanitized = { ...eventData };
      // workspace_id must be the route param
      sanitized.workspace_id = workspace_id;

      // created_by = current user id
      sanitized.created_by = userId;

      // room_id, parent_event_id should be either valid UUID or null
      if (sanitized.room_id && !isValidUUID(sanitized.room_id)) {
        console.warn(
          "createWorkspaceEvent: invalid room_id provided, clearing it:",
          sanitized.room_id,
        );
        sanitized.room_id = null;
      }
      if (
        sanitized.parent_event_id &&
        !isValidUUID(sanitized.parent_event_id)
      ) {
        console.warn(
          "createWorkspaceEvent: invalid parent_event_id provided, clearing it:",
          sanitized.parent_event_id,
        );
        sanitized.parent_event_id = null;
      }

      // recurrence_pattern should be string or null
      if (typeof sanitized.recurrence_pattern === "undefined")
        sanitized.recurrence_pattern = null;

      // is_recurring coercion
      if (typeof sanitized.is_recurring !== "boolean")
        sanitized.is_recurring = !!sanitized.is_recurring;

      // timestamps
      sanitized.created_at = new Date().toISOString();
      sanitized.updated_at = new Date().toISOString();

      const completeEventData = sanitized;

      // إدخال الحدث باستخدام Repository
      const event = await WorkspaceCalendarRepository.create(completeEventData);

      if (!event) {
        throw new Error("Failed to create workspace event");
      }

      // مزامنة الحدث مع التقويمات الشخصية للأعضاء
      await WorkspaceCalendarService.syncWorkspaceEventToMembers(event);

      return res.status(201).json(event);
    } catch (error) {
      console.error("❌ Error creating workspace event:", error);
      const msg =
        res && typeof res.__ === "function"
          ? res.__("internal_server_error")
          : "Internal server error";
      return res.status(500).json({ error: msg });
    }
  }

  /**
   * تحديث حدث في تقويم مساحة العمل
   */
  async updateWorkspaceEvent(req, res) {
    const { event_id } = req.params;
    const eventData = req.body;
    const userId = req.user.id;

    if (!event_id) {
      const msg =
        res && typeof res.__ === "function"
          ? res.__("event_id_required")
          : "Event ID is required";
      return res.status(400).json({ error: msg });
    }

    try {
      // جلب الحدث أولاً للتحقق من مساحة العمل وصاحبها
      const existingEvent =
        await WorkspaceCalendarRepository.findById(event_id);

      if (!existingEvent) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("event_not_found")
            : "Event not found";
        return res.status(404).json({ error: msg });
      }

      // التحقق من العضوية والدور في مساحة العمل
      const member = await WorkspaceMembersRepository.findActiveMember(
        existingEvent.workspace_id,
        userId,
      );

      if (!member) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("not_workspace_member")
            : "You are not a member of this workspace";
        return res.status(403).json({ error: msg });
      }

      // فقط منشئ الحدث أو المالك أو المسؤول يمكنهم التعديل
      const allowedRoles = ["owner", "admin"];
      const hasCustomPermission = member.permissions?.can_edit_events === true;
      const isEventCreator = existingEvent.created_by === userId;

      if (
        !isEventCreator &&
        !allowedRoles.includes(member.role) &&
        !hasCustomPermission
      ) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("no_permission_edit_event")
            : "You don't have permission to update this event";
        return res.status(403).json({ error: msg });
      }

      // تحديث الحدث باستخدام Repository
      // sanitize update payload
      const isValidUUID = (v) =>
        typeof v === "string" &&
        /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(
          v,
        );
      const normalizedUpdate = { ...eventData };
      if (normalizedUpdate.room_id && !isValidUUID(normalizedUpdate.room_id)) {
        console.warn(
          "updateWorkspaceEvent: invalid room_id provided, clearing it:",
          normalizedUpdate.room_id,
        );
        normalizedUpdate.room_id = null;
      }
      if (
        normalizedUpdate.parent_event_id &&
        !isValidUUID(normalizedUpdate.parent_event_id)
      ) {
        console.warn(
          "updateWorkspaceEvent: invalid parent_event_id provided, clearing it:",
          normalizedUpdate.parent_event_id,
        );
        normalizedUpdate.parent_event_id = null;
      }
      if (typeof normalizedUpdate.is_recurring !== "boolean")
        normalizedUpdate.is_recurring = !!normalizedUpdate.is_recurring;
      normalizedUpdate.updated_at = new Date().toISOString();

      const event = await WorkspaceCalendarRepository.update(
        event_id,
        normalizedUpdate,
      );

      if (!event) {
        throw new Error("Failed to update workspace event");
      }

      // مزامنة التحديث مع التقويمات الشخصية للأعضاء
      await WorkspaceCalendarService.syncWorkspaceEventToMembers(event);

      return res.status(200).json(event);
    } catch (error) {
      console.error("❌ Error updating workspace event:", error);
      const msg =
        res && typeof res.__ === "function"
          ? res.__("internal_server_error")
          : "Internal server error";
      return res.status(500).json({ error: msg });
    }
  }

  /**
   * حذف حدث من تقويم مساحة العمل
   */
  async deleteWorkspaceEvent(req, res) {
    const { event_id } = req.params;
    const userId = req.user.id;

    if (!event_id) {
      const msg =
        res && typeof res.__ === "function"
          ? res.__("event_id_required")
          : "Event ID is required";
      return res.status(400).json({ error: msg });
    }

    try {
      // جلب الحدث أولاً للتحقق من مساحة العمل وصاحبها
      const existingEvent =
        await WorkspaceCalendarRepository.findById(event_id);

      if (!existingEvent) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("event_not_found")
            : "Event not found";
        return res.status(404).json({ error: msg });
      }

      // التحقق من العضوية والدور في مساحة العمل
      const member = await WorkspaceMembersRepository.findActiveMember(
        existingEvent.workspace_id,
        userId,
      );

      if (!member) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("not_workspace_member")
            : "You are not a member of this workspace";
        return res.status(403).json({ error: msg });
      }

      // فقط منشئ الحدث أو المالك أو المسؤول يمكنهم الحذف
      const allowedRoles = ["owner", "admin"];
      const hasCustomPermission =
        member.permissions?.can_delete_events === true;
      const isEventCreator = existingEvent.created_by === userId;

      if (
        !isEventCreator &&
        !allowedRoles.includes(member.role) &&
        !hasCustomPermission
      ) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("no_permission_delete_event")
            : "You don't have permission to delete this event";
        return res.status(403).json({ error: msg });
      }

      // حذف الحدث باستخدام Repository
      await WorkspaceCalendarRepository.delete(event_id);

      // حذف الحدث من التقويمات الشخصية للأعضاء
      await WorkspaceCalendarService.deleteWorkspaceEventFromMembers(event_id);

      const msg =
        res && typeof res.__ === "function"
          ? res.__("event_deleted_success")
          : "Event deleted successfully";
      return res.status(200).json({ message: msg });
    } catch (error) {
      console.error("❌ Error deleting workspace event:", error);
      const msg =
        res && typeof res.__ === "function"
          ? res.__("internal_server_error")
          : "Internal server error";
      return res.status(500).json({ error: msg });
    }
  }

  async createEvent(req, res) {
    try {
      const eventData = req.body;
      const userId = req.user.id;
      const isWorkspaceEvent = !!eventData.workspace_id;

      // 1. التحقق من الحقول المطلوبة
      const requiredFields = ["title", "start_time", "end_time", "event_type"];
      const missingFields = requiredFields.filter((field) => !eventData[field]);

      if (missingFields.length > 0) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("missing_required_fields")
            : "Missing required fields";
        if (req.accepts("html")) {
          return res
            .status(400)
            .render("pages/errors/400", { user: req.user, message: msg });
        }
        return res.status(400).json({ error: msg, missing: missingFields });
      }

      let finalResponseEvent;

      if (isWorkspaceEvent) {
        // ===================================
        // ✅ المسار الصحيح: تقويم مساحة العمل - استخدام الخدمة
        // ===================================
        console.log("Creating workspace event using service...");

        finalResponseEvent =
          await WorkspaceCalendarService.createWorkspaceEvent(
            eventData,
            userId,
          );

        // If participants provided for a workspace event, persist them
        if (
          Array.isArray(eventData.participants) &&
          eventData.participants.length > 0
        ) {
          try {
            for (const p of eventData.participants) {
              const participantPayload = {
                event_id: finalResponseEvent.event_id,
                user_id: p.user_id || null,
                guest_email: p.guest_email || null,
                participant_role: p.participant_role || "attendee",
                invitation_status: p.invitation_status || "pending",
                created_at: new Date(),
              };
              await EventParticipantsRepository.create(participantPayload);
            }
          } catch (e) {
            console.warn(
              "Failed to persist workspace participants (non-fatal):",
              e,
            );
          }
        }

        // compute transient meeting status
        finalResponseEvent.meeting_status = (() => {
          if (finalResponseEvent.is_cancelled) return "cancelled";
          const now = new Date();
          const s = new Date(finalResponseEvent.start_time);
          const e = new Date(finalResponseEvent.end_time);
          if (now < s) return "scheduled";
          if (now >= s && now <= e) return "in-progress";
          return "finished";
        })();
      } else {
        // ===================================
        // ✅ المسار الافتراضي: التقويم الشخصي
        // ===================================
        // Normalize incoming datetime inputs to UTC Date objects before inserting
        const normalizedStart = eventData.start_time
          ? new Date(eventData.start_time)
          : null;
        const normalizedEnd = eventData.end_time
          ? new Date(eventData.end_time)
          : null;
        const normalizedRecurrenceEnd = eventData.recurrence_end_date
          ? new Date(eventData.recurrence_end_date)
          : null;

        const eventToInsert = {
          ...eventData,
          user_id: userId,
          source_type: eventData.source_type || "manual",
          source_id: userId,
          start_time: normalizedStart,
          end_time: normalizedEnd,
          recurrence_end_date: normalizedRecurrenceEnd,
          created_at: new Date(),
          updated_at: new Date(),
          is_recurring: eventData.is_recurring || false,
          is_all_day: eventData.is_all_day || false,
          is_cancelled: eventData.is_cancelled || false,
          workspace_id: null,
          description: eventData.description || "",
          location: eventData.location || null,
          meeting_type: eventData.meeting_type || null,
          color: eventData.color || null,
          // default meeting_status (will be computed/persisted)
          meeting_status: eventData.meeting_status || "scheduled",
        };

        // If room_id provided, validate and attach room metadata snapshot
        if (eventData.room_id) {
          // Try to resolve room by id (only if looks like a UUID), then by slug, then via personal_rooms -> rooms
          let room = null;
          const possible = String(eventData.room_id || "").trim();
          const isUuid =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/i.test(
              possible,
            );
          if (isUuid) {
            try {
              room = await RoomsRepository.findById(possible);
            } catch (e) {
              // If the DB driver throws on invalid uuid types, swallow and continue to slug resolution
              room = null;
            }
          }

          if (!room) {
            // try resolving as slug in rooms table
            try {
              room = await RoomsRepository.findBySlug(possible);
            } catch (e) {
              // ignore
            }
          }

          if (!room) {
            // try resolving via personal_rooms table (room_slug -> rooms.created_by + is_personal_room)
            try {
              const prs = await PersonalRoomsRepository.findMany({
                where: { room_slug: eventData.room_id },
                limit: 1,
              });
              if (prs && prs[0]) {
                const personalRoom = prs[0];
                const roomsArr = await RoomsRepository.findMany({
                  where: {
                    created_by: personalRoom.user_id,
                    is_personal_room: true,
                  },
                  limit: 1,
                });
                room = roomsArr && roomsArr[0];
              }
            } catch (e) {
              // ignore
            }
          }

          if (!room) {
            // If the provided identifier didn't resolve, fall back to the current user's personal room.
            // Use repositories only: try PersonalRoomsRepository for current user, then find or create a rooms entry.
            try {
              const prs = await PersonalRoomsRepository.findMany({
                where: { user_id: userId },
                limit: 1,
              });
              let personalRoom = prs && prs[0];

              // If user has no personal_room row, create one now using repository
              if (!personalRoom) {
                const username =
                  req.user.user_metadata?.full_name ||
                  req.user.email ||
                  `user-${String(userId).slice(0, 8)}`;
                // generate a safe slug similar to personalRoomController logic
                let slug = String(username)
                  .toLowerCase()
                  .trim()
                  .replace(/[^a-z0-9._-]/g, "")
                  .replace(/\.+/g, ".")
                  .replace(/(^\.|\.$)/g, "")
                  .replace(/-+/g, "-")
                  .replace(/(^-|-$)/g, "");
                if (!slug)
                  slug = `user${String(userId)
                    .replace(/-/g, "")
                    .substring(0, 12)}`;

                const roomData = {
                  user_id: userId,
                  room_slug: slug,
                  room_settings: {
                    password_enabled: false,
                    password: "",
                    permissions: "open",
                    audio_enabled: true,
                    video_enabled: true,
                    waiting_room_enabled: false,
                    mute_on_join: false,
                    hide_video_on_join: false,
                    max_participants: 100,
                    allow_guests: true,
                    recording_enabled: false,
                    chat_enabled: true,
                  },
                  is_active: true,
                  participant_count: 0,
                  created_at: new Date(),
                  updated_at: new Date(),
                };

                personalRoom = await PersonalRoomsRepository.create(roomData);
              }

              // Now try to find an associated rooms record (is_personal_room) for this user
              const roomsArr = await RoomsRepository.findMany({
                where: { created_by: userId, is_personal_room: true },
                limit: 1,
              });
              let associatedRoom = roomsArr && roomsArr[0];

              // If no rooms entry exists, create a new personal room record in rooms table
              if (!associatedRoom) {
                const roomCreateData = {
                  created_by: userId,
                  title:
                    personalRoom.title ||
                    req.user.user_metadata?.full_name ||
                    req.user.email ||
                    "Personal Room",
                  is_personal_room: true,
                  is_active: true,
                  is_public: false,
                  host_video_on_join: true,
                  participant_video_on_join: true,
                  meeting_type: "online",
                  slug:
                    personalRoom.room_slug ||
                    `user-${String(userId).slice(0, 8)}`,
                  created_at: new Date(),
                  updated_at: new Date(),
                };

                associatedRoom = await RoomsRepository.create(roomCreateData);
              }

              // bind the newly found/created room
              room = associatedRoom;
            } catch (e) {
              return res
                .status(400)
                .json({ error: "Invalid room_id provided" });
            }
          }

          // Preserve room binding and include settings snapshot in attachments
          eventToInsert.room_id = room.room_id;
          eventToInsert.meeting_type =
            eventToInsert.meeting_type || room.meeting_type || null;
          eventToInsert.attachments = Object.assign(
            {},
            eventToInsert.attachments || {},
            {
              room_settings: {
                host_video_on_join: room.host_video_on_join,
                participant_video_on_join: room.participant_video_on_join,
                waiting_room_enabled: room.waiting_room_enabled || false,
                require_passcode: room.require_passcode || false,
                physical_location: room.physical_location || null,
                slug: room.slug || null,
              },
            },
          );
        }

        finalResponseEvent =
          await UserCalendarEventsRepository.create(eventToInsert);

        if (!finalResponseEvent) {
          throw new Error("Failed to create user calendar event");
        }

        // If participants were provided, persist them so 'My Meetings' filters work
        if (
          Array.isArray(eventData.participants) &&
          eventData.participants.length > 0
        ) {
          try {
            for (const p of eventData.participants) {
              const participantPayload = {
                event_id: finalResponseEvent.event_id,
                user_id: p.user_id || null,
                guest_email: p.guest_email || null,
                participant_role: p.participant_role || "attendee",
                invitation_status: p.invitation_status || "pending",
                created_at: new Date(),
              };
              await EventParticipantsRepository.create(participantPayload);
            }
          } catch (e) {
            console.warn("Failed to persist participants (non-fatal):", e);
          }
        }

        // Optional: Sync with external calendars
        try {
          await this.syncEventToExternalCalendars(finalResponseEvent, userId);
        } catch (syncError) {
          console.error(
            "Sync error (non-critical) for personal event:",
            syncError,
          );
        }
      }

      // Augment response with participants and computed meeting_status
      try {
        const participants = await EventParticipantsRepository.findMany({
          event_id: finalResponseEvent.event_id,
        });
        finalResponseEvent.participants = participants || [];
      } catch (e) {
        finalResponseEvent.participants = [];
      }

      const computeStatus = (ev) => {
        if (ev.is_cancelled) return "cancelled";
        const now = new Date();
        const s = new Date(ev.start_time);
        const e = new Date(ev.end_time);
        if (now < s) return "scheduled";
        if (now >= s && now <= e) return "in-progress";
        return "finished";
      };

      finalResponseEvent.meeting_status = computeStatus(finalResponseEvent);

      // 3. الرد الناجح
      res.status(201).json(finalResponseEvent);
    } catch (error) {
      console.error("Error creating event:", error);

      // معالجة خطأ "عدم وجود إذن"
      if (error.message.includes("User does not have permission")) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("no_permission_create_events")
            : "You don't have permission to create events in this workspace";
        return res.status(403).json({ error: msg, details: error.message });
      }

      // Handle Google invalid_grant (refresh token expired/revoked)
      try {
        const respData = error?.response?.data || {};
        if (
          error.code === "invalid_grant" ||
          respData.error === "invalid_grant"
        ) {
          const msg =
            res && typeof res.__ === "function"
              ? res.__("calendar_integration_needs_reconnect")
              : "Google calendar integration expired or revoked. Please reconnect your Google account in Calendar settings.";
          return res
            .status(400)
            .json({ error: "google_invalid_grant", message: msg });
        }
      } catch (inner) {
        /* ignore */
      }

      // معالجة الأخطاء العامة
      res.status(500).json({
        error: "Internal server error",
        details: error.message,
      });
    }
  }

  async updateEvent(req, res) {
    try {
      const eventId = req.params.id;
      const eventData = req.body;
      const userId = req.user.id;

      // Normalize datetime fields if present (use Date objects for DB mapping)
      if (eventData.start_time)
        eventData.start_time = new Date(eventData.start_time);
      if (eventData.end_time) eventData.end_time = new Date(eventData.end_time);
      if (eventData.recurrence_end_date)
        eventData.recurrence_end_date = new Date(eventData.recurrence_end_date);

      eventData.updated_at = new Date();

      const existingEvent =
        await UserCalendarEventsRepository.findByIdAndUserId(eventId, userId);

      if (!existingEvent) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("event_not_found")
            : "Event not found";
        if (req.accepts("html")) {
          return res
            .status(404)
            .render("pages/errors/404", { user: req.user, message: msg });
        }
        return res.status(404).json({ error: msg });
      }

      const event = await UserCalendarEventsRepository.update(
        eventId,
        eventData,
      );

      if (!event) {
        throw new Error("Failed to update event");
      }

      res.json(event);
    } catch (error) {
      console.error("Error updating event:", error);
      const msg =
        res && typeof res.__ === "function"
          ? res.__("internal_server_error")
          : "Internal server error";
      if (req.accepts("html")) {
        return res
          .status(500)
          .render("pages/errors/500", { user: req.user, message: msg });
      }
      return res.status(500).json({ error: msg });
    }
  }

  async deleteEvent(req, res) {
    try {
      const eventId = req.params.id;
      const userId = req.user.id;

      const existingEvent =
        await UserCalendarEventsRepository.findByIdAndUserId(eventId, userId);

      if (!existingEvent) {
        const msg =
          res && typeof res.__ === "function"
            ? res.__("event_not_found")
            : "Event not found";
        if (req.accepts("html")) {
          return res
            .status(404)
            .render("pages/errors/404", { user: req.user, message: msg });
        }
        return res.status(404).json({ error: msg });
      }

      await UserCalendarEventsRepository.cancel(eventId, {
        is_cancelled: true,
        cancellation_reason: "User deleted",
        // pass a Date object (Drizzle expects Date for timestamp columns)
        updated_at: new Date(),
      });

      if (req.accepts("html")) {
        // Prepare same template context as getCalendarPage to avoid missing vars
        const userId = req.user?.id;
        const integration =
          await CalendarIntegrationsRepository.findByUserIdAndProvider(
            userId,
            "google",
          );
        const userData = {
          id: req.user.id,
          email: req.user.email,
          name: req.user.user_metadata?.name || req.user.email,
        };
        const userSettings = res.locals.appSettings || {};

        return res.render("pages/user-dashboard/pages/calendar", {
          title: "Junto - Calendar",
          user: req.user,
          userData,
          hasGoogleIntegration: !!(integration && integration.is_active),
          integration: integration || null,
          userSettings,
          message:
            res && typeof res.__ === "function"
              ? res.__("event_deleted_success")
              : "Event deleted successfully",
        });
      }
      res.json({ message: "Event deleted successfully" });
    } catch (error) {
      console.error("Error deleting event:", error);
      const msg =
        res && typeof res.__ === "function"
          ? res.__("internal_server_error")
          : "Internal server error";
      if (req.accepts("html")) {
        return res
          .status(500)
          .render("pages/errors/500", { user: req.user, message: msg });
      }
      return res.status(500).json({ error: msg });
    }
  }

  async syncCalendar(req, res) {
    try {
      const userId = req.user.id;
      const syncManager = new CalendarSyncManager(userId);

      const startDate = new Date();
      const endDate = new Date();
      endDate.setMonth(endDate.getMonth() + 3);

      const result = await syncManager.syncCalendars(startDate, endDate);

      res.json(result);
    } catch (error) {
      console.error("Error syncing calendar:", error);
      const msg =
        res && typeof res.__ === "function"
          ? res.__("internal_server_error")
          : "Internal server error";
      if (req.accepts("html")) {
        return res
          .status(500)
          .render("pages/errors/500", { user: req.user, message: msg });
      }
      return res.status(500).json({ error: msg });
    }
  }

  async syncEventToExternalCalendars(event, userId) {
    try {
      console.log(
        "🔄 Starting external calendar sync for event:",
        event.event_id,
      );

      // استخدام Repository للاستعلام عن التكاملات
      // use repository method that exists: findByUser(userId) which returns active ones by default
      const integrations = await CalendarIntegrationsRepository.findByUser(
        userId,
        { activeOnly: true },
      );

      if (!integrations || integrations.length === 0) return;

      for (const integration of integrations) {
        console.log(`🔄 Processing integration: ${integration.provider}`, {
          integration_id: integration.integration_id,
          sync_direction: integration.sync_direction,
        });

        // Accept both legacy ('push'/'pull') and canonical ('to_calendar'/'from_calendar') values
        const dir = (integration.sync_direction || "").toString().toLowerCase();
        const shouldPush =
          dir === "both" || dir === "to_calendar" || dir === "push";

        if (shouldPush) {
          try {
            await this.pushEventToExternalCalendar(event, integration);
          } catch (pushError) {
            // non-fatal
          }
        }
      }
    } catch (error) {
      console.error("❌ Error in syncEventToExternalCalendars:", error);
    }
  }

  async pushEventToExternalCalendar(event, integration) {
    try {
      console.log(`📤 Pushing event to ${integration.provider}:`, {
        event_id: event.event_id,
        title: event.title,
        integration_id: integration.integration_id,
      });

      let externalEvent;

      switch (integration.provider) {
        case "google":
          const googleService = new GoogleCalendarService(integration);
          externalEvent = await googleService.createEvent(event);

          if (externalEvent && externalEvent.id) {
            // Determine meeting/join URL if available from Google response
            const meetingUrl =
              externalEvent.hangoutLink ||
              (externalEvent.conferenceData &&
              externalEvent.conferenceData.entryPoints &&
              externalEvent.conferenceData.entryPoints.length
                ? externalEvent.conferenceData.entryPoints[0].uri
                : null) ||
              externalEvent.htmlLink ||
              null;

            // Update the local event with external sync metadata and join URL if present
            const updatePayload = {
              external_calendar_id: externalEvent.id,
              external_calendar_type: "google",
              last_synced_at: new Date(),
            };
            if (meetingUrl) {
              // prefer to store join URL in location and also merge into attachments
              updatePayload.location = meetingUrl;
              // merge attachments if exists
              try {
                const attachments = event.attachments || {};
                attachments.external_meeting =
                  attachments.external_meeting || {};
                attachments.external_meeting.url = meetingUrl;
                updatePayload.attachments = attachments;
              } catch (e) {
                updatePayload.attachments = {
                  external_meeting: { url: meetingUrl },
                };
              }
            }

            await UserCalendarEventsRepository.update(
              event.event_id,
              updatePayload,
            );

            console.log(
              "✅ Event updated with external_calendar_id:",
              externalEvent.id,
            );
          }
          break;

        default:
          console.log(`ℹ️ Provider ${integration.provider} not implemented`);
      }

      return externalEvent;
    } catch (error) {
      console.error(
        `❌ Error pushing event to ${integration.provider}:`,
        error,
      );
      throw error;
    }
  }

  async googleAuth(req, res) {
    try {
      // mark session so we can recover context after redirect if needed
      if (req.session) req.session.pendingCalendarOAuth = true;
      const authUrl = googleCalendarConfig.getAuthUrl();
      res.redirect(authUrl);
    } catch (error) {
      res.status(500).json({
        error: "Internal server error",
        details: error.message,
      });
    }
  }

  async googleCallback(req, res) {
    try {
      const { code, error: authError } = req.query;
      // fallback to session user if req.user is not set (preserve context across redirects)
      const userId = req.user?.id || req.session?.user?.id;

      if (!userId) {
        return res.redirect(
          "/user-dashboard/calendar?integration=error&message=missing_user",
        );
      }

      if (authError) {
        console.error("❌ OAuth error from Google:", authError);
        return res.redirect(
          "/user-dashboard/calendar?integration=error&message=" +
            encodeURIComponent(authError),
        );
      }

      if (!code) {
        console.error("❌ Authorization code missing");
        return res.redirect(
          "/user-dashboard/calendar?integration=error&message=missing_code",
        );
      }

      console.log("🔄 Exchanging authorization code for tokens...");
      const tokens = await googleCalendarConfig.getTokens(code);

      console.log("✅ Tokens received:", {
        hasAccessToken: !!tokens.access_token,
        hasRefreshToken: !!tokens.refresh_token,
        expiryDate: tokens.expiry_date,
      });

      // حفظ tokens في جدول التكاملات
      const integrationData = {
        user_id: userId,
        provider: "google",
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        token_expires_at: new Date(tokens.expiry_date),
        is_active: true,
        sync_enabled: true,
        sync_direction: "both",
        created_at: new Date(),
        updated_at: new Date(),
      };

      await CalendarIntegrationsRepository.upsert(integrationData, {
        conflictColumns: ["user_id", "provider"],
      });

      // كما نحتفظ بالتوكن في جدول UserCloudTokens لكي يستخدمه أجزاء أخرى من التطبيق
      try {
        await UserCloudTokensRepository.upsertForService(userId, "google", {
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
          expires_at: new Date(tokens.expiry_date),
          account_id: tokens.id || null,
          metadata: { scope: tokens.scope },
        });
      } catch (e) {
        // silent fail (do not block UX)
      }

      // تشغيل مزامنة أولية في الخلفية
      try {
        const syncManager = new CalendarSyncManager(userId);
        // Sync next 3 months in background
        syncManager
          .syncCalendars(
            new Date(),
            new Date(Date.now() + 1000 * 60 * 60 * 24 * 90),
          )
          .catch(() => {});
      } catch (e) {
        // ignore errors silently
      }

      res.redirect("/user-dashboard/calendar?integration=success");
    } catch (error) {
      console.error("❌ Error in Google callback:", error);
      res.redirect(
        "/user-dashboard/calendar?integration=error&message=" +
          encodeURIComponent(error.message),
      );
    }
  }

  // Route: GET /api/v1/calendar/integration-status
  async getIntegrationStatusRoute(req, res) {
    try {
      const userId = req.user && req.user.id;
      const status = await this.getGoogleIntegrationStatus(userId);
      return res.json({ hasGoogleIntegration: !!status });
    } catch (error) {
      console.error("Error in getIntegrationStatusRoute:", error);
      return res.status(500).json({ hasGoogleIntegration: false });
    }
  }

  async processRecurringEvents(events, startDate, endDate) {
    const allEvents = [];
    const start = new Date(startDate);
    const end = new Date(endDate);

    for (const event of events) {
      if (event.is_recurring) {
        const instances = RecurringEventsService.generateRecurringInstances(
          event,
          start,
          end,
        );
        allEvents.push(...instances);
      } else {
        allEvents.push(event);
      }
    }

    return allEvents.sort(
      (a, b) => new Date(a.start_time) - new Date(b.start_time),
    );
  }
}

export default new CalendarController();
