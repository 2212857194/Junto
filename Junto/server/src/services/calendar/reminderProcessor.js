import cron from "node-cron";
import CalendarRemindersRepository from "../../infra/drizzle/repositories/CalendarRemindersRepository.js";
import NotificationsRepository from "../../infra/drizzle/repositories/NotificationsRepository.js";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import UserCalendarEventsRepository from "../../infra/drizzle/repositories/UserCalendarEventsRepository.js";
import EmailService from "../emailService.js";
import { getIo } from "../../sockets/index.js";

// Use existing EmailService abstraction
// EmailService.sendSummary is non-throwing and appropriate for background jobs

async function processDueReminders(now = new Date()) {
  const results = { processed: 0, sent: 0, failed: 0 };

  // Load pending reminders and filter by due time
  const pending = await CalendarRemindersRepository.findMany({
    status: "pending",
  });
  const due = (pending || []).filter((r) => {
    try {
      const remindAt = new Date(r.remind_at);
      return remindAt <= now;
    } catch (e) {
      return false;
    }
  });

  for (const rem of due) {
    results.processed += 1;
    try {
      // fetch user and event for context
      const user = rem.user_id
        ? await AuthUsersRepository.findById(rem.user_id)
        : null;
      const event = rem.event_id
        ? await UserCalendarEventsRepository.findById(rem.event_id)
        : null;

      // Build message
      const title = event ? `Reminder: ${event.title}` : "Reminder";
      const message = rem.message_template
        ? rem.message_template.replace(
            /\{\{title\}\}/g,
            event ? event.title : "",
          )
        : event
          ? `Upcoming event: ${event.title} starting at ${new Date(event.start_time).toLocaleString()}`
          : "You have an upcoming event.";

      // Create DB notification
      try {
        await NotificationsRepository.create({
          user_id: rem.user_id,
          title,
          message,
          type: "reminder",
          related_entity_type: "room",
          related_entity_id: rem.event_id || null,
          scheduled_for: rem.remind_at,
          sent_at: new Date(),
        });
      } catch (e) {
        // Non-fatal
      }

      let emailSent = false;
      if (user && user.email) {
        const subject = title;
        const html = `<p>${message}</p>`;
        try {
          emailSent = await EmailService.sendSummary(user.email, subject, html);
        } catch (e) {
          emailSent = false;
        }
      }

      // Create socket notification if possible
      try {
        const io = getIo();
        if (io && rem.user_id) {
          io.to(`user:${rem.user_id}`).emit("notification", {
            user_id: rem.user_id,
            title,
            message,
            related_entity_id: rem.event_id || null,
            created_at: new Date(),
          });
        }
      } catch (e) {}

      // Update reminder status
      try {
        await CalendarRemindersRepository.update(rem.reminder_id, {
          status: emailSent ? "sent" : "failed",
          sent_at: new Date(),
          delivery_metadata: JSON.stringify({ emailSent }),
        });
      } catch (e) {
        // ignore
      }

      if (emailSent) results.sent += 1;
      else results.failed += 1;
    } catch (err) {
      results.failed += 1;
      try {
        await CalendarRemindersRepository.update(rem.reminder_id, {
          status: "failed",
          sent_at: new Date(),
          delivery_metadata: JSON.stringify({
            error: err.message || String(err),
          }),
        });
      } catch (e) {}
    }
  }

  return results;
}

function startScheduler(cronExpr = "*/1 * * * *") {
  // default: every minute
  return cron.schedule(cronExpr, async () => {
    try {
      await processDueReminders(new Date());
    } catch (e) {
      console.error("Error processing calendar reminders:", e.message || e);
    }
  });
}

export default {
  processDueReminders,
  startScheduler,
};
