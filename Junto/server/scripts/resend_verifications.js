#!/usr/bin/env node
import dotenv from "dotenv";
dotenv.config();

(async () => {
  try {
    // Import after dotenv so env vars are available during module initialization
    const { default: emailVerificationService } =
      await import("../src/services/emailVerificationService.js");

    console.log("Resending verification emails to unconfirmed users...");
    let page = 1;
    const limit = 100;
    let totalSent = 0;
    while (true) {
      const res =
        await emailVerificationService.resendVerificationToUnconfirmed({
          page,
          limit,
          lang: process.env.DEFAULT_LANG || "en",
        });
      if (!res || !res.success) {
        console.error("Resend failed on page", page, res && res.error);
        break;
      }
      console.log(`Page ${page}: sent ${res.sent} emails`);
      totalSent += res.sent || 0;
      if (res.sent === 0) break;
      page++;
      // safety limit
      if (page > 1000) break;
    }
    console.log("Done. Total sent:", totalSent);
    process.exit(0);
  } catch (e) {
    console.error("Resend script error", e && e.message);
    process.exit(1);
  }
})();
