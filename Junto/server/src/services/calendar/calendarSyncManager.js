import GoogleCalendarService from "../calendar/googleCalendarService.js";
import CalendarIntegrationsRepository from "../../infra/drizzle/repositories/CalendarIntegrationsRepository.js";
import UserCalendarEventsRepository from "../../infra/drizzle/repositories/UserCalendarEventsRepository.js";

class CalendarSyncManager {
  constructor(userId) {
    this.userId = userId;
  }

  // مزامنة ثنائية الاتجاه
  async syncCalendars(startDate, endDate) {
    try {
      const integrations = await this.getActiveIntegrations();

      for (const integration of integrations) {
        // Accept both legacy ('push'/'pull') and canonical ('to_calendar'/'from_calendar') values
        const dir = (integration.sync_direction || "").toString().toLowerCase();

        const shouldPull =
          dir === "both" || dir === "from_calendar" || dir === "pull";
        const shouldPush =
          dir === "both" || dir === "to_calendar" || dir === "push";

        if (shouldPull) {
          await this.pullFromExternalCalendar(integration, startDate, endDate);
        }

        if (shouldPush) {
          await this.pushToExternalCalendar(integration, startDate, endDate);
        }

        // تحديث وقت المزامنة الأخير
        await this.updateLastSyncTime(integration.integration_id);
      }

      return { success: true, message: "Sync completed successfully" };
    } catch (error) {
      console.error("Calendar sync error:", error);
      return { success: false, error: error.message };
    }
  }

  // جلب الأحداث من التقويم الخارجي
  async pullFromExternalCalendar(integration, startDate, endDate) {
    let externalEvents = [];

    switch (integration.provider) {
      case "google":
        const googleService = new GoogleCalendarService(integration);
        externalEvents = await googleService.syncFromGoogle(startDate, endDate);
        break;
      // يمكن إضافة مزودين آخرين هنا
    }

    // معالجة وتحويل الأحداث المستلمة
    for (const externalEvent of externalEvents) {
      await this.processExternalEvent(externalEvent, integration);
    }
  }

  // دفع الأحداث إلى التقويم الخارجي
  async pushToExternalCalendar(integration, startDate, endDate) {
    const localEvents = await this.getLocalEvents(startDate, endDate);

    switch (integration.provider) {
      case "google":
        const googleService = new GoogleCalendarService(integration);
        for (const event of localEvents) {
          if (!event.external_calendar_id) {
            await googleService.createEvent(event);
          }
        }
        break;
    }
  }

  // معالجة الأحداث المستلمة من التقويم الخارجي
  async processExternalEvent(externalEvent, integration) {
    const parseDate = (val) => {
      if (!val) return null;
      try {
        return new Date(val);
      } catch (e) {
        return null;
      }
    };

    const eventData = {
      user_id: this.userId,
      source_type: "external",
      title: externalEvent.summary,
      description: externalEvent.description,
      start_time: parseDate(
        externalEvent.start.dateTime || externalEvent.start.date,
      ),
      end_time: parseDate(externalEvent.end.dateTime || externalEvent.end.date),
      event_type: "meeting",
      external_calendar_id: externalEvent.id,
      external_calendar_type: integration.provider,
      last_synced_at: new Date(),
    };

    // If the external event contains conference/join information, attach it
    try {
      const meetingUrl =
        externalEvent.hangoutLink ||
        (externalEvent.conferenceData &&
        externalEvent.conferenceData.entryPoints &&
        externalEvent.conferenceData.entryPoints.length
          ? externalEvent.conferenceData.entryPoints[0].uri
          : null) ||
        externalEvent.htmlLink ||
        null;

      if (meetingUrl) {
        eventData.location = meetingUrl;
        eventData.attachments = eventData.attachments || {};
        eventData.attachments.external_meeting = { url: meetingUrl };
      }
    } catch (e) {
      // ignore
    }

    // التحقق مما إذا كان الحدث موجوداً بالفعل (باستخدام Repository)
    const existingEvent =
      await UserCalendarEventsRepository.findByUserAndSource(
        this.userId,
        "external",
        externalEvent.id,
      );

    if (existingEvent) {
      // تحديث الحدث الموجود
      await UserCalendarEventsRepository.update(
        existingEvent.event_id,
        eventData,
      );
    } else {
      // إنشاء حدث جديد
      await UserCalendarEventsRepository.create(eventData);
    }
  }

  // الحصول على التكاملات النشطة
  async getActiveIntegrations() {
    // استخدم Repository للحصول على التكاملات ثم قم بفلترة الـ `sync_enabled`
    const integrations = await CalendarIntegrationsRepository.findByUser(
      this.userId,
      { activeOnly: true },
    );
    return (integrations || []).filter((i) => i.sync_enabled === true);
  }

  // الحصول على الأحداث المحلية
  async getLocalEvents(startDate, endDate) {
    // pass Date objects to repository to ensure proper timestamp mapping
    const events = await UserCalendarEventsRepository.findByUserIdAndDateRange(
      this.userId,
      startDate,
      endDate,
    );
    return events || [];
  }

  // تحديث وقت المزامنة الأخير
  async updateLastSyncTime(integrationId) {
    await CalendarIntegrationsRepository.updateLastSync(
      integrationId,
      new Date(),
    );
  }
}

export default CalendarSyncManager;
