// client/public/js/i18n/i18n.js
class LanguageManager {
  constructor() {
    // Priority: server settings → default. Do NOT read or write cookies/localStorage; server is source of truth.
    // Support both APP_SETTINGS (older) and APP_CONFIG (page templates set APP_CONFIG)
    const serverLang =
      (window.APP_SETTINGS && window.APP_SETTINGS.lang) ||
      (window.APP_CONFIG && window.APP_CONFIG.lang);
    this.currentLang = serverLang || "ar";
    this.translations = {};
    this.init();
  }

  async init() {
    await this.loadTranslations();
    this.applyLanguage(this.currentLang, false);
  }

  // loadTranslations optionally accepts a language to load; if not provided
  // it uses this.currentLang. Handles non-200 responses and non-JSON payloads.
  async loadTranslations(lang) {
    const langToLoad = lang || this.currentLang || "ar";
    const url = `/js/i18n/${encodeURIComponent(langToLoad)}.json`;
    try {
      const response = await fetch(url);
      if (!response.ok) {
        console.warn(
          `Translations not found for '${langToLoad}' (status: ${response.status})`,
          url,
        );
        this.translations = {};
        return;
      }

      const contentType = response.headers.get("content-type") || "";
      if (
        !contentType.includes("application/json") &&
        !contentType.includes("json")
      ) {
        // If the server returned HTML (e.g. a 404 page) or other text, avoid parsing as JSON
        const text = await response.text();
        console.warn(
          `Expected JSON translations for '${langToLoad}' but received:`,
          text.slice(0, 200),
        );
        this.translations = {};
        return;
      }

      try {
        this.translations = await response.json();
      } catch (parseErr) {
        console.error(
          `Error parsing JSON translations for '${langToLoad}':`,
          parseErr,
        );
        this.translations = {};
      }
    } catch (error) {
      console.error("Error loading translations:", error);
      this.translations = {};
    }
  }

  async applyLanguage(lang, updateStorage = true) {
    // normalize/guard language input
    const normalized =
      typeof lang === "string" && lang ? lang : this.currentLang || "ar";
    // Do NOT persist language on the client; persistence must happen via server/database.
    this.currentLang = normalized;

    // 1. إعادة تحميل ملف الترجمة الجديد
    this.currentLang = normalized;
    await this.loadTranslations(normalized);

    // 2. ضبط اتجاه وخصائص HTML
    document.documentElement.dir = normalized === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = normalized;

    // 3. تحديث خطوط الكتابة
    document.body.style.fontFamily =
      normalized === "ar"
        ? "Tajawal, Segoe UI, Tahoma, Geneva, Verdana, sans-serif"
        : "Urbanist, Segoe UI, Tahoma, Geneva, Verdana, sans-serif";

    // 4. تحديث جميع العناصر النصية
    this.updateTextContent();

    // 5. إرسال حدث التغيير
    window.dispatchEvent(
      new CustomEvent("languageChanged", {
        detail: {
          language: lang,
          direction: lang === "ar" ? "rtl" : "ltr",
        },
      }),
    );
  }

  updateTextContent() {
    // تحديث العناصر النصية العادية
    const textElements = document.querySelectorAll(
      "[data-i18n]:not([data-i18n-html])",
    );
    textElements.forEach((element) => {
      const key = element.getAttribute("data-i18n");
      const t = this.getTranslation(key);
      if (t !== undefined) {
        element.textContent = t;
      }
    });

    // تحديث العناصر التي تحتوي على HTML
    const htmlElements = document.querySelectorAll("[data-i18n-html]");
    htmlElements.forEach((element) => {
      const key = element.getAttribute("data-i18n-html");
      const t = this.getTranslation(key);
      if (t !== undefined) {
        element.innerHTML = t;
      }
    });

    // تحديث الـ placeholders
    const placeholders = document.querySelectorAll("[data-i18n-placeholder]");
    placeholders.forEach((element) => {
      const key = element.getAttribute("data-i18n-placeholder");
      const t = this.getTranslation(key);
      if (t !== undefined) {
        element.placeholder = t;
      }
    });
  }

  getTranslation(key) {
    if (!key) return undefined;
    // support nested keys using dot notation, e.g. 'calendar.days.sun'
    const parts = key.split(".");
    let node = this.translations;
    for (const part of parts) {
      if (node && Object.prototype.hasOwnProperty.call(node, part)) {
        node = node[part];
      } else {
        return undefined;
      }
    }
    return node;
  }
}

window.languageManager = new LanguageManager();
export default LanguageManager;
