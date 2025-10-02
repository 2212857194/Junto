// Theme management module
class ThemeManager {
  constructor() {
    this.currentTheme = localStorage.getItem("theme") || "light";
    this.init();
  }

  init() {
    this.applyTheme(this.currentTheme);
    this.createThemeToggle();
  }

  applyTheme(theme) {
    this.currentTheme = theme;
    localStorage.setItem("theme", theme);
    document.documentElement.setAttribute("data-theme", theme);

    // Load theme CSS
    this.loadThemeCSS(theme);

    // Dispatch event for other modules
    window.dispatchEvent(
      new CustomEvent("themeChanged", {
        detail: { theme: theme },
      })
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

  createThemeToggle() {
    // This will be used by the UI components
    console.log("Theme toggle created - current theme:", this.currentTheme);
  }

  toggleTheme() {
    const newTheme = this.currentTheme === "light" ? "dark" : "light";
    this.applyTheme(newTheme);
  }
}

export default ThemeManager;
