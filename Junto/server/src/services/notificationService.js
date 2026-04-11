// server/src/services/NotificationService.js
import nodemailer from "nodemailer";
import NotificationsRepository from "../infra/drizzle/repositories/NotificationsRepository.js";
import UserSettingsRepository from "../infra/drizzle/repositories/UserSettingsRepository.js";
import UserProfileRepository from "../infra/drizzle/repositories/UserProfileRepository.js";

class NotificationService {
  constructor() {
    this.channels = ["email", "browser", "sms"];
    this.emailTransporter = this.createEmailTransporter();
  }

  // إنشاء موصل البريد الإلكتروني
  createEmailTransporter() {
    return nodemailer.createTransporter({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }

  // Schedule notification for an event
  async scheduleEventNotifications(event, reminders = [15, 60, 1440]) {
    try {
      const eventTime = new Date(event.start_time);

      for (const minutesBefore of reminders) {
        const notifyTime = new Date(
          eventTime.getTime() - minutesBefore * 60000
        );

        if (notifyTime > new Date()) {
          await this.createScheduledNotification({
            user_id: event.user_id,
            title: `Event Reminder: ${event.title}`,
            message: `Your event "${event.title}" starts in ${minutesBefore} minutes`,
            type: "reminder",
            related_entity_type: "event",
            related_entity_id: event.event_id,
            scheduled_for: notifyTime,
            channels: ["browser"], // Default to browser notifications
          });
        }
      }

      return { success: true };
    } catch (error) {
      console.error("Error scheduling event notifications:", error);
      return { success: false, error: error.message };
    }
  }

  // Create scheduled notification
  async createScheduledNotification(notificationData) {
    try {
      const created = await NotificationsRepository.create({
        ...notificationData,
        is_read: false,
        sent_at: null,
        status: "scheduled",
      });

      // Schedule the actual sending using the created record (so it has an id)
      this.scheduleNotificationSend(created);

      return { success: true };
    } catch (error) {
      console.error("Error creating scheduled notification:", error);
      return { success: false, error: error.message };
    }
  }

  // Schedule notification to be sent at the specified time
  scheduleNotificationSend(notificationData) {
    const now = new Date();
    const scheduledTime = new Date(notificationData.scheduled_for);
    const delay = scheduledTime.getTime() - now.getTime();

    if (delay > 0) {
      setTimeout(() => {
        this.deliverNotification(notificationData);
      }, delay);
    }
  }

  // Send notification through appropriate channels
  async sendNotification(notificationData) {
    try {
      const userSettings = await this.getUserNotificationSettings(
        notificationData.user_id
      );

      for (const channel of notificationData.channels || ["browser"]) {
        if (userSettings[`enable_${channel}_notifications`]) {
          switch (channel) {
            case "email":
              await this.sendEmailNotification(notificationData);
              break;
            case "browser":
              await this.sendBrowserNotification(notificationData);
              break;
            case "sms":
              await this.sendSmsNotification(notificationData);
              break;
          }
        }
      }

      // Mark as sent
      await NotificationsRepository.update(notificationData.notification_id, {
        sent_at: new Date().toISOString(),
        status: "sent",
      });

      return { success: true };
    } catch (error) {
      console.error("Error sending notification:", error);

      // Mark as failed
      await NotificationsRepository.update(notificationData.notification_id, {
        status: "failed",
        error_message: error.message,
      });

      return { success: false, error: error.message };
    }
  }

  // 🎯 الدالة الرئيسية الجديدة لتسليم الإشعارات عبر جميع القنوات
  async deliverNotification(notification) {
    try {
      // المنطق الموجود حاليًا لـ browser/site notifications
      const userSettings = await this.getUserNotificationSettings(
        notification.user_id
      );

      // 🎯 إضافة منطق الإرسال عبر البريد والرسائل النصية (متطلب 9)
      if (notification.channels.includes("email")) {
        const email = await this.getUserEmail(notification.user_id);
        if (email) {
          await this.sendEmail(
            email,
            notification.title,
            notification.message,
            notification.action_url
          );
        }
      }

      if (notification.channels.includes("sms")) {
        const phone = await this.getUserPhone(notification.user_id);
        if (phone) {
          await this.sendSMS(phone, notification.message);
        }
      }

      if (
        notification.channels.includes("browser") &&
        userSettings.enable_browser_notifications
      ) {
        await this.sendBrowserNotification(notification);
      }

      // تحديث حالة الإشعار إلى 'sent' بعد محاولة التسليم
      await NotificationsRepository.update(notification.notification_id, {
        status: "sent",
        sent_at: new Date().toISOString(),
      });

      return { success: true };
    } catch (error) {
      console.error("Error delivering notification:", error);

      await NotificationsRepository.update(notification.notification_id, {
        status: "failed",
        error_message: error.message,
      });

      return { success: false, error: error.message };
    }
  }

  // Send browser notification (Web Push)
  async sendBrowserNotification(notificationData) {
    try {
      console.log("Browser Notification:", {
        title: notificationData.title,
        body: notificationData.message,
        icon: "/assets/images/logo.png",
        data: {
          url: notificationData.action_url,
        },
      });

      // In a real implementation, this would use the Web Push API
      if (
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window
      ) {
        const registration = await navigator.serviceWorker.ready;
        await registration.showNotification(notificationData.title, {
          body: notificationData.message,
          icon: "/assets/images/logo.png",
          data: {
            url: notificationData.action_url,
          },
          actions: [
            {
              action: "open",
              title: "Open",
            },
            {
              action: "close",
              title: "Close",
            },
          ],
        });
      }

      return { success: true };
    } catch (error) {
      console.error("Error sending browser notification:", error);
      return { success: false, error: error.message };
    }
  }

  // Send email notification
  async sendEmailNotification(notificationData) {
    try {
      const userEmail = await this.getUserEmail(notificationData.user_id);
      if (!userEmail) {
        throw new Error(`No email found for user ${notificationData.user_id}`);
      }

      await this.sendEmail(
        userEmail,
        notificationData.title,
        notificationData.message,
        notificationData.action_url
      );

      return { success: true };
    } catch (error) {
      console.error("Error sending email notification:", error);
      return { success: false, error: error.message };
    }
  }

  // Send SMS notification
  async sendSmsNotification(notificationData) {
    try {
      const userPhone = await this.getUserPhone(notificationData.user_id);
      if (!userPhone) {
        throw new Error(
          `No phone number found for user ${notificationData.user_id}`
        );
      }

      await this.sendSMS(
        userPhone,
        `${notificationData.title}: ${notificationData.message}`
      );

      return { success: true };
    } catch (error) {
      console.error("Error sending SMS notification:", error);
      return { success: false, error: error.message };
    }
  }

  // 🎯 الدوال الفعلية لإرسال البريد الإلكتروني والرسائل النصية
  async sendEmail(to, subject, body, actionUrl = null) {
    try {
      console.log(`[NotificationService] Sending email to ${to}: ${subject}`);

      const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">${subject}</h2>
          <p style="color: #666; line-height: 1.6;">${body}</p>
          ${
            actionUrl
              ? `
            <a href="${actionUrl}" 
              style="display: inline-block; padding: 12px 24px; background: #3B82F6; color: white; text-decoration: none; border-radius: 4px;">
              View Details
            </a>
          `
              : ""
          }
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          <p style="color: #999; font-size: 12px;">
            This is an automated message. Please do not reply to this email.
          </p>
        </div>
      `;

      const mailOptions = {
        from: process.env.EMAIL_USER,
        to: to,
        subject: subject,
        html: htmlContent,
      };

      const result = await this.emailTransporter.sendMail(mailOptions);
      console.log(
        `Email sent successfully to ${to}, Message ID: ${result.messageId}`
      );

      return { success: true, messageId: result.messageId };
    } catch (error) {
      console.error(`Error sending email to ${to}:`, error);
      throw new Error(`Failed to send email: ${error.message}`);
    }
  }

  async sendSMS(to, body) {
    try {
      console.log(`[NotificationService] Sending SMS to ${to}: ${body}`);

      // 🎯 التنفيذ الفعلي للرسائل النصية باستخدام خدمة مثل Twilio
      // مثال باستخدام Twilio (يحتاج تثبيت حزمة twilio):
      /*
      const twilio = require('twilio');
      const client = twilio(
        process.env.TWILIO_ACCOUNT_SID,
        process.env.TWILIO_AUTH_TOKEN
      );

      const message = await client.messages.create({
        body: body,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: to
      });

      console.log(`SMS sent successfully to ${to}, SID: ${message.sid}`);
      return { success: true, sid: message.sid };
      */

      // ⚠️ التنفيذ المؤقت حتى إعداد خدمة الرسائل النصية
      console.warn(`[SMS Service Not Configured] Would send to ${to}: ${body}`);
      console.log(
        "To enable SMS notifications, configure Twilio or similar service in environment variables"
      );

      return { success: true, note: "SMS service not configured" };
    } catch (error) {
      console.error(`Error sending SMS to ${to}:`, error);
      throw new Error(`Failed to send SMS: ${error.message}`);
    }
  }

  async getUserNotificationSettings(userId) {
    const defaults = {
      enable_email_notifications: true,
      enable_browser_notifications: true,
      enable_sms_notifications: false,
      reminder_minutes: [15, 60, 1440],
    };

    const settings = await UserSettingsRepository.findByUserId(userId);
    if (!settings) return defaults;
    return settings.notification_settings || defaults;
  }

  async getUserEmail(userId) {
    const profile = await UserProfileRepository.findByUserId(userId);
    return profile ? profile.email : null;
  }

  async getUserPhone(userId) {
    const profile = await UserProfileRepository.findByUserId(userId);
    return profile ? profile.phone : null;
  }

  // Get unread notifications for user
  async getUserNotifications(userId, limit = 20) {
    const data = await NotificationsRepository.findUnreadByUser(userId, limit);
    return data || [];
  }

  // Mark notification as read
  async markAsRead(notificationId) {
    await NotificationsRepository.markAsRead(notificationId);
    return { success: true };
  }

  // Clean up old notifications
  async cleanupOldNotifications(days = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    await NotificationsRepository.deleteOlderThan(cutoffDate.toISOString());
    return { success: true };
  }
}

export default new NotificationService();
