#!/usr/bin/env node
import reminderProcessor from "../src/services/calendar/reminderProcessor.js";

(async () => {
  try {
    console.log("Processing due calendar reminders...");
    const res = await reminderProcessor.processDueReminders(new Date());
    console.log("Done.", res);
    process.exit(0);
  } catch (err) {
    console.error("Error processing reminders:", err.message || err);
    process.exit(2);
  }
})();
