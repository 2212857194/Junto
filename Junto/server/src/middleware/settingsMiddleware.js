// server/src/middleware/settingsMiddleware.js
import "dotenv/config";
import SystemSettingsRepository from "../infra/drizzle/repositories/SystemSettingsRepository.js";
import UserSettingsRepository from "../infra/drizzle/repositories/UserSettingsRepository.js";

export default async function loadAppSettings(req, res, next) {
  try {
    // 1. Fetch system defaults
    let systemDefaults = {};
    try {
      const sysRows = await SystemSettingsRepository.findMany();
      systemDefaults =
        Array.isArray(sysRows) && sysRows.length ? sysRows[0] : {};
    } catch (sysErr) {
      console.error("Error fetching system defaults:", sysErr);
    }

    // 2. Fetch user settings if available
    let userSettings = {};
    if (req.user && req.user.id) {
      try {
        const settings = await UserSettingsRepository.findByUserId(req.user.id);
        userSettings = settings || {};
      } catch (err) {
        console.error("Error fetching user settings:", err);
        userSettings = {};
      }
    }

    // 3. Merge with priority: user -> system -> hardcoded
    const appSettings = {
      lang: userSettings.language || systemDefaults?.default_language || "ar",
      theme: userSettings.theme || systemDefaults?.default_theme || "light",
      timezone:
        userSettings.timezone ||
        systemDefaults?.default_timezone ||
        "Africa/Tripoli",
      fontSize:
        userSettings.font_size || systemDefaults?.default_font_size || "medium",
    };

    res.locals.appSettings = appSettings;

    // Also expose html attributes used by EJS templates
    res.locals.htmlLang = appSettings.lang;
    res.locals.dir = appSettings.lang === "ar" ? "rtl" : "ltr";

    // Do NOT persist language via cookies or sessions here. The database is the single source of truth.

    next();
  } catch (error) {
    console.error("Settings Middleware Error:", error);
    next();
  }
}
