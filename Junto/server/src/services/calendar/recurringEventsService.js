// services/recurringEventsService.js
import pkg from "rrule";
const { rrulestr, RRule } = pkg;

class RecurringEventsService {
  static generateRecurringInstances(event, startDate, endDate) {
    if (!event.is_recurring || !event.recurrence_pattern) {
      return [event];
    }

    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const eventStart = new Date(event.start_time);
      const eventEnd = new Date(event.end_time);
      const duration = eventEnd.getTime() - eventStart.getTime();

      // Try to parse recurrence_pattern as an RRULE string first
      let rule;
      try {
        // rrulestr accepts both 'RRULE:...'' and plain rrule strings
        rule = rrulestr(event.recurrence_pattern);
      } catch (e) {
        // Fallback: try constructing a simple rule if recurrence_pattern is a short keyword
        const pattern = String(event.recurrence_pattern || "").toLowerCase();
        switch (pattern) {
          case "daily":
            rule = new RRule({
              freq: RRule.DAILY,
              dtstart: eventStart,
              until: event.recurrence_end_date
                ? new Date(event.recurrence_end_date)
                : undefined,
            });
            break;
          case "weekly":
            rule = new RRule({
              freq: RRule.WEEKLY,
              dtstart: eventStart,
              until: event.recurrence_end_date
                ? new Date(event.recurrence_end_date)
                : undefined,
            });
            break;
          case "monthly":
            rule = new RRule({
              freq: RRule.MONTHLY,
              dtstart: eventStart,
              until: event.recurrence_end_date
                ? new Date(event.recurrence_end_date)
                : undefined,
            });
            break;
          case "yearly":
            rule = new RRule({
              freq: RRule.YEARLY,
              dtstart: eventStart,
              until: event.recurrence_end_date
                ? new Date(event.recurrence_end_date)
                : undefined,
            });
            break;
          default:
            // If we can't parse pattern, return original event only
            return [event];
        }
      }

      // Get all occurrences within the requested range
      const occurrences = rule.between(start, end, true);
      const instances = occurrences.map((occ) => {
        const instanceStart = new Date(occ);
        const instanceEnd = new Date(instanceStart.getTime() + duration);
        return {
          ...event,
          event_id: `${event.event_id}_${instanceStart.toISOString().split("T")[0]}`,
          start_time: instanceStart.toISOString(),
          end_time: instanceEnd.toISOString(),
          is_recurring_instance: true,
          original_event_id: event.event_id,
        };
      });

      return instances.length > 0 ? instances : [event];
    } catch (error) {
      // If anything fails, return the base event so callers still get data
      return [event];
    }
  }

  /**
   * معالجة قائمة من الأحداث لتضمين نسخ التكرار.
   */
  static processRecurringEvents(events, startDate, endDate) {
    const allEvents = [];
    for (const event of events) {
      if (event.is_recurring && event.recurrence_pattern) {
        const instances = this.generateRecurringInstances(
          event,
          startDate,
          endDate,
        );
        allEvents.push(...instances);
      } else {
        allEvents.push(event);
      }
    }
    return allEvents;
  }
}

export default RecurringEventsService;
