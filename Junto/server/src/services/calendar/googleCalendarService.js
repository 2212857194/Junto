import googleCalendarConfig from "../../config/google-calendar.js";
import pkg from "rrule";
const { RRule } = pkg;
import CalendarIntegrationsRepository from "../../infra/drizzle/repositories/CalendarIntegrationsRepository.js";

class GoogleCalendarService {
  constructor(userIntegration) {
    this.userIntegration = userIntegration;
    this.calendar = googleCalendarConfig.getCalendarService();

    console.log("🔧 Initializing GoogleCalendarService with integration:", {
      integration_id: userIntegration.integration_id,
      has_access_token: !!userIntegration.access_token,
      has_refresh_token: !!userIntegration.refresh_token,
    });

    // تعيين بيانات الاعتماد مع تحسينات
    this.setCredentials();
  }

  setCredentials() {
    try {
      const credentials = {
        access_token: this.userIntegration.access_token,
        refresh_token: this.userIntegration.refresh_token,
      };

      if (this.userIntegration.token_expires_at) {
        credentials.expiry_date = new Date(
          this.userIntegration.token_expires_at,
        ).getTime();
      }

      console.log("🔑 Setting credentials for Google Calendar");
      googleCalendarConfig.setCredentials(credentials);
    } catch (error) {
      console.error("❌ Error setting credentials:", error);
    }
  }

  // إنشاء حدث في Google Calendar مع تحسينات
  async createEvent(eventData) {
    try {
      console.log("🎯 Creating Google Calendar event:", {
        title: eventData.title,
        start: eventData.start_time,
        end: eventData.end_time,
      });

      // إعادة تعيين البيانات الاعتماد قبل كل عملية
      this.setCredentials();

      const googleEvent = {
        summary: eventData.title,
        description: eventData.description || "",
        start: {
          dateTime: new Date(eventData.start_time).toISOString(),
          timeZone: "Africa/Tripoli",
        },
        end: {
          dateTime: new Date(eventData.end_time).toISOString(),
          timeZone: "Africa/Tripoli",
        },
      };

      // If we have an internal room slug snapshot, include a direct join URL in the description
      try {
        const baseUrl =
          process.env.APP_BASE_URL ||
          process.env.BASE_URL ||
          "http://localhost:3000";
        const roomSlug =
          eventData.attachments?.room_settings?.slug ||
          eventData.room_slug ||
          null;
        if (roomSlug) {
          const meetingUrl = `${baseUrl.replace(/\/$/, "")}/room/${roomSlug}`;
          googleEvent.description = `${googleEvent.description || ""}\n\nJoin meeting: ${meetingUrl}`;
        }
      } catch (e) {
        // do not block event creation if constructing URL fails
      }

      // إضافة الحقول الاختيارية
      if (eventData.location) {
        googleEvent.location = eventData.location;
      }

      if (eventData.description) {
        googleEvent.description = eventData.description;
      }

      // معالجة الأحداث المتكررة
      if (eventData.is_recurring && eventData.recurrence_pattern) {
        const recurrenceRule = this.convertToGoogleRecurrence(
          eventData.recurrence_pattern,
        );
        googleEvent.recurrence = [recurrenceRule];
        console.log("🔄 Added recurrence rule:", recurrenceRule);
      }

      // Request a Google Meet conference to be created for this event so we get a join link
      try {
        googleEvent.conferenceData = {
          createRequest: {
            requestId: `meet-${Date.now()}`,
            conferenceSolutionKey: { type: "hangoutsMeet" },
          },
        };
      } catch (e) {}

      console.log("📤 Sending to Google Calendar:", googleEvent);

      const response = await this.calendar.events.insert({
        calendarId: "primary",
        resource: googleEvent,
        conferenceDataVersion: 1,
        sendNotifications: true,
        sendUpdates: "all",
      });

      console.log("✅ Google Calendar event created successfully:", {
        eventId: response.data.id,
        htmlLink: response.data.htmlLink,
      });

      return response.data;
    } catch (error) {
      console.error("❌ Error creating Google Calendar event:", error);
      // Detect invalid_grant returned by Google when the refresh token is revoked/expired
      try {
        const respData = error?.response?.data || {};
        if (respData.error === "invalid_grant") {
          console.warn(
            "Google API returned invalid_grant while creating event - deactivating integration",
            {
              integration_id: this.userIntegration.integration_id,
            },
          );
          try {
            await CalendarIntegrationsRepository.updateTokens(
              this.userIntegration.integration_id,
              null,
              null,
              null,
            );
            await CalendarIntegrationsRepository.deactivate(
              this.userIntegration.integration_id,
            );
          } catch (repoErr) {
            console.error(
              "Failed to update integration status after invalid_grant during createEvent:",
              repoErr,
            );
          }

          const err = new Error(
            "Google refresh token expired or revoked (invalid_grant)",
          );
          err.code = "invalid_grant";
          throw err;
        }
      } catch (inner) {
        console.error("Error handling invalid_grant in createEvent:", inner);
      }

      // معالجة أخطاء التوكن
      if (error.code === 401 || error.message.includes("invalid_token")) {
        console.log("🔄 Token expired, attempting refresh...");
        try {
          await this.refreshAccessToken();
          // إعادة المحاولة بعد تجديد التوكن
          return await this.createEvent(eventData);
        } catch (refreshError) {
          console.error("❌ Failed to refresh token:", refreshError);
        }
      }

      throw error;
    }
  }

