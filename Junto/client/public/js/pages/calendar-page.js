import BasePage from "../modules/router/base-page.js";

export default class CalendarPage extends BasePage {
  constructor() {
    super("calendar");
    this.calendar = null;
  }

  async mount(container, params = {}) {
    await super.mount(container, params);

    const url = params.url || window.location.pathname;

    // Fetch server-provided fragment (AJAX partial)
    try {
      const res = await fetch(url, {
        headers: { "X-Requested-With": "XMLHttpRequest" },
        credentials: "include",
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const html = await res.text();
      const temp = document.createElement("div");
      temp.innerHTML = html;

      // Extract embedded calendar data (if present) BEFORE we strip scripts
      try {
        const fragCalendar = temp.querySelector("#calendar-container");
        if (fragCalendar) {
          const userDataAttr = fragCalendar.getAttribute("data-user");
          const userSettingsAttr =
            fragCalendar.getAttribute("data-user-settings");

          // Robust parsing: try direct JSON.parse, then try HTML entity unescape fallback
          if (userDataAttr) {
            try {
              window.serverUser = JSON.parse(userDataAttr);
              console.log("👤 Embedded serverUser loaded from fragment");
            } catch (e) {
              console.warn(
                "Failed to parse embedded serverUser, attempting HTML unescape...",
                e,
              );
              try {
                const unescaped = userDataAttr
                  .replace(/&quot;/g, '"')
                  .replace(/&amp;/g, "&");
                window.serverUser = JSON.parse(unescaped);
                console.log(
                  "👤 Embedded serverUser loaded from fragment after unescape",
                );
              } catch (e2) {
                console.warn(
                  "Failed to parse embedded serverUser after unescape",
                  e2,
                );
                window.serverUser = {};
              }
            }
          } else {
            window.serverUser = window.serverUser || {};
          }

          if (userSettingsAttr) {
            try {
              window.userSettings = JSON.parse(userSettingsAttr);
              console.log("⚙️ Embedded userSettings loaded from fragment");
            } catch (e) {
              console.warn(
                "Failed to parse embedded userSettings, attempting HTML unescape...",
                e,
              );
              try {
                const unescaped = userSettingsAttr
                  .replace(/&quot;/g, '"')
                  .replace(/&amp;/g, "&");
                window.userSettings = JSON.parse(unescaped);
                console.log(
                  "⚙️ Embedded userSettings loaded from fragment after unescape",
                );
              } catch (e2) {
                console.warn(
                  "Failed to parse embedded userSettings after unescape",
                  e2,
                );
                window.userSettings = {};
              }
            }
          } else {
            window.userSettings = window.userSettings || {};
          }
        }

        // Move any stylesheet links from the fragment into document.head to ensure styles load
        try {
          const fragLinks = Array.from(
            temp.querySelectorAll('link[rel="stylesheet"]'),
          );
          fragLinks.forEach((linkEl) => {
            try {
              const href = linkEl.getAttribute("href");
              if (!href) return;
              if (!document.head.querySelector(`link[href="${href}"]`)) {
                const newLink = document.createElement("link");
                newLink.rel = "stylesheet";
                newLink.href = href;
                document.head.appendChild(newLink);
              }
            } catch (err) {
              console.warn("Failed to move stylesheet link to head:", err);
            }
          });
        } catch (err) {
          console.warn("No fragment styles to move or error occurred:", err);
        }
      } catch (e) {
        console.warn("Failed to extract embedded calendar data:", e);
      }

      // Remove scripts (we will initialize modules explicitly)
      Array.from(temp.querySelectorAll("script")).forEach((s) => s.remove());

      container.innerHTML = temp.innerHTML;

      // Attach Google connect handler and handle integration status (moved from template)
      try {
        const connectBtn = container.querySelector("#google-connect-btn");
        if (connectBtn) {
          connectBtn.addEventListener("click", function (e) {
            e.preventDefault();
            window.location.href = this.href;
          });
        }

        const urlParams = new URLSearchParams(window.location.search);
        const integrationStatus = urlParams.get("integration");
        // If user just linked Google, do not redirect unexpectedly — show toast and continue to initialize
        const integrationJustLinked = integrationStatus === "success";
        if (integrationJustLinked) {
          if (window.showSuccess)
            window.showSuccess("تم ربط تقويم Google بنجاح!");
        } else if (integrationStatus === "error") {
          const errorMsg = urlParams.get("message");
          if (window.showError)
            window.showError(
              "حدث خطأ في ربط تقويم Google: " +
                decodeURIComponent(errorMsg || "Unknown error"),
            );
        }
      } catch (e) {
        // non-fatal
      }

      // Initialize Calendar module explicitly (robust to dynamic import timing)
      let CalendarCore = window.CalendarCore;
      console.debug(
        "[CalendarPage] CalendarCore before import:",
        !!CalendarCore,
        window.CalendarCore && window.CalendarCore.name,
      );
      if (!CalendarCore) {
        try {
          console.debug(
            "[CalendarPage] attempting dynamic import of calendar-core module...",
          );
          const mod = await import("/js/modules/calendar/calendar-core.js");
          console.debug("[CalendarPage] calendar-core module imported:", !!mod);
          // calendar-core.js attaches classes to window (CalendarSystem, PersonalCalendar, WorkspaceCalendar)
          // prefer module default if provided, otherwise fallback to common window exports
          CalendarCore =
            mod?.default ||
            window.CalendarCore ||
            window.PersonalCalendar ||
            window.CalendarSystem;
          console.debug(
            "[CalendarPage] resolved CalendarCore:",
            !!CalendarCore,
            CalendarCore &&
              (CalendarCore.name || String(CalendarCore).slice(0, 60)),
          );
        } catch (err) {
          console.error("Failed to import calendar-core module:", err);
        }
      }

      // If CalendarCore still not available, show a graceful error in the container
      if (!CalendarCore) {
        const calEl = container.querySelector("#calendar-container");
        if (calEl) {
          calEl.innerHTML = `
            <div class="empty-state">
              <h3>Calendar failed to load</h3>
              <p>Please refresh the page or contact support.</p>
            </div>
          `;
        }
        console.warn(
          "CalendarCore is not available after dynamic import; aborting initialization.",
        );
      } else {
        try {
          // If a previous instance exists, destroy it first to ensure clean re-init
          if (this.calendar && typeof this.calendar.destroy === "function") {
            try {
              this.calendar.destroy();
            } catch (e) {}
            this.calendar = null;
          }

          // CalendarSystem/PersonalCalendar expect a config object. Ensure we pass an object.
          // CalendarCore expects (containerId, options)
          this.calendar = new CalendarCore("calendar-container", {
            view: "month",
            language:
              (window.userSettings && window.userSettings.language) || "en",
            isWorkspace: false,
            workspaceId: null,
            user: window.serverUser || null,
            userSettings: window.userSettings || null,
          });
        } catch (err) {
          const calEl = container.querySelector("#calendar-container");
          if (calEl) {
            calEl.innerHTML = `
              <div class="empty-state">
                <h3>Calendar initialization error</h3>
                <p>See console for details.</p>
              </div>
            `;
          }
        }
      }

      // If we returned from a successful integration, refresh events immediately
      if (
        typeof integrationJustLinked !== "undefined" &&
        integrationJustLinked
      ) {
        try {
          if (this.calendar && typeof this.calendar.loadEvents === "function") {
            await this.calendar.loadEvents();
          }
        } catch (e) {
          // do not block UI
        }
      }

      // Initialize language/theme managers if present
      try {
        const { default: LanguageManager } = await import("/js/i18n/i18n.js");
        const { default: ThemeManager } = await import("/js/modules/theme.js");
        new LanguageManager().applyLanguage(
          document.documentElement.lang || "en",
        );
        new ThemeManager();
      } catch (e) {
        // not fatal
      }

      this.setTitle("Calendar - Junto");
    } catch (err) {
      console.error("CalendarPage.mount failed", err);
      container.innerHTML = `<div class="empty-state"><h3>Error loading calendar</h3><p>${err.message}</p></div>`;
    }
  }

  async destroy() {
    try {
      if (this.calendar && typeof this.calendar.destroy === "function") {
        this.calendar.destroy();
      }
    } catch (e) {}

    await super.destroy();
  }
}
