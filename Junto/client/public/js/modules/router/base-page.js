export default class BasePage {
  constructor(name) {
    this.name = name || "base";
    this.container = null;
    this.isMounted = false;
  }

  async mount(container, params = {}) {
    this.container = container;
    this.isMounted = true;
    // By default show a small loading skeleton — pages should override
    if (this.container) {
      this.container.innerHTML = `<div class="page-skeleton" data-page="${this.name}"><div class="loading">Loading ${this.name}...</div></div>`;
    }
    await this.loadData(params);
    this.bindEvents();
  }

  // Override to fetch data
  async loadData(/* params */) {}

  // Override to attach listeners and UI behaviour
  bindEvents() {}

  // Override to cleanup listeners, timers, sockets etc.
  async destroy() {
    this.isMounted = false;
    // Default: clear container
    try {
      if (this.container) {
        this.container.innerHTML = "";
      }
    } catch (e) {
      console.warn("BasePage.destroy error", e);
    }
  }

  setTitle(title) {
    try {
      if (title) document.title = title;
    } catch (e) {}
  }
}
