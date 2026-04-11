import i18n from "../config/i18n.js";

// language middleware: read language from res.locals.appSettings (single source of truth)
export const languageMiddleware = (req, res, next) => {
  // Initialize i18n for this request/response
  i18n.init(req, res, () => {
    // Source of truth: settings middleware must have populated res.locals.appSettings
    const appSettings =
      res.locals && res.locals.appSettings ? res.locals.appSettings : {};
    let lang = appSettings.lang || i18n.getLocale();

    // Validate supported locales
    if (!i18n.getLocales().includes(lang)) {
      lang = i18n.getLocale();
    }

    // Set locale for this response
    res.setLocale(lang);

    // expose to templates and downstream handlers
    req.lang = lang;
    res.locals.lang = lang;
    res.locals.currentLang = lang;
    res.locals.htmlLang = lang;
    res.locals.dir = lang === "ar" ? "rtl" : "ltr";

    next();
  });
};

export default languageMiddleware;
