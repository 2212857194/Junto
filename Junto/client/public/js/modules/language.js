// Language management module
class LanguageManager {
  constructor() {
    this.currentLang = localStorage.getItem("language") || "en";
    this.translations = {};
    this.init();
  }

  async init() {
    await this.loadTranslations();
    this.applyLanguage(this.currentLang);
  }

  async loadTranslations() {
    try {
      const response = await fetch(`/js/i18n/${this.currentLang}.json`);
      this.translations = await response.json();
    } catch (error) {
      console.error("Error loading translations:", error);
    }
  }

  applyLanguage(lang) {
    this.currentLang = lang;
    localStorage.setItem("language", lang);

    // Set HTML direction and lang attribute
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = lang;

    // Update all translatable elements
    this.updateTextContent();

    // Dispatch event for other modules
    window.dispatchEvent(
      new CustomEvent("languageChanged", {
        detail: { language: lang, direction: lang === "ar" ? "rtl" : "ltr" },
      })
    );
  }

  updateTextContent() {
    const elements = document.querySelectorAll("[data-i18n]");
    elements.forEach((element) => {
      const key = element.getAttribute("data-i18n");
      if (this.translations[key]) {
        element.textContent = this.translations[key];
      }
    });

    // Update placeholders
    const placeholders = document.querySelectorAll("[data-i18n-placeholder]");
    placeholders.forEach((element) => {
      const key = element.getAttribute("data-i18n-placeholder");
      if (this.translations[key]) {
        element.placeholder = this.translations[key];
      }
    });
  }

  getTranslation(key) {
    return this.translations[key] || key;
  }
}

export default LanguageManager;
