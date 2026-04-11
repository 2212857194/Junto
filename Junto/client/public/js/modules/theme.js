// client/public/js/modules/theme.js - UPDATED

class ThemeManager {
  constructor() {
    // Priority: server-provided settings → fallback. Do not persist on client; DB is source of truth.
    this.currentTheme =
      (window.APP_SETTINGS && window.APP_SETTINGS.theme) || "light";
    this.init();
  }

  init() {
    this.applyTheme(this.currentTheme, false); // false = لا تحديث التخزين
  }

  applyTheme(theme, updateStorage = true) {
    // Do not persist on client; server/database must persist user's choice.
    this.currentTheme = theme;
    document.documentElement.setAttribute("data-theme", theme);

    // Load theme CSS
    this.loadThemeCSS(theme);

    // Dispatch event for other modules
    window.dispatchEvent(
      new CustomEvent("themeChanged", {
        detail: { theme: theme },
      }),
    );
  }

  loadThemeCSS(theme) {
    // Remove existing theme link
    const existingLink = document.getElementById("theme-styles");
    if (existingLink) {
      existingLink.remove();
    }

    // Add new theme stylesheet
    const link = document.createElement("link");
    link.id = "theme-styles";
    link.rel = "stylesheet";
    link.href = `/css/themes/${theme}.css`;
    document.head.appendChild(link);
  }

  toggleTheme() {
    const newTheme = this.currentTheme === "light" ? "dark" : "light";
    this.applyTheme(newTheme);
  }
}

// جعل المدير متاحاً globally
window.themeManager = new ThemeManager();
export default ThemeManager;