  // تجديد التوكن
  async refreshAccessToken() {
    try {
      console.log("🔄 Refreshing Google access token...");

      const { credentials } =
        await googleCalendarConfig.oauth2Client.refreshAccessToken();

      // تحديث التوكن في قاعدة البيانات باستخدام Repository
      await CalendarIntegrationsRepository.updateTokens(
        this.userIntegration.integration_id,
        credentials.access_token,
        credentials.refresh_token || this.userIntegration.refresh_token,
        new Date(credentials.expiry_date),
      );

      // تحديث التوكن في الكائن الحالي
      this.userIntegration.access_token = credentials.access_token;
      this.userIntegration.token_expires_at = new Date(credentials.expiry_date);

      // إعادة تعيين البيانات الاعتماد
      this.setCredentials();

      console.log("✅ Token refreshed successfully");
    } catch (error) {
      console.error("❌ Error refreshing token:", error);
      // If refresh failed due to invalid_grant (revoked/expired refresh token),
      // deactivate the integration and clear stored tokens so the user must
      // re-authorize their Google account.
      try {
        const respData = error?.response?.data || {};
        if (respData.error === "invalid_grant") {
          console.warn(
            "Google refresh token invalid_grant - deactivating integration",
            {
              integration_id: this.userIntegration.integration_id,
            },
          );
          try {
            await CalendarIntegrationsRepository.updateTokens(
              this.userIntegration.integration_id,
              null,
              null,
              null,
            );
            await CalendarIntegrationsRepository.deactivate(
              this.userIntegration.integration_id,
            );
          } catch (repoErr) {
            console.error(
              "Failed to update integration status after invalid_grant:",
              repoErr,
            );
          }
          const err = new Error(
            "Google refresh token expired or revoked (invalid_grant)",
          );
          err.code = "invalid_grant";
          throw err;
        }
      } catch (inner) {
        console.error("Error handling invalid_grant during refresh:", inner);
      }

      throw error;
    }
  }

  // تحويل RRULE إلى تنسيق Google
  convertToGoogleRecurrence(rrulePattern) {
    try {
      console.log("🔄 Converting recurrence pattern:", rrulePattern);

      let googleRecurrence;

      if (rrulePattern.startsWith("RRULE:")) {
        // إذا كان Pattern بتنسيق RRULE قياسي
        googleRecurrence = rrulePattern;
      } else {
        // تحويل من تنسيق مخصص إلى RRULE
        const rule = RRule.fromString(rrulePattern);
        googleRecurrence = `RRULE:${rule.toString().replace("RRULE:", "")}`;
      }

      console.log("✅ Converted recurrence:", googleRecurrence);
      return googleRecurrence;
    } catch (error) {
      console.error("❌ Error converting RRULE:", error);
      return `RRULE:FREQ=WEEKLY`; // قيمة افتراضية آمنة
    }
  }

  async syncFromGoogle(startTime, endTime) {
    try {
      this.setCredentials();

      const response = await this.calendar.events.list({
        calendarId: "primary",
        timeMin: startTime.toISOString(),
        timeMax: endTime.toISOString(),
        singleEvents: true,
        orderBy: "startTime",
      });

      console.log(`✅ Synced ${response.data.items.length} events from Google`);
      return response.data.items;
    } catch (error) {
      console.error("❌ Error syncing from Google Calendar:", error);
      try {
        const respData = error?.response?.data || {};
        if (respData.error === "invalid_grant") {
          console.warn(
            "Google API returned invalid_grant during sync - deactivating integration",
            {
              integration_id: this.userIntegration.integration_id,
            },
          );
          try {
            await CalendarIntegrationsRepository.updateTokens(
              this.userIntegration.integration_id,
              null,
              null,
              null,
            );
            await CalendarIntegrationsRepository.deactivate(
              this.userIntegration.integration_id,
            );
          } catch (repoErr) {
            console.error(
              "Failed to update integration status after invalid_grant during sync:",
              repoErr,
            );
          }

          const err = new Error(
            "Google refresh token expired or revoked (invalid_grant)",
          );
          err.code = "invalid_grant";
          throw err;
        }
      } catch (inner) {
        console.error("Error handling invalid_grant in syncFromGoogle:", inner);
      }

      throw error;
    }
  }
}

export default GoogleCalendarService;
