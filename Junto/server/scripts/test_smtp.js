#!/usr/bin/env node
import dotenv from "dotenv";
dotenv.config();

const { default: emailService } =
  await import("../src/services/emailService.js");

(async () => {
  try {
    console.log("Testing SMTP transporter...");
    const ok = await emailService.verifyEmailConfig();
    console.log("verifyEmailConfig:", ok);

    const recipient =
      process.env.EMAIL_TEST_RECIPIENT || process.env.EMAIL_USER;
    if (ok && recipient) {
      console.log("Sending test email to", recipient);
      try {
        await emailService.sendEmail(
          recipient,
          "Junto - Test Email",
          "<p>This is a test email from Junto server.</p>",
        );
        console.log("Test email sent");
      } catch (e) {
        console.error("Failed to send test email:", e && (e.message || e));
      }
    } else if (!recipient) {
      console.log(
        "No EMAIL_TEST_RECIPIENT set; skipping test send. Set EMAIL_TEST_RECIPIENT in .env to send a test email.",
      );
    }
    process.exit(0);
  } catch (e) {
    console.error("SMTP test failed:", e && (e.message || e));
    process.exit(1);
  }
})();
