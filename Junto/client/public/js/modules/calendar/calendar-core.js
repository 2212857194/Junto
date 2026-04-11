// Wrap the entire class definition to prevent duplicate declaration

// Use the shared modal component for consistent UX
import("/js/components/ui/modal.mjs")
  .then((mod) => {
    window.openModalFromModule = mod.openModal;
  })
  .catch(() => {});

class CalendarCore {
  constructor(containerId, options = {}) {
    // Diagnostics to help detect missing container or early init
    console.log("🎯 CalendarCore constructor called with:", containerId);
    this.container = document.getElementById(containerId);
    console.log("📦 Container element:", this.container);
    // Prevent double-initialization when PageManager mounts twice
    try {
      if (!this.container) {
        console.error("❌ CalendarCore: container not found:", containerId);
        return;
      }
      if (this.container && this.container.dataset.calendarInitialized) {
        console.warn(
          "CalendarCore: container already initialized, skipping duplicate init",
        );
        return;
      }
      // NOTE: dataset.calendarInitialized will be set after successful init
    } catch (e) {
      // non-fatal
    }
    this.currentDate = new Date();
    this.view = options.view || "month";
    this.events = [];
    this.upcomingEvents = []; // ✅ لتخزين الأحداث القادمة
    this.pastEvents = []; // ✅ لتخزين الأحداث السابقة
    // واجهة المستخدم الافتراضية بالعربية
    this.currentLanguage = "ar";
    this.filters = {
      type: "all",
      workspace: "all",
      search: "",
    };
    this.options = options;
    // ✅ جديد: للتمييز بين التقويم الشخصي وتقويم مساحة العمل
    this.isWorkspaceCalendar = options.isWorkspace || false;

    // Debug: surface initial config for hotfix traceability
    try {
      console.debug("[CalendarCore] constructed with options:", this.options);
    } catch (e) {}

    this._isSubmitting = false;
    // Make the container visible and add lightweight dev hints when running locally
    try {
      if (this.container) {
        // Only add debugging styles on localhost to avoid affecting production
        const hostname = (window.location && window.location.hostname) || "";
        if (hostname.includes("localhost") || hostname.includes("127.0.0.1")) {
          this.container.style.minHeight =
            this.container.style.minHeight || "480px";
          this.container.style.display =
            this.container.style.display || "block";
          this.container.style.visibility =
            this.container.style.visibility || "visible";
          // subtle outline to make the calendar area visible while debugging
          if (!this.container.dataset.calendarDebugged) {
            this.container.style.outline = "1px dashed rgba(0,0,0,0.08)";
            this.container.dataset.calendarDebugged = "1";
          }
        }
      }
    } catch (e) {
      // non-fatal — surface for debugging so we can see DOM/init issues
      console.error("Calendar constructor init error:", e);
    }

    this.init();
  }

  init() {
    console.debug("[CalendarCore] init() start");
    try {
      console.debug("[CalendarCore] running render()");
      this.render();
    } catch (err) {
      console.error("Error in render():", err);
      // Don't proceed if render fails
      return;
    }
    // Ensure rrule library is available before loading events so
    // recurring events can be evaluated synchronously.
    this.ensureRRule()
      .catch((e) => {
        console.warn("CalendarCore: failed to load rrule library:", e);
      })
      .then(() => {
        console.debug(
          "[CalendarCore] ensureRRule resolved, loading events and wiring listeners",
        );
        this.loadEvents();
        this.setupEventListeners();
        this.setupThemeAndLanguage();
        // Mark the container as initialized so subsequent mounts don't re-init
        try {
          if (this.container) this.container.dataset.calendarInitialized = "1";
        } catch (e) {
          console.warn("Failed to mark container as initialized", e);
        }
        console.debug("[CalendarCore] init() finished");
      });
  }

  // Ensure rrule parsing utilities are available on the page. This will
  // attempt a dynamic import from a CDN and attach helpers to window so
  // existing synchronous code can call `rrulestr` or use `RRule.fromString`.
  async ensureRRule() {
    console.debug("[CalendarCore] ensureRRule() start");
    try {
      if (typeof window !== "undefined" && (window.rrulestr || window.RRule)) {
        console.debug("[CalendarCore] rrule already present on window");
        return;
      }

      // Try dynamic ESM import first
      try {
        const pkg =
          await import("https://cdn.jsdelivr.net/npm/rrule@2.8.1/es6/rrule.js");
        if (pkg) {
          if (pkg.rrulestr) window.rrulestr = pkg.rrulestr;
          if (pkg.RRule) window.RRule = pkg.RRule;
        }
        console.debug("[CalendarCore] loaded rrule via ESM import");
        return;
      } catch (e) {
        console.warn(
          "[CalendarCore] ESM import of rrule failed, will try UMD script",
          e,
        );
      }

      // Fallback: UMD script
      await new Promise((resolve) => {
        const s = document.createElement("script");
        s.src =
          "https://cdn.jsdelivr.net/npm/rrule@2.8.1/dist/es5/rrule.min.js";
        s.onload = () => {
          console.debug(
            "[CalendarCore] rrule UMD loaded, RRule on window:",
            !!window.RRule,
          );
          resolve();
        };
        s.onerror = (err) => {
          console.warn("[CalendarCore] failed to load rrule UMD", err);
          resolve();
        };
        document.head.appendChild(s);
      });
    } catch (e) {
      console.warn("CalendarCore: ensureRRule unexpected error", e);
    } finally {
      console.debug(
        "[CalendarCore] ensureRRule() end — rrulestr:",
        !!window.rrulestr,
        "RRule:",
        !!window.RRule,
      );
    }
  }

  render() {
    this.container.innerHTML = this.generateCalendarHTML();
    this.attachEventListeners();
    this.renderMiniCalendar();
    this.renderCurrentView();
    this.renderFilters();

    // Wire view toggle buttons
    try {
      // ensure the current view toggle shows active state
      try {
        const cur = this.container.querySelector(
          `.view-toggle[data-view="${this.view}"]`,
        );
        if (cur) cur.classList.add("active");
      } catch (err) {}

      const toggles = this.container.querySelectorAll(".view-toggle");
      toggles.forEach((btn) => {
        if (btn.dataset._attached) return;
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          const newView = btn.dataset.view;
          this.switchView(newView);
        });
        btn.dataset._attached = "1";
      });
    } catch (e) {
      console.error("Calendar: failed wiring view-toggle buttons:", e);
    }

    // Wire Create Event button
    try {
      const newBtn = this.container.querySelector(".new-event-btn");
      if (newBtn && !newBtn.dataset.listenerAttached) {
        newBtn.addEventListener("click", (e) => {
          e.preventDefault();
          this.openAddEventModal(null, {
            workspaceId: this.getCurrentWorkspaceId(),
          });
        });
        newBtn.dataset.listenerAttached = "1";
      }
    } catch (e) {
      console.error("Calendar: failed wiring new-event-btn:", e);
    }
  }

  generateNextMeetingCard() {
    return `
        <div class="next-meeting-card">
          <h4 data-i18n="calendar.next_meeting">الاجتماع القادم</h4>
          <div class="meeting-details">
            <p class="meeting-title" id="next-meeting-title" data-i18n="calendar.no_upcoming_events">لا توجد أحداث قادمة</p>
            <p class="meeting-time" id="next-meeting-time">--:-- - --:--</p>
            <p class="meeting-duration" id="next-meeting-duration">--</p>
          </div>
          <button class="meeting-btn view-details" data-i18n="common.view_details">عرض التفاصيل</button>
        </div>
      `;
  }

  generateTimeBreakdown() {
    return `
        <div class="time-breakdown-card">
          <h4 data-i18n="calendar.time_breakdown">توزيع الوقت</h4>
          <div class="breakdown-chart">
            <div class="breakdown-bar online" style="width: 0%"></div>
            <div class="breakdown-bar personal" style="width: 0%"></div>
            <div class="breakdown-bar workspace" style="width: 0%"></div>
            <div class="breakdown-bar in_person" style="width: 0%"></div>
          </div>
          <div class="breakdown-legend">
            <div class="breakdown-item online-item">
              <span data-i18n="calendar.online">عبر الإنترنت</span>: <span class="breakdown-hours">0س</span>
            </div>
            <div class="breakdown-item personal-item">
              <span data-i18n="calendar.personal">شخصي</span>: <span class="breakdown-hours">0س</span>
            </div>
            <div class="breakdown-item workspace-item">
              <span data-i18n="calendar.workspace">مساحة العمل</span>: <span class="breakdown-hours">0س</span>
            </div>
            <div class="breakdown-item in_person-item">
              <span data-i18n="calendar.in_person">حضوري</span>: <span class="breakdown-hours">0س</span>
            </div>
          </div>
        </div>
      `;
  }

  generateCalendarContent() {
    return `
        <div class="calendar-content">
          <div class="calendar-sidebar">
            ${this.generateMiniCalendar()}
            ${this.generateNextMeetingCard()}
            ${this.generateTimeBreakdown()}
            ${this.generateFilters()}
          </div>
          <div class="calendar-main-view">
            ${this.generateMonthView()}
            ${this.generateWeekView()}
            ${this.generateDayView()}
            <!-- Agenda view removed per UX request -->
          </div>
        </div>
      `;
  }

  // Provides full outer HTML for the calendar container. Kept separate so
  // smaller pieces (month/week/day, sidebar) can be unit-tested.
  generateCalendarHTML() {
    return `
      <div class="calendar-wrapper">
        <div class="calendar-header" style="display:flex;align-items:center;justify-content:space-between;">
          <div class="calendar-header-left" style="display:flex;align-items:center;gap:8px;">
            <button class="new-event-btn">إضافة حدث</button>
          </div>
          <div class="calendar-header-right" style="display:flex;align-items:center;gap:6px;">
            <button class="view-toggle ${this.view === "month" ? "active" : ""}" data-view="month">شهر</button>
            <button class="view-toggle ${this.view === "week" ? "active" : ""}" data-view="week">أسبوع</button>
            <button class="view-toggle ${this.view === "day" ? "active" : ""}" data-view="day">يوم</button>
          </div>
        </div>
        ${this.generateCalendarContent()}
      </div>
    `;
  }

  generateMiniCalendar() {
    // render weekday headers using translation keys (calendar.days.sun ...)
    const dayKeys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const defaultEn = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const defaultAr = [
      "أحد",
      "اثنين",
      "ثلاثاء",
      "أربعاء",
      "خميس",
      "جمعة",
      "سبت",
    ];

    return `
        <div class="mini-calendar" id="mini-calendar">
          <div class="mini-calendar-header">
            <h3 class="mini-calendar-title" id="mini-calendar-title">${this.getMonthYearString()}</h3>
            <div class="mini-calendar-nav">
              <button class="calendar-nav-btn prev-month">
                <i class="fas fa-chevron-left"></i>
              </button>
              <button class="calendar-nav-btn next-month">
                <i class="fas fa-chevron-right"></i>
              </button>
            </div>
          </div>
          <div class="week-days">
            ${dayKeys
              .map((k, idx) => {
                const en = defaultEn[idx];
                const ar = defaultAr[idx];
                const display = this.currentLanguage === "ar" ? ar : en;
                return `<div class="week-day" data-i18n="calendar.days.${k}">${display}</div>`;
              })
              .join("")}
          </div>
          <div class="calendar-days" id="calendar-days"></div>
        </div>
      `;
  }

  generateFilters() {
    return `
        <div class="calendar-filters" id="calendar-filters">
          <div class="filter-section">
            <h4 data-i18n="calendar.filter_by_type">تصفية حسب النوع</h4>
            <select class="filter-select" id="event-type-filter">
              <option value="all" data-i18n="calendar.all_events">كل الأحداث</option>
              <option value="meeting" data-i18n="calendar.meetings">الاجتماعات</option>
              <option value="personal" data-i18n="calendar.personal_events">شخصي</option>
              <option value="workspace" data-i18n="calendar.workspace_events">مساحة العمل</option>
            </select>
          </div>
          <div class="filter-section">
            <h4 data-i18n="calendar.filter_by_workspace">تصفية حسب مساحة العمل</h4>
            <select class="filter-select" id="workspace-filter">
              <option value="all" data-i18n="calendar.all_workspaces">كل مساحات العمل</option>
            </select>
          </div>
        </div>
      `;
  }

  generateMonthView() {
    return `
        <div class="month-view ${
          this.view === "month" ? "active" : ""
        }" id="month-view">
          <div class="month-view-container">
            <div class="month-header">
              <div class="month-nav">
                <button class="month-nav-btn prev-month">
                  <i class="fas fa-chevron-left"></i>
                </button>
                <button class="month-nav-btn next-month">
                  <i class="fas fa-chevron-right"></i>
                </button>
              </div>
              <h2 class="month-title" id="month-title">${this.getMonthYearString()}</h2>
              <button class="today-btn" data-i18n="calendar.today">اليوم</button>
            </div>
            <div class="month-grid" id="month-grid"></div>
          </div>
        </div>
      `;
  }

  generateWeekView() {
    return `
        <div class="week-view ${
          this.view === "week" ? "active" : ""
        }" id="week-view">
          <div class="week-view-container">
            <div class="week-header" id="week-header"></div>
            <div class="week-grid" id="week-grid"></div>
          </div>
        </div>
      `;
  }

  generateDayView() {
    return `
        <div class="day-view ${
          this.view === "day" ? "active" : ""
        }" id="day-view">
          <div class="day-view-container">
            <div class="day-header">
              <div class="day-nav">
                <button class="day-nav-btn prev-day">
                  <i class="fas fa-chevron-left"></i>
                </button>
                <button class="day-nav-btn next-day">
                  <i class="fas fa-chevron-right"></i>
                </button>
              </div>
              <h2 class="day-title" id="day-title">${this.getDayString()}</h2>
              <button class="today-btn" data-i18n="calendar.today">اليوم</button>
            </div>
            <div class="day-grid" id="day-grid"></div>
          </div>
        </div>
      `;
  }

  generateAgendaView() {
    return `
        <div class="agenda-view ${
          this.view === "agenda" ? "active" : ""
        }" id="agenda-view">
          <div class="agenda-header">
            <h2 data-i18n="calendar.agenda">جدول الأعمال</h2>
            <div class="agenda-nav">
              <button class="agenda-nav-btn prev">
                <i class="fas fa-chevron-left"></i>
              </button>
              <button class="agenda-nav-btn next">
                <i class="fas fa-chevron-right"></i>
              </button>
            </div>
          </div>
          <div class="agenda-list" id="agenda-list"></div>
        </div>
      `;
  }

  // Note: modal UI now leveraged via the shared modal component (modal.mjs)
  generateEventFormModal() {
    // Restore original full event form modal markup (IDs used throughout the module)
    return `
        <div class="event-form-modal" id="event-form-modal">
          <div class="modal-content event-form-content">
            <div class="modal-header">
              <h3 id="event-form-title" data-i18n="calendar.create_event">إنشاء حدث</h3>
              <button class="modal-close" id="event-form-close">
                <i class="fas fa-times"></i>
              </button>
            </div>
            <div class="modal-body">
            <form id="event-form" class="event-form">
              <div class="form-grid">
                <div class="form-group">
                  <label for="event-title" data-i18n="calendar.event_title">عنوان الحدث</label>
                  <input class="form-input" type="text" id="event-title" name="title" required placeholder="" data-i18n-placeholder="calendar.add_title_placeholder">
                </div>

                <div class="form-group">
                  <label for="event-description" data-i18n="calendar.event_description">الوصف</label>
                  <textarea class="form-textarea" id="event-description" name="description" placeholder="" data-i18n-placeholder="calendar.write_details_placeholder"></textarea>
                </div>

                <div class="form-group">
                  <label for="event-start-time" data-i18n="calendar.start_time">Start Time</label>
                  <input class="form-input" type="datetime-local" id="event-start-time" name="start_time" required>
                </div>

                <div class="form-group">
                  <label for="event-end-time" data-i18n="calendar.end_time">End Time</label>
                  <input class="form-input" type="datetime-local" id="event-end-time" name="end_time" required>
                </div>

                <div class="form-group">
                  <label for="event-room-select" data-i18n="calendar.room_label">غرفة (اختياري)</label>
                  <select id="event-room-select" name="room_id" class="form-select">
                    <option value="" data-i18n="calendar.no_room">-- لا غرفة --</option>
                  </select>
                </div>

                <div class="form-group">
                  <label for="event-meeting-link">رابط الاجتماع</label>
                  <input class="form-input" type="text" id="event-meeting-link" name="meeting_link" readonly placeholder="سيتم إنشاء رابط الاجتماع بعد الحفظ">
                </div>

                <div class="form-group">
                  <label for="event-participants" data-i18n="calendar.participants">المشاركون</label>
                  <input class="form-input" type="text" id="event-participants" name="participants" placeholder="" data-i18n-placeholder="calendar.attendees">
                </div>

                <div class="form-group">
                  <label for="event-type" data-i18n="calendar.event_type">نوع الحدث</label>
                  <select id="event-type" name="event_type" class="form-select">
                    <option value="meeting" data-i18n="calendar.meeting">اجتماع</option>
                    <option value="personal" data-i18n="calendar.personal">شخصي</option>
                    <option value="workspace" data-i18n="calendar.workspace">مساحة عمل</option>
                  </select>
                </div>

                <div class="form-group" id="location-field" style="display:none;">
                  <label for="event-location" data-i18n="calendar.location">Location</label>
                  <input class="form-input" type="text" id="event-location" name="location" placeholder="" data-i18n-placeholder="calendar.enter_location_placeholder">
                </div>

                <div class="form-group">
                  <label for="event-status" data-i18n="calendar.status">الحالة</label>
                  <select id="event-status" name="meeting_status" class="form-select">
                    <option value="scheduled" data-i18n="calendar.scheduled">مجدول</option>
                    <option value="in-progress" data-i18n="calendar.in_progress">قيد التنفيذ</option>
                    <option value="finished" data-i18n="calendar.finished">منتهي</option>
                    <option value="cancelled" data-i18n="calendar.cancelled">ملغى</option>
                  </select>
                </div>

                <div class="form-group form-group-inline">
                  <label>
                    <input type="checkbox" id="event-recurring" name="is_recurring">
                    <span data-i18n="calendar.recurring_event">حدث متكرر</span>
                  </label>
                </div>

                <div class="form-group form-group-inline">
                  <label>
                    <input type="checkbox" id="event-create-google" name="create_google_meet">
                    <span>إنشاء اجتماع Google</span>
                  </label>
                </div>

                <div class="recurring-options" id="recurring-options" style="display:none;">
                  <div class="form-group">
                    <label for="recurrence-pattern" data-i18n="calendar.recurrence_pattern">نمط التكرار</label>
                    <select id="recurrence-pattern" name="recurrence_pattern" class="form-select">
                      <option value="daily" data-i18n="calendar.daily">يومي</option>
                      <option value="weekly" data-i18n="calendar.weekly">أسبوعي</option>
                      <option value="monthly" data-i18n="calendar.monthly">شهري</option>
                      <option value="yearly" data-i18n="calendar.yearly">سنوي</option>
                    </select>
                  </div>
                </div>
              </div>

              
              </form>
              </div>
              <div class="modal-footer">
                <div style="display:flex;gap:8px;justify-content:flex-end;padding:12px;">
                  <button type="button" class="btn btn-secondary" id="event-form-cancel">إلغاء</button>
                  <button type="submit" form="event-form" class="btn btn-primary" id="event-form-save">حفظ</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
  }

  // ✅ جديد: دالة للحصول على تاريخ بداية النطاق المرئي
  getVisibleStartDate() {
    const start = new Date(
      this.currentDate.getFullYear(),
      this.currentDate.getMonth(),
      1,
    );
    start.setDate(start.getDate() - 7); // تحميل أسبوع إضافي قبل الشهر
    return start;
  }

  // ✅ جديد: دالة للحصول على تاريخ نهاية النطاق المرئي
  getVisibleEndDate() {
    const end = new Date(
      this.currentDate.getFullYear(),
      this.currentDate.getMonth() + 1,
      0,
    );
    end.setDate(end.getDate() + 7); // تحميل أسبوع إضافي بعد الشهر
    return end;
  }

  // NOTE: duplicate/older loadEvents implementation removed. The consolidated
  // loadEvents implementation appears later in this file and contains the
  // full filtering, rendering and update logic. Keeping a single implementation
  // prevents race conditions and inconsistent state.

  openAddEventModal(eventData = null, options = {}) {
    console.log("🔥 فتح نموذج إضافة/تعديل حدث...");

    // تحديد معرّف مساحة العمل الافتراضي
    const targetWorkspaceId =
      options.workspaceId ||
      this.getCurrentWorkspaceId() ||
      (this.isWorkspaceCalendar ? this.options.workspaceId : null);

    // 1. تجميع البيانات الافتراضية
    const formData = { ...eventData, workspace_id: targetWorkspaceId };

    // Ensure modal markup exists in DOM before attempting to show/populate it
    try {
      let modal = document.getElementById("event-form-modal");
      if (!modal) {
        // Always inject into body to avoid clipping by container overflow
        document.body.insertAdjacentHTML(
          "beforeend",
          this.generateEventFormModal(),
        );
        modal = document.getElementById("event-form-modal");
      }

      // Now populate/show via showEventForm
      if (typeof this.showEventForm === "function") {
        this.showEventForm(formData);

        // Fallback: ensure the DOM modal is visible if the shared modal module
        // isn't present or didn't display it (helps when dynamic module import fails)
        try {
          if (modal) {
            if (window.openModalFromModule) {
              try {
                window.openModalFromModule(modal);
              } catch (e) {}
            } else {
            }

            // ensure close button hides it
            const closeBtn = modal.querySelector("#event-form-close");
            if (closeBtn && !closeBtn.dataset.listenerAttached) {
              closeBtn.addEventListener("click", (ev) => {
                ev.preventDefault();
                try {
                  if (
                    window.openModalFromModule &&
                    typeof window.closeModal === "function"
                  ) {
                    window.closeModal();
                  } else {
                    modal.style.display = "none";
                  }
                } catch (err) {
                  modal.style.display = "none";
                }
              });
              closeBtn.dataset.listenerAttached = "1";
            }
          }
        } catch (err) {
          console.warn(
            "Could not force-show event form modal (fallback):",
            err,
          );
        }

        // Debugging aid: log modal presence and computed styles, and force visible inline styles
        try {
          const debugModal = document.getElementById("event-form-modal");
          if (debugModal) {
            console.log("[Calendar DEBUG] modal present:", !!debugModal);
            try {
              const cs = window.getComputedStyle(debugModal);
              console.log(
                `[Calendar DEBUG] modal computed display=${cs.display}, visibility=${cs.visibility}, opacity=${cs.opacity}, zIndex=${cs.zIndex}`,
              );
            } catch (e) {}
            // force visible styles
            // force visible with !important to override aggressive styles
            debugModal.style.setProperty("display", "block", "important");
            debugModal.style.setProperty("visibility", "visible", "important");
            debugModal.style.setProperty("opacity", "1", "important");
            debugModal.style.setProperty("position", "fixed", "important");
            debugModal.style.setProperty("top", "45%", "important");
            debugModal.style.setProperty("left", "45%", "important");
            debugModal.style.setProperty(
              "transform",
              "translate(-50%, -50%)",
              "important",
            );
            debugModal.style.setProperty("z-index", "21000", "important");
            // make it fully interactive
            debugModal.style.setProperty("pointer-events", "auto", "important");
            try {
              console.log(
                "[Calendar DEBUG] modal outerHTML snippet:",
                debugModal.outerHTML.slice(0, 300),
              );
              const cs2 = window.getComputedStyle(debugModal);
              console.log(
                `[Calendar DEBUG] after-forcing computed display=${cs2.display}, visibility=${cs2.visibility}, opacity=${cs2.opacity}, zIndex=${cs2.zIndex}`,
              );
            } catch (e) {}
          } else {
            console.warn(
              "[Calendar DEBUG] modal element still not found after injection",
            );
          }
        } catch (e) {
          console.warn("[Calendar DEBUG] error inspecting modal:", e);
        }
      } else {
        // رسالة تحذير إذا لم يتم تعريف منطق عرض النموذج بعد
        console.warn(
          "⚠️ لم يتم تعريف دالة 'this.showEventForm' لفتح نموذج الحدث بعد.",
        );
      }
    } catch (err) {
      console.warn("openAddEventModal error:", err);
    }
  }

  async handleEventSubmission(formData, eventId = null, isEditMode = false) {
    const method = isEditMode ? "PUT" : "POST";
    let apiUrl = "";

    // 🚨 النقطة الحاسمة: تحديد ما إذا كان الحدث لمساحة العمل أو شخصي
    const targetWorkspaceId =
      formData.workspace_id || this.options?.workspaceId;

    if (targetWorkspaceId && !isEditMode) {
      // ✅ المسار الصحيح: إنشاء حدث جديد في مساحة العمل
      // هذا المسار سيؤدي إلى calendarController.createWorkspaceEvent
      apiUrl = `/api/v1/workspaces/${targetWorkspaceId}/calendar/events`;
      formData.event_type = "workspace"; // تأكد من تعيين النوع

      // ملاحظة: لا حاجة لإضافة workspace_id هنا مرة أخرى إذا كان موجوداً في formData
    } else if (isEditMode) {
      // editing: update specific event endpoint if eventId provided
      if (eventId) {
        apiUrl = `/api/v1/calendar/events/${encodeURIComponent(eventId)}`;
      } else {
        apiUrl = `/api/v1/calendar/events`;
      }
    } else {
      // create personal event (not workspace)
      apiUrl = `/api/v1/calendar/events`;
      formData.event_type = formData.event_type || "personal";
    }

    // Ensure start_time/end_time are normalized to ISO (convert datetime-local -> UTC ISO)
    try {
      const normalizeIfLocal = (v) => {
        if (!v) return null;
        if (typeof v === "string" && /[zZ]$/.test(v)) return v;
        if (typeof v === "string" && /[+\-]\d{2}:?\d{2}$/.test(v)) return v;
        let s = String(v).replace(" ", "T");
        const d = new Date(s);
        if (isNaN(d.getTime())) return v;
        return d.toISOString();
      };

      formData.start_time = normalizeIfLocal(formData.start_time);
      formData.end_time = normalizeIfLocal(formData.end_time);
    } catch (e) {
      // fallback: leave values as-is
    }

    // If creating an internal room, ensure we have a room identifier and a meeting link
    try {
      if (!isEditMode && formData.create_internal_room) {
        if (!formData.room_id) {
          formData.room_id = `rand-${Date.now().toString(36)}-${Math.random()
            .toString(36)
            .slice(2, 8)}`;
        }
        if (!formData.meeting_link) {
          try {
            formData.meeting_link = `${window.location.origin.replace(/\/$/, "")}/room/${encodeURIComponent(
              formData.room_id,
            )}`;
          } catch (e) {
            formData.meeting_link = `/room/${encodeURIComponent(formData.room_id)}`;
          }
        }
      }
    } catch (e) {}

    // إرسال الطلب إلى الخادم
    const response = await fetch(apiUrl, {
      method: method,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(this.getAuthToken
          ? this.getAuthToken()
            ? { Authorization: `Bearer ${this.getAuthToken()}` }
            : {}
          : {}),
      },
      body: JSON.stringify(formData),
    });

    // handle non-OK responses gracefully and avoid JSON parse errors when server returns HTML
    let resText;
    try {
      resText = await response.text();
    } catch (e) {
      throw new Error("فشل الاتصال بالخادم.");
    }

    if (!response.ok) {
      // try parse JSON error body, otherwise include plain text
      try {
        const errJson = JSON.parse(resText);
        throw new Error(errJson.error || JSON.stringify(errJson));
      } catch (e) {
        // resText may be HTML (login page, 404) — surface it for debugging
        throw new Error(resText || "فشل حفظ الحدث.");
      }
    }

    // parse successful JSON body
    let resData = {};
    try {
      resData = JSON.parse(resText);
    } catch (e) {
      // if server returned HTML unexpectedly, surface it
      throw new Error(
        "الخادم أعاد استجابة غير متوقعة: " + resText.slice(0, 200),
      );
    }

    // إذا أعاد الخادم حدثاً، حدّث ذاكرة العميل محلياً لتجنب انتظار تحميل كامل
    try {
      if (resData.event) {
        // update or insert locally so UI can reflect immediately
        try {
          const idx = (this.events || []).findIndex(
            (e) => e.event_id === resData.event.event_id,
          );
          if (idx > -1) {
            this.events[idx] = resData.event;
          } else {
            this.events = (this.events || []).concat([resData.event]);
          }

          // if backend returned a meeting link (Google Meet), populate the form field if present
          if (resData.event.meeting_link) {
            const meetingInput = document.getElementById("event-meeting-link");
            if (meetingInput) meetingInput.value = resData.event.meeting_link;
          }

          this.showNotification("Event saved", "info");
        } catch (inner) {
          console.warn("Could not update local events cache:", inner);
        }
      }
    } catch (e) {
      // non-fatal
    }

    // بعد الحفظ بنجاح، أعد تحميل الأحداث لضمان التزامن الكامل
    await this.loadEvents();

    return resData;
  }

  // ✅ دالة عرض قائمة الاجتماعات القادمة (مخصصة للتقويم الشخصي / لوحة القيادة الشخصية)
  renderUpcomingList() {
    const upcomingContainer = document.querySelector("#upcoming-events-list");
    if (!upcomingContainer) return;

    // ... (منطق عرض القائمة القادمة الشخصية - كما في السؤال الأصلي)
    upcomingContainer.innerHTML = ""; // تفريغ القائمة

    if (this.upcomingEvents.length === 0) {
      upcomingContainer.innerHTML =
        '<p class="no-events-message">لا توجد اجتماعات قادمة.</p>';
      return;
    }

    this.upcomingEvents.slice(0, 5).forEach((event) => {
      // عرض أول 5 أحداث فقط
      const eventItem = document.createElement("div");
      eventItem.className = "event-list-item";
      eventItem.innerHTML = `
                <div class="event-time">${new Date(
                  event.start_time,
                ).toLocaleTimeString(
                  this.currentLanguage === "ar" ? "ar-SA-u-nu-latn" : "en-US",
                )}</div>
                <div class="event-details">
                    <div class="event-title">${event.title}</div>
                    <div class="event-source">المصدر: ${
                      event.source_type || "شخصي"
                    }</div>
                </div>
            `;
      upcomingContainer.appendChild(eventItem);
    });
  }

  // NEW METHOD: Add this to fix Error 1
  // day: day of month for the target month defined by monthOffset
  // monthOffset: -1 for previous month, 0 for current, +1 for next month
  createMonthDayElement(day, isOtherMonth, monthOffset = 0) {
    const year = this.currentDate.getFullYear();
    const month = this.currentDate.getMonth();

    const dayElement = document.createElement("div");
    dayElement.className = "month-day";

    if (isOtherMonth) {
      dayElement.classList.add("other-month");
    }

    // Create date for this day in the correct month using monthOffset
    const targetMonthIndex = month + (Number(monthOffset) || 0);
    const dayDate = new Date(year, targetMonthIndex, day);
    // format local YYYY-MM-DD to avoid UTC rollovers when serializing
    const yy = dayDate.getFullYear();
    const mm = String(dayDate.getMonth() + 1).padStart(2, "0");
    const dd = String(dayDate.getDate()).padStart(2, "0");
    const dateStr = `${yy}-${mm}-${dd}`;
    dayElement.setAttribute("data-date", dateStr);

    // Day number
    const dayNumber = document.createElement("div");
    dayNumber.className = "month-day-number";
    dayNumber.textContent = day;
    dayElement.appendChild(dayNumber);

    // Events container
    const eventsContainer = document.createElement("div");
    eventsContainer.className = "month-day-events";

    // Get events for this day (use normalized dayDate without time offsets)
    const dayEvents = this.getEventsForDate(
      new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate()),
    );

    // Show up to 3 events, then "+X more"
    const eventsToShow = dayEvents.slice(0, 3);
    const extraEventsCount = dayEvents.length - 3;

    eventsToShow.forEach((event) => {
      const eventElement = document.createElement("div");
      eventElement.className = `month-event ${this.getEventColor(event)}`;
      eventElement.textContent = event.title;
      eventElement.setAttribute("data-event-id", event.event_id);
      eventsContainer.appendChild(eventElement);
    });

    if (extraEventsCount > 0) {
      const moreElement = document.createElement("div");
      moreElement.className = "month-event-more";
      moreElement.textContent = `+${extraEventsCount} more`;
      eventsContainer.appendChild(moreElement);
    }

    dayElement.appendChild(eventsContainer);
    return dayElement;
  }

  renderMiniCalendar() {
    const year = this.currentDate.getFullYear();
    const month = this.currentDate.getMonth();
    const today = new Date();

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = new Date(year, month, 1).getDay();

    const calendarDays = document.getElementById("calendar-days");
    if (!calendarDays) return;

    calendarDays.innerHTML = "";

    // Add empty cells
    for (let i = 0; i < firstDayOfMonth; i++) {
      const emptyCell = document.createElement("div");
      emptyCell.className = "calendar-day empty";
      calendarDays.appendChild(emptyCell);
    }

    // Add days
    for (let i = 1; i <= daysInMonth; i++) {
      const dayCell = document.createElement("button");
      dayCell.className = "calendar-day";
      dayCell.textContent = i;
      dayCell.setAttribute(
        "data-date",
        `${year}-${String(month + 1).padStart(2, "0")}-${String(i).padStart(
          2,
          "0",
        )}`,
      );

      if (
        i === today.getDate() &&
        month === today.getMonth() &&
        year === today.getFullYear()
      ) {
        dayCell.classList.add("today");
        dayCell.setAttribute("aria-current", "date");
      }

      calendarDays.appendChild(dayCell);
    }

    // Update title
    const titleElement = document.getElementById("mini-calendar-title");
    if (titleElement) {
      titleElement.textContent = this.getMonthYearString();
    }
  }

  renderCurrentView() {
    this.hideAllViews();

    // Activate the requested view and render its content
    if (this.view === "month") {
      const el = document.getElementById("month-view");
      if (el) el.classList.add("active");
      try {
        this.renderMonthView();
      } catch (e) {
        console.error("Error rendering month view:", e);
      }
    } else if (this.view === "week") {
      const el = document.getElementById("week-view");
      if (el) el.classList.add("active");
      try {
        this.renderWeekView();
      } catch (e) {
        console.error("Error rendering week view:", e);
      }
    } else if (this.view === "day") {
      const el = document.getElementById("day-view");
      if (el) el.classList.add("active");
      try {
        this.renderDayView();
      } catch (e) {
        console.error("Error rendering day view:", e);
      }
    } else if (this.view === "agenda") {
      const el = document.getElementById("agenda-view");
      if (el) el.classList.add("active");
      try {
        this.renderAgendaView();
      } catch (e) {
        console.error("Error rendering agenda view:", e);
      }
    }
  }

  renderMonthView() {
    const year = this.currentDate.getFullYear();
    const month = this.currentDate.getMonth();
    const today = new Date();

    const monthGrid = document.getElementById("month-grid");
    if (!monthGrid) return;

    monthGrid.innerHTML = "";

    // Add weekday headers
    const weekdays =
      this.currentLanguage === "ar"
        ? ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"]
        : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    weekdays.forEach((weekday) => {
      const weekdayElement = document.createElement("div");
      weekdayElement.className = "month-weekday";
      weekdayElement.textContent = weekday;
      monthGrid.appendChild(weekdayElement);
    });

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = new Date(year, month, 1).getDay();
    const prevMonthDays = new Date(year, month, 0).getDate();

    // Previous month days
    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      const dayElement = this.createMonthDayElement(
        prevMonthDays - i,
        true,
        -1,
      );
      monthGrid.appendChild(dayElement);
    }

    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const dayElement = this.createMonthDayElement(i, false, 0);
      if (
        i === today.getDate() &&
        month === today.getMonth() &&
        year === today.getFullYear()
      ) {
        dayElement.classList.add("today");
      }
      monthGrid.appendChild(dayElement);
    }

    // Next month filler days to ensure a 6-row calendar (42 cells)
    const existing = monthGrid.querySelectorAll(
      ".month-weekday, .month-day, .month-day.other-month",
    ).length;
    // subtract the 7 weekday headers we already added
    const dayCells = existing - 7;
    const cellsNeeded = 42 - dayCells;
    for (let i = 1; i <= cellsNeeded; i++) {
      const nextEl = this.createMonthDayElement(i, true, 1);
      nextEl.classList.add("other-month");
      monthGrid.appendChild(nextEl);
    }

    // Update title
    const titleElement = document.getElementById("month-title");
    if (titleElement) {
      titleElement.textContent = this.getMonthYearString();
    }

    // attach click handlers for day cells (delegation handled elsewhere but ensure here)
    monthGrid.querySelectorAll(".month-day").forEach((dayEl) => {
      dayEl.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const dateStr = dayEl.getAttribute("data-date");
        if (!dateStr) return;
        // switch to day view for clicked date
        try {
          // parse YYYY-MM-DD as local date to avoid UTC midnight shift issues
          const parts = dateStr.split("-").map((p) => parseInt(p, 10));
          if (parts.length >= 3 && !isNaN(parts[0])) {
            const [y, m, d] = parts;
            this.currentDate = new Date(y, m - 1, d);
          } else {
            this.currentDate = new Date(dateStr);
          }
          this.switchView("day");
        } catch (e) {
          console.warn("Failed to parse clicked month day date:", dateStr, e);
        }
      });
    });
  }

  renderWeekView() {
    const weekDates = document.getElementById("week-header");
    const timeGrid = document.getElementById("week-grid");

    if (!weekDates || !timeGrid) return;

    // Configuration for visual grid
    const hourStart = 8;
    const hourEnd = 19; // inclusive
    const slotHeight = 60; // px per hour
    const hoursCount = hourEnd - hourStart + 1;
    const columnHeight = hoursCount * slotHeight;

    // Calculate week start (Sunday)
    const weekStart = new Date(this.currentDate);
    weekStart.setDate(this.currentDate.getDate() - this.currentDate.getDay());

    // header
    weekDates.innerHTML = "";
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 0; i < 7; i++) {
      const currentDay = new Date(weekStart);
      currentDay.setDate(weekStart.getDate() + i);
      const dayHeader = document.createElement("div");
      dayHeader.className = "week-day-header";
      dayHeader.innerHTML = `
          <div class="week-day-name">${days[i]}</div>
          <div class="week-day-number">${currentDay.getDate()}</div>
        `;
      weekDates.appendChild(dayHeader);
    }
    const gridInner = document.createElement("div");
    gridInner.className = "week-grid-inner";
    gridInner.style.display = "flex";

    // Time labels column
    const labelsCol = document.createElement("div");
    labelsCol.className = "week-time-labels-col";
    labelsCol.style.display = "flex";
    labelsCol.style.flexDirection = "column";
    labelsCol.style.width = "60px";
    labelsCol.style.marginRight = "8px";

    for (let h = hourStart; h <= hourEnd; h++) {
      const lbl = document.createElement("div");
      lbl.className = "week-time-label";
      lbl.style.height = `${slotHeight}px`;
      lbl.style.lineHeight = `${slotHeight}px`;
      lbl.textContent = `${h}:00`;
      labelsCol.appendChild(lbl);
    }

    gridInner.appendChild(labelsCol);

    // Day columns container (with an all-day row on top and hourly slot grid)
    const dayCols = [];
    for (let d = 0; d < 7; d++) {
      const dayCol = document.createElement("div");
      dayCol.className = "week-day-column";
      dayCol.style.position = "relative";
      dayCol.style.flex = "1 1 0";
      dayCol.style.borderLeft = "1px solid #eee";
      dayCol.style.minWidth = "120px";
      dayCol.style.height = `${columnHeight + 40}px`;
      dayCol.style.background = "transparent";

      // all-day area
      const allDay = document.createElement("div");
      allDay.className = "week-all-day";
      allDay.style.height = "40px";
      allDay.style.borderBottom = "1px solid #eee";
      allDay.style.position = "relative";
      allDay.style.background = "#fafafa";
      dayCol.appendChild(allDay);

      // hourly slots container
      const slotsContainer = document.createElement("div");
      slotsContainer.className = "week-slots";
      slotsContainer.style.position = "relative";
      slotsContainer.style.height = `${columnHeight}px`;
      slotsContainer.style.boxSizing = "border-box";

      // create hour background lines so clicking has regions
      for (let h = 0; h < hoursCount; h++) {
        const slot = document.createElement("div");
        slot.className = "week-slot";
        slot.style.height = `${slotHeight}px`;
        slot.style.borderBottom = "1px dashed #f0f0f0";
        slot.dataset.hour = hourStart + h;
        slotsContainer.appendChild(slot);
      }

      dayCol.appendChild(slotsContainer);

      dayCols.push(dayCol);
      gridInner.appendChild(dayCol);
    }

    timeGrid.appendChild(gridInner);

    // Place events into day columns as absolutely positioned blocks
    for (let d = 0; d < 7; d++) {
      const dayDate = new Date(weekStart);
      dayDate.setDate(weekStart.getDate() + d);
      const dayStart = new Date(dayDate);
      dayStart.setHours(hourStart, 0, 0, 0);
      const dayEnd = new Date(dayDate);
      dayEnd.setHours(hourEnd + 1, 0, 0, 0);

      // find events overlapping this day window
      const eventsForDay = (this.events || []).filter((ev) => {
        try {
          const evStart = new Date(ev.start_time);
          const evEnd = ev.end_time
            ? new Date(ev.end_time)
            : new Date(evStart.getTime() + 60 * 60 * 1000);
          return evEnd > dayStart && evStart < dayEnd;
        } catch (e) {
          return false;
        }
      });

      for (const ev of eventsForDay) {
        try {
          const evStart = new Date(ev.start_time);
          const evEnd = new Date(ev.end_time);

          // clamp to visible window
          const start = evStart < dayStart ? dayStart : evStart;
          const end = evEnd > dayEnd ? dayEnd : evEnd;

          const minutesFromStart = (start - dayStart) / (1000 * 60);
          const durationMinutes = Math.max(15, (end - start) / (1000 * 60));

          const top = (minutesFromStart / 60) * slotHeight;
          const height = (durationMinutes / 60) * slotHeight;

          const evDiv = document.createElement("div");
          evDiv.className = `week-event ${this.getEventColor(ev)}`;
          evDiv.style.position = "absolute";
          evDiv.style.left = "4px";
          evDiv.style.right = "4px";
          // account for all-day area offset (40px)
          evDiv.style.top = `${40 + top}px`;
          evDiv.style.height = `${Math.max(20, height)}px`;
          evDiv.style.overflow = "hidden";
          evDiv.style.padding = "4px";
          evDiv.style.borderRadius = "4px";
          evDiv.textContent = ev.title;
          const eventIdAttr = ev.event_id || ev.id || ev.uuid || ev._id || "";
          if (eventIdAttr) evDiv.setAttribute("data-event-id", eventIdAttr);
          try {
            evDiv.dataset.eventId = eventIdAttr;
          } catch (e) {}
          evDiv.style.cursor = "pointer";
          evDiv.addEventListener("click", (e) => {
            e.stopPropagation();
            try {
              const idToShow =
                eventIdAttr || ev.event_id || ev.id || ev.uuid || ev._id;
              this.showEventDetails(idToShow);
            } catch (err) {
              console.warn("week event click handler error", err);
            }
          });

          // append into the slots container area so absolute top works relative to dayCol
          dayCols[d].appendChild(evDiv);
        } catch (err) {
          console.error("Error rendering week event:", err);
        }
      }
    }

    // clicking on a day column or slot should open a create-event modal prefilled
    dayCols.forEach((col, idx) => {
      col.addEventListener("click", (e) => {
        // ignore clicks on events
        if (e.target.closest(".week-event")) return;
        const rect = col.getBoundingClientRect();
        const y = e.clientY - rect.top - 40; // subtract all-day area
        const minutes = Math.max(0, Math.floor((y / slotHeight) * 60));
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + idx);
        const start = new Date(date);
        const hour = hourStart + Math.floor(minutes / 60);
        start.setHours(hour, minutes % 60, 0, 0);
        const end = new Date(start);
        end.setMinutes(end.getMinutes() + 60);
        this.openAddEventModal(
          { start_time: start.toISOString(), end_time: end.toISOString() },
          { workspaceId: this.getCurrentWorkspaceId() },
        );
      });
    });
  }

  renderDayView() {
    const dayGrid = document.getElementById("day-grid");
    if (!dayGrid) return;

    const hourStart = 8;
    const hourEnd = 19;
    const slotHeight = 60;
    const hoursCount = hourEnd - hourStart + 1;
    const columnHeight = hoursCount * slotHeight;

    dayGrid.innerHTML = "";
    dayGrid.style.position = "relative";
    dayGrid.style.height = `${columnHeight}px`;
    dayGrid.style.borderLeft = "1px solid #eee";

    // Render hourly slot rows and labels (labels left-aligned inside grid for simplicity)
    for (let h = hourStart; h <= hourEnd; h++) {
      const hrLine = document.createElement("div");
      hrLine.className = "day-time-line";
      hrLine.style.position = "absolute";
      hrLine.style.left = "0";
      hrLine.style.right = "0";
      hrLine.style.top = `${(h - hourStart) * slotHeight}px`;
      hrLine.style.height = `${slotHeight}px`;
      hrLine.style.borderBottom = "1px solid #f0f0f0";

      const label = document.createElement("div");
      label.className = "day-time-label";
      label.style.position = "absolute";
      label.style.left = "4px";
      label.style.top = `${(h - hourStart) * slotHeight}px`;
      label.style.width = "56px";
      label.style.lineHeight = `${slotHeight}px`;
      label.style.fontSize = "12px";
      label.style.color = "#666";
      label.textContent = `${h}:00`;

      dayGrid.appendChild(hrLine);
      dayGrid.appendChild(label);
    }

    // Place events for the single day
    const dayDate = new Date(this.currentDate);
    dayDate.setHours(0, 0, 0, 0);
    const dayStart = new Date(dayDate);
    dayStart.setHours(hourStart, 0, 0, 0);
    const dayEnd = new Date(dayDate);
    dayEnd.setHours(hourEnd + 1, 0, 0, 0);

    const eventsForDay = (this.events || []).filter((ev) => {
      try {
        const evStart = new Date(ev.start_time);
        const evEnd = ev.end_time
          ? new Date(ev.end_time)
          : new Date(evStart.getTime() + 60 * 60 * 1000);
        return evEnd > dayStart && evStart < dayEnd;
      } catch (e) {
        return false;
      }
    });

    for (const ev of eventsForDay) {
      try {
        const evStart = new Date(ev.start_time);
        const evEnd = ev.end_time
          ? new Date(ev.end_time)
          : new Date(evStart.getTime() + 60 * 60 * 1000);

        const start = evStart < dayStart ? dayStart : evStart;
        const end = evEnd > dayEnd ? dayEnd : evEnd;

        const minutesFromStart = (start - dayStart) / (1000 * 60);
        const durationMinutes = Math.max(15, (end - start) / (1000 * 60));

        const top = (minutesFromStart / 60) * slotHeight;
        const height = (durationMinutes / 60) * slotHeight;

        const evDiv = document.createElement("div");
        evDiv.className = `day-event ${this.getEventColor(ev)}`;
        evDiv.style.position = "absolute";
        evDiv.style.left = "4px";
        evDiv.style.right = "4px";
        evDiv.style.top = `${top}px`;
        evDiv.style.height = `${Math.max(20, height)}px`;
        evDiv.style.overflow = "hidden";
        evDiv.style.padding = "4px";
        evDiv.style.borderRadius = "4px";
        evDiv.textContent = ev.title;
        const eventIdAttr = ev.event_id || ev.id || ev.uuid || ev._id || "";
        if (eventIdAttr) evDiv.setAttribute("data-event-id", eventIdAttr);
        try {
          evDiv.dataset.eventId = eventIdAttr;
        } catch (e) {}
        evDiv.style.cursor = "pointer";
        evDiv.addEventListener("click", (e) => {
          e.stopPropagation();
          try {
            this.showEventDetails(eventIdAttr);
          } catch (err) {}
        });

        dayGrid.appendChild(evDiv);
      } catch (err) {
        console.error("Error rendering day event:", err);
      }
    }

    // clicking the day grid will open a create modal for that hour
    dayGrid.addEventListener("click", (e) => {
      if (e.target.closest(".day-event")) return;
      const rect = dayGrid.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const minutesFromStart = Math.max(0, Math.floor((y / slotHeight) * 60));
      const start = new Date(this.currentDate);
      start.setHours(
        hourStart + Math.floor(minutesFromStart / 60),
        minutesFromStart % 60,
        0,
        0,
      );
      const end = new Date(start);
      end.setHours(start.getHours() + 1);
      this.openAddEventModal(
        { start_time: start.toISOString(), end_time: end.toISOString() },
        { workspaceId: this.getCurrentWorkspaceId() },
      );
    });

    // Update title
    const titleElement = document.getElementById("day-title");
    if (titleElement) {
      titleElement.textContent = this.getDayString();
    }
  }

  renderAgendaView() {
    const agendaList = document.getElementById("agenda-list");
    if (!agendaList) return;

    // Get events for next 30 days
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 30);

    const agendaEvents = this.events
      .filter((event) => {
        const eventDate = new Date(event.start_time);
        return eventDate >= startDate && eventDate <= endDate;
      })
      .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

    agendaList.innerHTML = "";

    if (agendaEvents.length === 0) {
      agendaList.innerHTML = `<div class="agenda-empty" data-i18n="calendar.no_upcoming_events">No upcoming events</div>`;
      return;
    }

    // Group by date
    const groupedEvents = {};
    agendaEvents.forEach((event) => {
      const dateKey = new Date(event.start_time).toDateString();
      if (!groupedEvents[dateKey]) {
        groupedEvents[dateKey] = [];
      }
      groupedEvents[dateKey].push(event);
    });

    // Render groups
    Object.keys(groupedEvents)
      .sort((a, b) => new Date(a) - new Date(b))
      .forEach((dateKey) => {
        const tz =
          (window.userSettings && window.userSettings.timezone) ||
          Intl.DateTimeFormat().resolvedOptions().timeZone;
        const dateHeader = document.createElement("div");
        dateHeader.className = "agenda-date-header";
        const locale =
          this.currentLanguage === "ar" ? "ar-SA-u-nu-latn" : "en-US";
        dateHeader.textContent = new Date(dateKey).toLocaleDateString(locale, {
          weekday: "long",
          month: "long",
          day: "numeric",
          timeZone: tz,
        });
        agendaList.appendChild(dateHeader);

        groupedEvents[dateKey].forEach((event) => {
          try {
            const item = document.createElement("div");
            item.className = "agenda-item";
            const start = event.start_time ? new Date(event.start_time) : null;
            const end = event.end_time ? new Date(event.end_time) : null;
            const locale =
              this.currentLanguage === "ar" ? "ar-SA-u-nu-latn" : "en-US";
            const timeText = start
              ? start.toLocaleTimeString(locale, {
                  hour: "2-digit",
                  minute: "2-digit",
                }) +
                (end
                  ? ` - ${end.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`
                  : "")
              : "";
            item.innerHTML = `
              <div class="agenda-item-time">${timeText}</div>
              <div class="agenda-item-content">
                <div class="agenda-item-title">${event.title || event.summary || "(No title)"}</div>
                <div class="agenda-item-meta">${event.event_type || ""} ${event.workspace_id ? `• ${event.workspace_id}` : ""}</div>
              </div>`;
            item.setAttribute(
              "data-event-id",
              event.event_id || event.id || "",
            );
            item.addEventListener("click", (e) => {
              e.stopPropagation();
              try {
                this.showEventDetails(event.event_id || event.id);
              } catch (err) {}
            });
            agendaList.appendChild(item);
          } catch (err) {
            console.warn("Error rendering agenda event:", err);
          }
        });
      });
  }

  renderFilters() {
    const eventTypeFilter = document.getElementById("event-type-filter");
    const workspaceFilter = document.getElementById("workspace-filter");

    if (eventTypeFilter) {
      eventTypeFilter.value = this.filters.type;
    }
    if (workspaceFilter) {
      workspaceFilter.value = this.filters.workspace;
    }

    // Load workspace options
    this.loadWorkspaceOptions();
  }

  async loadWorkspaceOptions() {
    try {
      console.log("[Calendar] Loading workspace options...");

      const workspaceFilter = document.getElementById("workspace-filter");
      if (!workspaceFilter) {
        console.debug("[Calendar] no workspace filter element present");
        return;
      }

      // Clear existing options except "all"
      workspaceFilter.innerHTML =
        '<option value="all" data-i18n="calendar.all_workspaces">All Workspaces</option>';

      // Check if user is authenticated
      if (!this.getAuthToken()) {
        console.debug(
          "[Calendar] no auth token available, skipping workspace load",
        );
        return;
      }

      const response = await fetch("/api/v1/workspaces", {
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(this.getAuthToken
            ? this.getAuthToken()
              ? { Authorization: `Bearer ${this.getAuthToken()}` }
              : {}
            : {}),
        },
      });

      if (!response.ok) {
        try {
          const txt = await response.text();
          console.warn("[Calendar] workspace list fetch failed:", txt);
        } catch (e) {}
        return;
      }

      const data = await response.json();

      let workspacesArray = [];
      if (Array.isArray(data.workspaces)) workspacesArray = data.workspaces;
      else if (Array.isArray(data.items)) workspacesArray = data.items;
      else if (Array.isArray(data)) workspacesArray = data;
      else if (data && typeof data === "object")
        workspacesArray = Object.values(data);

      if (!Array.isArray(workspacesArray)) workspacesArray = [];

      // Populate select
      workspacesArray.forEach((workspace) => {
        try {
          const id =
            workspace.id ||
            workspace.workspace_id ||
            workspace._id ||
            workspace.uuid;
          const name =
            workspace.name || workspace.title || workspace.displayName || id;
          if (!id) return;
          const opt = document.createElement("option");
          opt.value = id;
          opt.textContent = name;
          workspaceFilter.appendChild(opt);
        } catch (e) {}
      });

      // preserve current filter if possible
      try {
        if (this.filters && this.filters.workspace)
          workspaceFilter.value = this.filters.workspace;
      } catch (e) {}

      console.log(
        `[Calendar] Loaded ${workspacesArray.length} workspace options`,
      );
    } catch (error) {
      console.error("Error loading workspace options:", error);
      // Silently fail - workspaces filter is optional
    }
  }

  applyFilters() {
    const filteredEvents = this.events.filter((event) => {
      // Type filter
      if (
        this.filters.type !== "all" &&
        event.event_type !== this.filters.type
      ) {
        /* Lines 1362-1363 omitted */
      }

      // Workspace filter
      if (
        this.filters.workspace !== "all" &&
        event.workspace_id !== this.filters.workspace
      ) {
        /* Lines 1370-1371 omitted */
      }

      // Search filter
      if (
        this.filters.search &&
        !event.title.toLowerCase().includes(this.filters.search.toLowerCase())
      ) {
        /* Lines 1378-1379 omitted */
      }

      return true;
    });

    // Re-render current view with filtered events
    this.renderCurrentViewWithEvents(filteredEvents);
  }

  renderCurrentViewWithEvents(events) {
    // Temporarily replace events
    const originalEvents = this.events;
    this.events = events;

    // Render current view
    this.renderCurrentView();

    // Restore original events
    this.events = originalEvents;
  }

  hideAllViews() {
    document.getElementById("month-view")?.classList.remove("active");
    document.getElementById("week-view")?.classList.remove("active");
    document.getElementById("day-view")?.classList.remove("active");
    document.getElementById("agenda-view")?.classList.remove("active");
  }

  getMonthYearString() {
    const options = { year: "numeric", month: "long" };
    // use Latin digits even for Arabic by specifying numbering system in locale
    const locale = this.currentLanguage === "ar" ? "ar-SA-u-nu-latn" : "en-US";
    return this.currentDate.toLocaleDateString(locale, options);
  }

  getDayString() {
    const options = {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    };
    const locale = this.currentLanguage === "ar" ? "ar-SA-u-nu-latn" : "en-US";
    return this.currentDate.toLocaleDateString(locale, options);
  }

  // Helper to parse event date/time strings robustly. If a date-only string
  // (YYYY-MM-DD) is provided, treat it as local midnight to avoid UTC shifts.
  parseEventDateString(val) {
    try {
      if (!val) return null;
      if (typeof val !== "string") return new Date(val);
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
      if (dateOnly) {
        const parts = val.split("-").map((p) => parseInt(p, 10));
        return new Date(parts[0], parts[1] - 1, parts[2]);
      }
      return new Date(val);
    } catch (e) {
      try {
        return new Date(val);
      } catch (err) {
        return null;
      }
    }
  }

  getEventsForDate(date) {
    const targetDay = new Date(date);
    targetDay.setHours(0, 0, 0, 0);

    return (this.events || []).filter((event) => {
      try {
        if (event.is_recurring && event.recurrence_pattern) {
          // Use helper that understands rrule text if available
          if (typeof this.isEventOnDate === "function") {
            return this.isEventOnDate(event, targetDay);
          }
          // Fallback: try simple date compare for start_time
          const evStart = new Date(event.start_time);
          return evStart.toDateString() === targetDay.toDateString();
        }

        // Non-recurring events: compare date portion of start_time
        const evStart = this.parseEventDateString(event.start_time);
        if (!evStart) return false;
        evStart.setHours(0, 0, 0, 0);
        return evStart.getTime() === targetDay.getTime();
      } catch (e) {
        console.warn(
          "[CalendarCore] getEventsForDate: failed checking event",
          event?.event_id,
          e,
        );
        return false;
      }
    });
  }

  getEventsForDateTime(dateTime) {
    return this.events.filter((event) => {
      try {
        const eventStart = this.parseEventDateString(event.start_time);
        const eventEnd =
          this.parseEventDateString(event.end_time) ||
          new Date(eventStart.getTime() + 60 * 60 * 1000);
        if (!eventStart || !eventEnd) return false;
        return dateTime >= eventStart && dateTime < eventEnd;
      } catch (e) {
        return false;
      }
    });
  }

  isEventOnDate(event, date) {
    // Check if recurring event occurs on this date
    if (!event.is_recurring || !event.recurrence_pattern) return false;

    try {
      // Prefer window.rrulestr when loaded via ensureRRule
      if (typeof window !== "undefined" && window.rrulestr) {
        const rule = window.rrulestr(event.recurrence_pattern);
        // check occurrences within the full day window to avoid time-component mismatches
        const dayStart = new Date(date);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(date);
        dayEnd.setHours(23, 59, 59, 999);
        const occurrences = rule.between(dayStart, dayEnd, true);
        return occurrences && occurrences.length > 0;
      }

      // Try RRule.fromString if available
      if (
        typeof window !== "undefined" &&
        window.RRule &&
        typeof window.RRule.fromString === "function"
      ) {
        const rule = window.RRule.fromString(event.recurrence_pattern);
        const dayStart = new Date(date);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(date);
        dayEnd.setHours(23, 59, 59, 999);
        const occurrences = rule.between(dayStart, dayEnd, true);
        return occurrences && occurrences.length > 0;
      }

      // Fallback: try to parse a simple keyword pattern (daily/weekly/monthly)
      const pat = String(event.recurrence_pattern || "").toLowerCase();
      const evStart =
        this.parseEventDateString(event.start_time) ||
        new Date(event.start_time);
      if (!evStart) return false;
      // only consider occurrences on or after the event's start date
      const targetDay = new Date(date);
      targetDay.setHours(0, 0, 0, 0);
      const evDay = new Date(evStart);
      evDay.setHours(0, 0, 0, 0);

      if (pat === "daily") {
        return targetDay.getTime() >= evDay.getTime();
      }
      if (pat === "weekly") {
        return (
          targetDay.getTime() >= evDay.getTime() &&
          evStart.getDay() === date.getDay()
        );
      }
      if (pat === "monthly") {
        return (
          targetDay.getTime() >= evDay.getTime() &&
          evStart.getDate() === date.getDate()
        );
      }
      if (pat === "yearly") {
        return (
          targetDay.getTime() >= evDay.getTime() &&
          evStart.getDate() === date.getDate() &&
          evStart.getMonth() === date.getMonth()
        );
      }
      return false;
    } catch (error) {
      console.error("Error checking recurring event:", error);
      return false;
    }
  }

  getEventColor(event) {
    const colors = [
      "purple",
      "blue",
      "yellow",
      "green",
      "pink",
      "orange",
      "teal",
      "indigo",
      "rose",
    ];
    const hash = event.event_id.split("").reduce((a, b) => {
      a = (a << 5) - a + b.charCodeAt(0);
      return a & a;
    }, 0);
    return colors[Math.abs(hash) % colors.length];
  }

  // Helper: returns true if event starts within the given hour (local time)
  eventStartsInHour(event, hour) {
    try {
      const st = new Date(event.start_time);
      return st.getHours() === hour;
    } catch (e) {
      return false;
    }
  }

  setupEventListeners() {
    // Bind handlers to instance so they can be removed later in destroy()
    this._handleDocumentClick = (e) => {
      // trace user interactions to help silent-console debugging
      try {
        console.debug(
          "[CalendarCore] document click:",
          e.target && (e.target.id || e.target.className || e.target.tagName),
        );
      } catch (ex) {}

      // Navigate months
      if (e.target.closest(".prev-month")) {
        this.currentDate.setMonth(this.currentDate.getMonth() - 1);
        this.renderEvents();
        return;
      }
      if (e.target.closest(".next-month")) {
        this.currentDate.setMonth(this.currentDate.getMonth() + 1);
        this.renderEvents();
        return;
      }

      // Navigate days
      if (e.target.closest(".prev-day")) {
        this.currentDate.setDate(this.currentDate.getDate() - 1);
        this.renderEvents();
        return;
      }
      if (e.target.closest(".next-day")) {
        this.currentDate.setDate(this.currentDate.getDate() + 1);
        this.renderEvents();
        return;
      }

      // New event button
      if (e.target.closest(".new-event-btn")) {
        e.preventDefault();
        this.openAddEventModal(null, {
          workspaceId: this.getCurrentWorkspaceId(),
        });
        return;
      }

      // Today
      if (e.target.closest(".today-btn")) {
        this.currentDate = new Date();
        this.renderEvents();
        return;
      }

      // View toggles (month/week/day)
      const vt = e.target.closest(".view-toggle");
      if (vt && vt.dataset && vt.dataset.view) {
        const newView = vt.dataset.view;
        this.switchView(newView);
        return;
      }
    };

    this._handleDocumentChange = (e) => {
      // Filter changes
      if (e.target.id === "event-type-filter") {
        this.filters.type = e.target.value || "all";
        this.loadEvents();
        return;
      }
      if (e.target.id === "workspace-filter") {
        this.filters.workspace = e.target.value || "all";
        this.loadEvents();
        return;
      }

      // Recurrence toggle in event form
      if (e.target.id === "event-recurring") {
        const recurringChecked = e.target.checked;
        const opts = document.getElementById("recurring-options");
        if (opts) opts.style.display = recurringChecked ? "block" : "none";
        return;
      }

      // Event type in event form (show/hide location when in_person)
      if (e.target.id === "event-type") {
        const val = e.target.value;
        const loc = document.getElementById("location-field");
        if (loc) loc.style.display = val === "in_person" ? "block" : "none";
        return;
      }
    };

    // Debounced search input handler
    let _searchTimer = null;
    this._handleDocumentInput = (e) => {
      if (e.target.id === "calendar-search") {
        clearTimeout(_searchTimer);
        _searchTimer = setTimeout(() => {
          this.filters.search = e.target.value || "";
          this.loadEvents();
        }, 300);
      }
    };

    this._handleDocumentSubmit = (e) => {
      // Do not handle `#event-form` submissions at the document level.
      // The form installs its own `onsubmit` handler which manages
      // the single-request lifecycle (sets _calendarFormHandled and
      // uses this._isSubmitting). Handling it here could race and
      // cause duplicate requests, so ignore it.
      if (e.target && e.target.id === "event-form") {
        // Let the form's own handler run
        return;
      }
    };

    // Attach
    document.addEventListener("click", this._handleDocumentClick);
    document.addEventListener("change", this._handleDocumentChange);
    document.addEventListener("input", this._handleDocumentInput);
    document.addEventListener("submit", this._handleDocumentSubmit);
  }

  attachEventListeners() {
    // Day clicks
    document.querySelectorAll(".month-day:not(.other-month)").forEach((day) => {
      day.addEventListener("click", () => {
        /* Lines 1598-1599 omitted */
      });
    });

    // Event clicks
    document
      .querySelectorAll(".month-event, .week-event, .day-event, .agenda-item")
      .forEach((evEl) => {
        evEl.addEventListener("click", (e) => {
          e.stopPropagation();
          const el = e.currentTarget || e.target;
          const eventId =
            el.getAttribute("data-event-id") || el.dataset.eventId;
          if (eventId) {
            this.showEventDetails(eventId);
          }
        });
      });
  }

  switchView(view) {
    this.view = view;
    // Update active class on toggles
    try {
      document.querySelectorAll(".view-toggle").forEach((btn) => {
        try {
          btn.classList.remove("active");
        } catch (e) {}
      });
      const activeBtn = document.querySelector(
        `.view-toggle[data-view="${view}"]`,
      );
      if (activeBtn) {
        activeBtn.classList.add("active");
      }
    } catch (e) {}

    this.renderCurrentView();
  }

  setupThemeAndLanguage() {
    // Integrate with the global LanguageManager if available
    try {
      if (window.languageManager) {
        /* Lines 1634-1650 omitted */
      } else {
        /* Lines 1651-1654 omitted */
      }
    } catch (err) {
      console.warn("Language integration failed:", err);
    }
  }

  getAuthToken() {
    try {
      console.log("[Calendar] Searching for auth token...");

      // 1. localStorage standard token keys
      // Try localStorage first
      const tokenKeys = ["auth_token", "access_token", "jwt"];
      for (const k of tokenKeys) {
        const v = localStorage.getItem(k);
        if (v) {
          console.log(`[Calendar] auth token found in localStorage (${k})`);
          return v;
        }
      }

      // Try window.user when available (client-side injected)
      if (window.user && window.user.access_token) {
        console.log("[Calendar] auth token found on window.user.access_token");
        return window.user.access_token;
      }

      // Try server-injected globals (SSR)
      const serverUser = window.serverUser || window.userData;
      if (serverUser && serverUser.access_token) {
        console.log("[Calendar] auth token found in serverUser");
        return serverUser.access_token;
      }

      // Try common cookie names (works only if token is not httpOnly)
      const cookieString = document.cookie || "";
      if (cookieString) {
        const cookiePairs = cookieString.split(";").map((s) => s.trim());
        const cookieNames = [
          "access_token",
          "auth_token",
          "session_id",
          "sessionid",
          "session",
        ];
        for (const name of cookieNames) {
          const pair = cookiePairs.find((p) => p.startsWith(name + "="));
          if (pair) {
            const val = pair.split("=").slice(1).join("=");
            if (val) {
              console.log(
                `[Calendar] auth/session token found in cookie (${name})`,
              );
              return decodeURIComponent(val);
            }
          }
        }
      }

      // If we have a user id but no token, we're in guest/demo mode
      const userId = this.getCurrentUserId();
      if (userId && userId !== "guest") {
        console.log(
          "[Calendar] user present but no client-token available (server-side session or httpOnly cookie expected)",
        );
        // Return null so callers will use credential-included requests (cookies)
        return null;
      }

      console.warn("[Calendar] No auth token found");
      return null;
    } catch (error) {
      console.error("Error getting auth token:", error);
      return null;
    }
  }

  // تحديث دالة getCurrentUserId
  getCurrentUserId() {
    try {
      // 1. من كائن المستخدم العام
      if (window.user && window.user.id) {
        return String(window.user.id);
      }

      // 2. from server-injected globals
      const serverUser = window.serverUser || window.userData;
      if (serverUser && serverUser.id) {
        return String(serverUser.id);
      }

      // 3. from hidden input (SSR pattern)
      const userIdElement = document.getElementById("user-id");
      if (userIdElement && userIdElement.value) {
        return String(userIdElement.value);
      }

      // 4. fallback: try cookies (if user id is stored client-side)
      const cookieString = document.cookie || "";
      if (cookieString) {
        const cookiePairs = cookieString.split(";").map((s) => s.trim());
        const uidPair = cookiePairs.find(
          (p) => p.startsWith("user_id=") || p.startsWith("uid="),
        );
        if (uidPair) {
          const val = uidPair.split("=").slice(1).join("=");
          if (val) return decodeURIComponent(val);
        }
      }

      console.warn("No user ID found, using guest mode");
      return "guest";
    } catch (error) {
      console.error("Error getting user ID:", error);
      return "guest";
    }
  }

  async loadEvents(explicitWorkspaceId = null) {
    try {
      console.log("🔄 Loading events from API...");

      // Debug trace
      console.debug(
        "[CalendarCore] loadEvents called with explicitWorkspaceId:",
        explicitWorkspaceId,
        "isWorkspaceCalendar:",
        this.isWorkspaceCalendar,
      );

      // 1. determine workspace id
      let targetWorkspaceId = explicitWorkspaceId;
      if (!targetWorkspaceId && this.isWorkspaceCalendar) {
        targetWorkspaceId = this.options?.workspaceId || null;
      }

      const startDate = this.getVisibleStartDate();
      const endDate = this.getVisibleEndDate();
      console.debug(
        "[CalendarCore] fetching events for range:",
        startDate.toISOString(),
        endDate.toISOString(),
      );

      const paramsObj = {
        event_type: this.filters.type,
        search_term: this.filters.search,
      };
      const params = new URLSearchParams(paramsObj);

      let apiUrl = `/api/v1/calendar/events?start_date=${startDate.toISOString()}&end_date=${endDate.toISOString()}`;
      if (params.toString()) apiUrl += `&${params.toString()}`;
      if (targetWorkspaceId)
        apiUrl += `&workspace_id=${encodeURIComponent(targetWorkspaceId)}`;

      console.debug("[CalendarCore] API url:", apiUrl);

      const token = this.getAuthToken();
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch(apiUrl, { credentials: "include", headers });
      console.log("API Response status:", response.status);

      if (!response.ok) {
        let preview = "";
        try {
          preview = await response.text();
        } catch (e) {}
        console.warn(
          "[CalendarCore] events API non-OK response:",
          response.status,
          preview.slice ? preview.slice(0, 400) : preview,
        );
        throw new Error(`Events API returned ${response.status}`);
      }

      let data;
      try {
        data = await response.json();
      } catch (e) {
        const txt = await response.text().catch(() => "");
        console.error(
          "[CalendarCore] Failed parsing events JSON, preview:",
          txt.slice(0, 400),
        );
        throw e;
      }

      console.debug("[CalendarCore] events payload:", data);

      // Normalize payload shapes
      if (data && data.upcoming !== undefined && data.past !== undefined) {
        this.upcomingEvents = Array.isArray(data.upcoming) ? data.upcoming : [];
        this.pastEvents = Array.isArray(data.past) ? data.past : [];
        this.events = Array.isArray(data.events)
          ? data.events
          : [...this.upcomingEvents, ...this.pastEvents];
      } else if (Array.isArray(data.events)) {
        this.events = data.events;
        const now = new Date();
        this.upcomingEvents = this.events.filter(
          (e) => new Date(e.start_time) >= now,
        );
        this.pastEvents = this.events.filter(
          (e) => new Date(e.start_time) < now,
        );
      } else if (Array.isArray(data)) {
        // Some endpoints may return a plain array
        this.events = data;
        const now = new Date();
        this.upcomingEvents = this.events.filter(
          (e) => new Date(e.start_time) >= now,
        );
        this.pastEvents = this.events.filter(
          (e) => new Date(e.start_time) < now,
        );
      } else {
        console.warn("[CalendarCore] Unknown events payload format", data);
        this.events = [];
        this.upcomingEvents = [];
        this.pastEvents = [];
      }

      console.debug(
        "[CalendarCore] events counts -> total:",
        this.events.length,
        "upcoming:",
        this.upcomingEvents.length,
        "past:",
        this.pastEvents.length,
      );
      this.renderCurrentView();
      this.updateNextMeeting();
      this.updateTimeBreakdown();
    } catch (error) {
      console.error("❌ Error loading events:", error);
      this.showNotification("Failed to load events", "error");
      this.events = [];
      this.upcomingEvents = [];
      this.pastEvents = [];
      this.renderCurrentView();
    }
  }

  // أضف هذه الدالة المساعدة للتصحيح
  debugEvents() {
    console.log("=== EVENTS DEBUG ===");
    console.log("Total events:", this.events.length);
    this.events.forEach((event, index) => {
      console.log(`Event ${index}:`, {
        id: event.event_id,
        title: event.title,
        start: event.start_time,
        end: event.end_time,
        type: event.event_type,
      });
    });
  }

  showEventForm(existingEvent = null) {
    // Ensure the form markup exists; if not, inject it and re-query
    let form = document.getElementById("event-form");
    if (!form) {
      try {
        // If the modal wrapper is missing, inject full markup
        const existingModal = document.getElementById("event-form-modal");
        if (!existingModal) {
          document.body.insertAdjacentHTML(
            "beforeend",
            this.generateEventFormModal(),
          );
        }
      } catch (e) {
        console.warn("showEventForm: failed to inject modal markup", e);
      }

      // re-query
      form = document.getElementById("event-form");
      if (!form) {
        console.warn("showEventForm: event form not found after injection");
        return;
      }
    }

    // Reset the form
    form.reset();

    // Populate room select with user's personal room and quick rooms if available
    const roomSelect = document.getElementById("event-room-select");
    if (roomSelect) {
      // clear existing options except default
      // keep only the placeholder/no-room option if present
      const keep = roomSelect.querySelector('option[value=""]');
      roomSelect.innerHTML = "";
      if (keep) roomSelect.appendChild(keep);

      // Add a default random room option (selected) so by default a new room/link can be used
      const randomSlug = `rand-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const defaultOpt = document.createElement("option");
      defaultOpt.value = randomSlug;
      defaultOpt.textContent = `Create random room (${randomSlug})`;
      defaultOpt.selected = true;
      defaultOpt.dataset.generated = "1";
      roomSelect.appendChild(defaultOpt);

      // Try to load personal room and quick rooms (best-effort)
      (async () => {
        try {
          const resp = await fetch("/api/v1/rooms/personal", {
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              ...(this.getAuthToken
                ? this.getAuthToken()
                  ? { Authorization: `Bearer ${this.getAuthToken()}` }
                  : {}
                : {}),
            },
          });
          if (resp.ok) {
            const rdata = await resp.json();
            const rooms = Array.isArray(rdata)
              ? rdata
              : rdata.rooms || rdata.items || [];
            rooms.forEach((r) => {
              try {
                const opt = document.createElement("option");
                opt.value = r.id || r.room_id || r.slug || r.uuid || r.name;
                opt.textContent = r.name || r.title || opt.value;
                roomSelect.appendChild(opt);
              } catch (e) {}
            });
          }
        } catch (e) {
          // ignore - optional enhancement
        }
      })();
    }

    const isEditMode = existingEvent && existingEvent.event_id;

    // 2. إنشاء/إيجاد حقل الإدخال المخفي لـ workspace_id
    let workspaceIdInput = document.getElementById("event-workspace-id");
    if (!workspaceIdInput) {
      workspaceIdInput = document.createElement("input");
      workspaceIdInput.type = "hidden";
      workspaceIdInput.id = "event-workspace-id";
      workspaceIdInput.name = "workspace_id"; // لجمع البيانات بسهولة
      form.appendChild(workspaceIdInput);
    }

    // 3. تعبئة النموذج وضبط وضع التحرير/الإنشاء
    if (isEditMode) {
      // وضع التعديل: تعبئة الحقول الموجودة
      document.getElementById("event-form-title").textContent = "Edit Event";
      document.getElementById("event-title").value = existingEvent.title;
      document.getElementById("event-description").value =
        existingEvent.description || "";
      // Convert stored UTC ISO to user's timezone-local value for datetime-local inputs
      const tz =
        (window.userSettings && window.userSettings.timezone) ||
        Intl.DateTimeFormat().resolvedOptions().timeZone;
      const toLocalDatetimeValue = (iso) => {
        try {
          if (!iso) return "";
          const d = new Date(iso);
          if (isNaN(d.getTime())) return iso;
          // produce a value suitable for <input type=datetime-local>
          const tzOffset = d.getTimezoneOffset() * 60000;
          const local = new Date(d.getTime() - tzOffset);
          return local.toISOString().slice(0, 16);
        } catch (e) {
          return iso;
        }
      };

      document.getElementById("event-start-time").value = toLocalDatetimeValue(
        existingEvent.start_time,
      );
      document.getElementById("event-end-time").value = toLocalDatetimeValue(
        existingEvent.end_time,
      );
      document.getElementById("event-type").value =
        existingEvent.event_type || "meeting";

      // set participants input if available
      try {
        if (Array.isArray(existingEvent.participants)) {
          document.getElementById("event-participants").value =
            existingEvent.participants.join(", ");
        } else if (typeof existingEvent.participants === "string") {
          document.getElementById("event-participants").value =
            existingEvent.participants;
        }
      } catch (e) {}

      // set room select if binding exists
      try {
        if (existingEvent.room_id && roomSelect) {
          let found = Array.from(roomSelect.options).find(
            (o) => o.value === existingEvent.room_id,
          );
          if (!found) {
            const opt = document.createElement("option");
            opt.value = existingEvent.room_id;
            opt.textContent = existingEvent.room_name || existingEvent.room_id;
            roomSelect.appendChild(opt);
            found = opt;
          }
          if (found) found.selected = true;
        }
      } catch (e) {}

      if (existingEvent.is_recurring) {
        document.getElementById("event-recurring").checked = true;
        document.getElementById("recurring-options").style.display = "block";
        try {
          if (existingEvent.recurrence_pattern)
            document.getElementById("recurrence-pattern").value =
              existingEvent.recurrence_pattern;
        } catch (e) {}
      } else {
        document.getElementById("event-recurring").checked = false;
        document.getElementById("recurring-options").style.display = "none";
      }

      // set meeting status if exists
      try {
        if (existingEvent.meeting_status)
          document.getElementById("event-status").value =
            existingEvent.meeting_status;
      } catch (e) {}

      // set meeting link if exists
      try {
        if (existingEvent.meeting_link)
          document.getElementById("event-meeting-link").value =
            existingEvent.meeting_link;
      } catch (e) {}

      // تخزين ID الحدث و ID مساحة العمل
      form.dataset.eventId = existingEvent.event_id;
      workspaceIdInput.value = existingEvent.workspace_id || ""; // تعيين ID مساحة العمل إذا كان موجوداً
    } else {
      // وضع الإنشاء: تعيين القيم الافتراضية
      document.getElementById("event-form-title").textContent = "Create Event";
      delete form.dataset.eventId;
      // Set default workspace id from passed-in data or current selection
      try {
        workspaceIdInput.value =
          existingEvent?.workspace_id || this.getCurrentWorkspaceId() || "";
      } catch (e) {
        try {
          workspaceIdInput.value = this.getCurrentWorkspaceId() || "";
        } catch (err) {}
      }
      // If formData contains start/end prefill (openAddEventModal passes them), set inputs
      try {
        if (existingEvent && existingEvent.start_time) {
          const toLocal = (iso) => {
            try {
              const d = new Date(iso);
              const tzOffset = d.getTimezoneOffset() * 60000;
              const local = new Date(d.getTime() - tzOffset);
              return local.toISOString().slice(0, 16);
            } catch (e) {
              return iso;
            }
          };
          document.getElementById("event-start-time").value = toLocal(
            existingEvent.start_time,
          );
        }
        if (existingEvent && existingEvent.end_time) {
          const toLocal = (iso) => {
            try {
              const d = new Date(iso);
              const tzOffset = d.getTimezoneOffset() * 60000;
              const local = new Date(d.getTime() - tzOffset);
              return local.toISOString().slice(0, 16);
            } catch (e) {
              return iso;
            }
          };
          document.getElementById("event-end-time").value = toLocal(
            existingEvent.end_time,
          );
        }
      } catch (e) {}
    }

    // 4. Submit handler: collect fields including participants, room, and status
    form.onsubmit = async (e) => {
      try {
        e.preventDefault();
      } catch (err) {}
      // delegate to centralized handler to normalize behaviour
      try {
        await this.handleEventFormSubmit();
      } catch (err) {
        console.error("Error in form submit handler:", err);
        this.showNotification("Failed to save event", "error");
      }
    };

    // Ensure a second attach isn't made elsewhere
    try {
      if (!form.dataset._submitAttached) {
        form.dataset._submitAttached = "1";
      }
    } catch (e) {}

    // 5. Show using shared modal or fallback to DOM modal/backdrop
    try {
      const modal = document.getElementById("event-form-modal");
      if (window.openModalFromModule) {
        try {
          // Preferred: use shared modal API
          window.openModalFromModule(modal || form);
          return;
        } catch (e) {
          // fall through to DOM modal
        }
      }

      if (modal) {
        // Create backdrop
        let backdrop = document.getElementById("event-modal-backdrop");
        if (!backdrop) {
          backdrop = document.createElement("div");
          backdrop.id = "event-modal-backdrop";
          // backdrop behind modal
          backdrop.style.cssText =
            "position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:10000;";
          document.body.appendChild(backdrop);
        }

        // ensure modal is fixed, centered and above the backdrop
        modal.style.display = "block";
        modal.style.position = "fixed";
        modal.style.top = "50%";
        modal.style.left = "50%";
        modal.style.transform = "translate(-50%, -50%)";
        modal.style.maxWidth = "900px";
        modal.style.width = "90%";
        modal.style.zIndex = 10001;
        modal.classList.add("active");

        const closeBtn = modal.querySelector("#event-form-close");
        if (closeBtn && !closeBtn.dataset._modalCloseAttached) {
          closeBtn.addEventListener("click", (ev) => {
            ev.preventDefault();
            try {
              modal.style.display = "none";
              modal.classList.remove("active");
              backdrop && backdrop.remove();
            } catch (err) {}
          });
          closeBtn.dataset._modalCloseAttached = "1";
        }

        // clicking backdrop closes
        backdrop.addEventListener("click", () => {
          try {
            modal.style.display = "none";
            modal.classList.remove("active");
            backdrop.remove();
          } catch (e) {}
        });
        // wire cancel button inside form to close modal as well
        try {
          const cancelBtn = modal.querySelector("#event-form-cancel");
          if (cancelBtn && !cancelBtn.dataset._cancelAttached) {
            cancelBtn.addEventListener("click", (ev) => {
              ev.preventDefault();
              try {
                modal.style.display = "none";
                modal.classList.remove("active");
                backdrop && backdrop.remove();
              } catch (err) {}
            });
            cancelBtn.dataset._cancelAttached = "1";
          }
        } catch (e) {}
      }
    } catch (e) {
      console.warn("Could not open event form modal:", e);
    }
  }

  async handleEventFormSubmit() {
    const form = document.getElementById("event-form");
    if (!form) return;

    const userId = this.getCurrentUserId();

    // ✅ التأكد من أن userId ليس "guest"
    if (userId === "guest") {
      this.showNotification("Please sign in to create events.", "error");
      return;
    }

    // Normalize times: convert local datetime-local inputs to UTC ISO strings
    const startLocal = document.getElementById("event-start-time").value;
    const endLocal = document.getElementById("event-end-time").value;
    const startISO = startLocal ? new Date(startLocal).toISOString() : null;
    const endISO = endLocal ? new Date(endLocal).toISOString() : null;

    const formData = {
      title: document.getElementById("event-title").value,
      description: document.getElementById("event-description").value,
      start_time: startISO,
      end_time: endISO,
      event_type: document.getElementById("event-type").value,
      location: document.getElementById("event-location").value || null,
      is_recurring: document.getElementById("event-recurring").checked,
      recurrence_pattern: document.getElementById("event-recurring").checked
        ? this.generateRecurrencePattern()
        : null,
      create_google_meet: !!document.getElementById("event-create-google")
        ?.checked,
      source_type: "manual",
      source_id: userId,

      workspace_id: this.getCurrentWorkspaceId() || null,
      // include any extra custom fields from hidden inputs
      custom_fields: (() => {
        try {
          const elems = document.querySelectorAll("[data-event-custom]");
          const out = {};
          elems.forEach((el) => (out[el.name] = el.value));
          return out;
        } catch (e) {
          return null;
        }
      })(),
      participants: (document.getElementById("event-participants")?.value || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((p) => p),
      room_id: document.getElementById("event-room-select")?.value || null,
      meeting_status:
        document.getElementById("event-status")?.value || "scheduled",
    };

    // Determine meeting creation type: Google Meet vs internal room
    try {
      const wantsGoogle = !!document.getElementById("event-create-google")
        ?.checked;
      if (wantsGoogle) {
        formData.meeting_type = "google";
        formData.create_internal_room = false;
      } else {
        formData.meeting_type = "internal";
        // backend should create an internal room link when this flag is true
        formData.create_internal_room = true;
      }
    } catch (e) {
      // ignore
    }

    // ✅ التحقق من صحة البيانات قبل الإرسال
    if (!formData.title || !formData.start_time || !formData.end_time) {
      this.showNotification(
        "Please provide title, start and end times.",
        "error",
      );
      return;
    }

    try {
      // determine edit mode
      const editId = form.dataset.eventId || null;
      const isEditMode = !!editId;

      // show spinner state
      this._isSubmitting = true;

      const res = await this.handleEventSubmission(
        formData,
        editId,
        isEditMode,
      );

      // close modal on success
      try {
        this.hideEventForm();
      } catch (e) {}

      this.showNotification("Event saved successfully", "info");
      await this.loadEvents();
      return res;
    } catch (error) {
      console.error("Error submitting event form:", error);
      this.showNotification(error.message || "Failed to save event", "error");
      throw error;
    }
  }

  // ✅ إضافة دالة مساعدة للحصول على workspace_id الحالي
  getCurrentWorkspaceId() {
    // يمكنك تعديل هذا حسب منطق تطبيقك
    const workspaceFilter = document.getElementById("workspace-filter");
    if (workspaceFilter && workspaceFilter.value !== "all") {
      return workspaceFilter.value;
    }
    return null; // أو القيمة الافتراضية
  }

  generateRecurrencePattern() {
    const pattern = document.getElementById("recurrence-pattern").value;
    const startTime = document.getElementById("event-start-time").value;

    // Generate RRULE pattern
    const startDate = new Date(startTime);
    const isoDate = startDate.toISOString().split("T")[0].replace(/-/g, "");

    switch (pattern) {
      case "daily":
        return "daily";
      case "weekly":
        return "weekly";
      case "monthly":
        return "monthly";
      case "yearly":
        return "yearly";
      default:
        return pattern || null;
    }
  }

  hideEventForm() {
    const modal = document.getElementById("event-form-modal");
    if (modal) {
      try {
        modal.style.display = "none";
        modal.classList.remove("active");
        const backdrop = document.getElementById("event-modal-backdrop");
        if (backdrop) backdrop.remove();
        // remove any attached ESC handler
        try {
          if (this._eventModalEscHandler) {
            document.removeEventListener("keydown", this._eventModalEscHandler);
            delete this._eventModalEscHandler;
          }
        } catch (e) {}
      } catch (e) {}
    }
  }

  showEventDetails(eventId) {
    const event = this.events.find((e) => {
      try {
        const candidates = [e.event_id, e.id, e.uuid, e._id]
          .filter(Boolean)
          .map((v) => String(v));
        const needle = eventId != null ? String(eventId) : "";
        if (!needle) return false;
        if (candidates.includes(needle)) return true;
        // try fuzzy match: match by prefix segments (useful for IDs with suffixes)
        for (const c of candidates) {
          if (needle.startsWith(c) || c.startsWith(needle)) return true;
        }
      } catch (err) {
        return false;
      }
      return false;
    });
    if (!event) return;

    // Build detail content
    const content = document.createElement("div");
    content.className = "event-detail-modal";

    const title = document.createElement("h3");
    title.textContent = event.title;
    title.className = "modal-title";
    content.appendChild(title);

    const startTime = new Date(event.start_time);
    const endTime = new Date(event.end_time);
    const tz =
      (window.userSettings && window.userSettings.timezone) ||
      Intl.DateTimeFormat().resolvedOptions().timeZone;

    const timeP = document.createElement("p");
    timeP.className = "modal-time";
    timeP.textContent = `${startTime.toLocaleString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: tz,
    })} - ${endTime.toLocaleString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: tz,
    })}`;
    content.appendChild(timeP);

    const typeP = document.createElement("p");
    typeP.className = "modal-detail";
    try {
      const t = (function () {
        const et = String(event.event_type || "").toLowerCase();
        if (et === "meeting") return "اجتماع";
        if (et === "personal") return "شخصي";
        if (et === "workspace") return "مساحة العمل";
        return "اجتماع";
      })();
      typeP.textContent = `النوع: ${t}`;
    } catch (e) {
      typeP.textContent = `النوع: ${event.event_type || "اجتماع"}`;
    }
    content.appendChild(typeP);

    if (event.location) {
      const locP = document.createElement("p");
      locP.className = "modal-detail";
      locP.textContent = `Location: ${event.location}`;
      content.appendChild(locP);
    }

    // Participants list
    try {
      if (
        event.participants &&
        Array.isArray(event.participants) &&
        event.participants.length
      ) {
        const parts = document.createElement("div");
        parts.className = "modal-participants";
        parts.innerHTML = `<strong>المشاركون:</strong> ${event.participants.join(", ")}`;
        content.appendChild(parts);
      } else if (event.participants && typeof event.participants === "string") {
        const parts = document.createElement("div");
        parts.className = "modal-participants";
        parts.innerHTML = `<strong>المشاركون:</strong> ${event.participants}`;
        content.appendChild(parts);
      }
    } catch (e) {}

    // Actions: build action buttons (Join / Edit / Delete)
    const actions = document.createElement("div");
    actions.className = "modal-actions";
    actions.style.marginTop = "12px";
    actions.style.display = "flex";
    actions.style.gap = "8px";

    // Meeting link display & actions (Open / Copy)
    try {
      // Prefer explicit meeting_link, else derive a room URL from room_id or attachments
      let meetingLink = event.meeting_link;
      if (!meetingLink) {
        try {
          const slug =
            event.room_id ||
            (event.attachments &&
              event.attachments.room_settings &&
              event.attachments.room_settings.slug) ||
            null;
          if (slug) {
            meetingLink =
              (window.location && window.location.origin
                ? window.location.origin.replace(/\/$/, "")
                : "") +
              "/room/" +
              encodeURIComponent(slug);
          }
        } catch (e) {
          // ignore
        }
      }

      if (meetingLink) {
        const linkContainer = document.createElement("div");
        linkContainer.style.display = "flex";
        linkContainer.style.gap = "8px";
        linkContainer.style.alignItems = "center";

        const linkInput = document.createElement("input");
        linkInput.type = "text";
        linkInput.readOnly = true;
        linkInput.value = meetingLink;
        linkInput.style.flex = "1";
        linkInput.style.padding = "6px";
        linkInput.style.border = "1px solid #ddd";
        linkInput.style.borderRadius = "4px";

        const openBtn = document.createElement("a");
        openBtn.className = "btn btn-primary";
        openBtn.textContent = "فتح الغرفة";
        openBtn.href = meetingLink;
        openBtn.target = "_blank";
        openBtn.rel = "noopener noreferrer";

        const copyBtn = document.createElement("button");
        copyBtn.className = "btn btn-secondary";
        copyBtn.textContent = "نسخ الرابط";
        copyBtn.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(linkInput.value);
            this.showNotification("تم نسخ الرابط إلى الحافظة", "info");
          } catch (err) {
            this.showNotification("تعذر نسخ الرابط", "error");
          }
        });

        linkContainer.appendChild(linkInput);
        linkContainer.appendChild(openBtn);
        linkContainer.appendChild(copyBtn);
        content.appendChild(linkContainer);
      }
    } catch (e) {
      console.warn("Could not render meeting link controls", e);
    }

    // Join button (if meeting link available)
    if (event.meeting_link) {
      const joinBtn = document.createElement("a");
      joinBtn.className = "btn btn-primary join-btn";
      joinBtn.textContent = "انضم";
      joinBtn.href = event.meeting_link;
      joinBtn.target = "_blank";
      joinBtn.rel = "noopener noreferrer";
      actions.appendChild(joinBtn);
    }

    // Edit button (opens edit form)
    const editBtn = document.createElement("button");
    editBtn.className = "btn btn-secondary edit-btn";
    editBtn.textContent = "تحرير";
    editBtn.addEventListener("click", () => {
      this.openAddEventModal(event, { workspaceId: event.workspace_id });
    });
    actions.appendChild(editBtn);

    // Delete button
    const deleteBtn = document.createElement("button");
    deleteBtn.className = "btn btn-danger delete-btn";
    deleteBtn.textContent = "حذف";
    deleteBtn.addEventListener("click", async () => {
      try {
        await this.deleteEvent(event.event_id);
        this.hideEventDetails();
        await this.loadEvents();
        this.showNotification("تم حذف الحدث", "info");
      } catch (err) {
        console.error("Failed to delete event:", err);
        this.showNotification("فشل حذف الحدث", "error");
      }
    });
    actions.appendChild(deleteBtn);

    // Close button for the details modal
    const closeBtn = document.createElement("button");
    closeBtn.className = "btn btn-default close-btn";
    closeBtn.textContent = "إغلاق";
    closeBtn.addEventListener("click", () => {
      try {
        this.hideEventDetails();
      } catch (e) {
        try {
          document.getElementById("event-modal")?.remove();
        } catch (err) {}
      }
    });
    actions.appendChild(closeBtn);

    content.appendChild(actions);

    // Show modal: create a reliable fallback modal to ensure content is visible.
    // Try shared modal API but always also attach our own minimal modal to avoid
    // integrations that swallow provided DOM nodes.
    try {
      if (
        window.openModalFromModule &&
        typeof window.openModalFromModule === "function"
      ) {
        try {
          window.openModalFromModule(content);
        } catch (err) {
          console.debug(
            "shared modal failed, will fallback to custom modal",
            err,
          );
        }
      }
    } catch (e) {
      console.debug("openModalFromModule call failed", e);
    }

    // Always add a lightweight custom modal so the details are visible even if
    // the shared modal module ignores or replaces the content node.
    try {
      // remove any existing event modal
      const existing = document.getElementById("event-modal");
      if (existing) existing.remove();

      const modal = document.createElement("div");
      modal.id = "event-modal";
      modal.className = "custom-event-modal";
      modal.style.cssText =
        "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:11000;";

      const inner = document.createElement("div");
      inner.className = "custom-event-modal-inner";
      inner.style.cssText =
        "background:white;padding:18px;border-radius:8px;max-width:680px;width:90%;max-height:80vh;overflow:auto;box-shadow:0 6px 30px rgba(0,0,0,0.2);";
      inner.appendChild(content);

      const close = document.createElement("button");
      close.className = "modal-close";
      close.textContent = "×";
      close.style.cssText =
        "position:absolute;top:8px;right:12px;font-size:20px;background:transparent;border:0;cursor:pointer;";
      close.addEventListener("click", () => modal.remove());

      modal.appendChild(inner);
      modal.appendChild(close);
      document.body.appendChild(modal);
    } catch (err) {
      console.error("Failed to render fallback event modal:", err);
    }
  }

  showNotification(message, type = "info") {
    // Create notification element
    const notification = document.createElement("div");
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 20px;
        border-radius: 4px;
        color: white;
        z-index: 1000;
        animation: slideIn 0.3s ease-out;
      `;

    if (type === "error") {
      notification.style.background = "#e74c3c";
    } else if (type === "info") {
      notification.style.background = "#2b90d9";
    } else if (type === "success") {
      notification.style.background = "#2ecc71";
    } else {
      notification.style.background = "#444";
    }

    document.body.appendChild(notification);

    // Remove after 3 seconds with fade
    setTimeout(() => {
      try {
        notification.style.transition = "opacity 0.4s ease";
        notification.style.opacity = "0";
        setTimeout(() => notification.remove(), 400);
      } catch (e) {
        try {
          notification.remove();
        } catch (e) {}
      }
    }, 3000);
  }

  async deleteEvent(eventId) {
    if (!confirm("Are you sure you want to delete this event?")) return;

    try {
      // determine URL: prefer workspace-scoped endpoint if workspace_id known
      let apiUrl = `/api/v1/calendar/events/${encodeURIComponent(eventId)}`;
      const ev = (this.events || []).find((e) => e.event_id === eventId);
      if (ev && ev.workspace_id) {
        apiUrl = `/api/v1/workspaces/${encodeURIComponent(ev.workspace_id)}/calendar/events/${encodeURIComponent(eventId)}`;
      }

      const response = await fetch(apiUrl, {
        method: "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(this.getAuthToken
            ? this.getAuthToken()
              ? { Authorization: `Bearer ${this.getAuthToken()}` }
              : {}
            : {}),
        },
      });

      if (!response.ok) {
        let errMsg = "Failed to delete event";
        try {
          const data = await response.json();
          errMsg = data.error || data.message || errMsg;
        } catch (e) {}
        throw new Error(errMsg);
      }

      this.showNotification("Event deleted", "info");
      // remove local copy
      this.events = (this.events || []).filter((e) => e.event_id !== eventId);
      this.renderEvents();
      return true;
    } catch (error) {
      console.error("Error deleting event:", error);
      this.showNotification(error.message || "Error deleting event", "error");
      throw error;
    }
  }

  // Graceful cleanup for PageManager destroy
  destroy() {
    try {
      // remove global listeners
      try {
        document.removeEventListener("click", this._handleDocumentClick);
      } catch (e) {}
      try {
        document.removeEventListener("change", this._handleDocumentChange);
      } catch (e) {}
      try {
        document.removeEventListener("input", this._handleDocumentInput);
      } catch (e) {}
      try {
        document.removeEventListener("submit", this._handleDocumentSubmit);
      } catch (e) {}

      // clear container flag
      try {
        if (this.container) delete this.container.dataset.calendarInitialized;
      } catch (e) {}
    } catch (e) {}
  }

  hideEventDetails() {
    try {
      // Prefer shared modal close if provided by the shared modal module
      if (
        window.closeModalFromModule &&
        typeof window.closeModalFromModule === "function"
      ) {
        try {
          window.closeModalFromModule();
          return;
        } catch (e) {
          // fall through to DOM removal
        }
      }
    } catch (e) {}

    const modal = document.getElementById("event-modal");
    if (modal) {
      try {
        modal.remove();
      } catch (e) {}
    }
  }

  updateNextMeeting() {
    try {
      console.debug(
        "[CalendarCore] updateNextMeeting() called; total events:",
        (this.events || []).length,
      );
      const now = new Date();
      const upcomingEvents = this.events
        .filter((event) => {
          try {
            return new Date(event.start_time) > now;
          } catch (e) {
            return false;
          }
        })
        .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

      const timeElement = document.getElementById("next-meeting-time");
      const durationElement = document.getElementById("next-meeting-duration");
      const titleElement = document.getElementById("next-meeting-title");
      const detailsBtn = document.querySelector(
        ".next-meeting-card .view-details",
      );

      if (!timeElement || !durationElement || !titleElement) return;

      if (upcomingEvents.length > 0) {
        const ev = upcomingEvents[0];
        titleElement.textContent = ev.title || ev.summary || "(No title)";

        const start = ev.start_time ? new Date(ev.start_time) : null;
        const end = ev.end_time ? new Date(ev.end_time) : null;
        const startStr = start
          ? start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : "--:--";
        const endStr = end
          ? end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : "--:--";
        timeElement.textContent = `${startStr} - ${endStr}`;

        let durationText = "--";
        if (start && end && end > start) {
          const mins = Math.round((end - start) / 60000);
          if (mins < 60) durationText = `${mins}m`;
          else durationText = `${Math.round(mins / 60)}h`;
        }
        durationElement.textContent = durationText;

        if (detailsBtn) {
          detailsBtn.onclick = (evClick) => {
            evClick.preventDefault();
            try {
              if (typeof this.showEventDetails === "function") {
                this.showEventDetails(ev.event_id || ev.id);
              }
            } catch (e) {
              console.error("Failed to open event details:", e);
            }
          };
        }
      } else {
        titleElement.textContent =
          titleElement.dataset && titleElement.dataset.i18n
            ? titleElement.dataset.i18n
            : "No upcoming events";
        timeElement.textContent = "--:-- - --:--";
        durationElement.textContent = "--";
        if (detailsBtn) detailsBtn.onclick = null;
      }
    } catch (err) {
      console.error("updateNextMeeting error:", err);
    }
  }

  updateTimeBreakdown() {
    try {
      console.debug(
        "[CalendarCore] updateTimeBreakdown() called; total events:",
        (this.events || []).length,
      );
      const breakdown = {
        online: 0,
        personal: 0,
        workspace: 0,
        in_person: 0,
      };

      this.events.forEach((event) => {
        try {
          const start = event.start_time ? new Date(event.start_time) : null;
          const end = event.end_time ? new Date(event.end_time) : null;
          if (!start || !end || end <= start) return;
          const hours = (end - start) / (1000 * 60 * 60);

          // Determine category
          if (event.location && String(event.location).trim()) {
            breakdown.in_person += hours;
          } else if (event.event_type === "personal") {
            breakdown.personal += hours;
          } else if (event.event_type === "workspace") {
            breakdown.workspace += hours;
          } else {
            // default to online for meetings or unknown types
            breakdown.online += hours;
          }
        } catch (e) {
          // ignore malformed event
        }
      });

      const totalHours = Object.values(breakdown).reduce(
        (sum, h) => sum + h,
        0,
      );

      // Update breakdown bars and legend numbers
      const setBar = (cls, value) => {
        const bar = document.querySelector(`.breakdown-bar.${cls}`);
        if (bar) {
          const pct = totalHours > 0 ? (value / totalHours) * 100 : 0;
          bar.style.width = `${Math.round(pct)}%`;
        }
      };

      setBar("online", breakdown.online);
      setBar("personal", breakdown.personal);
      setBar("workspace", breakdown.workspace);
      setBar("in_person", breakdown.in_person);

      const setLegend = (selector, value) => {
        const el = document.querySelector(selector);
        if (el) el.textContent = `${Math.round(value)}h`;
      };

      setLegend(".online-item .breakdown-hours", breakdown.online);
      setLegend(".personal-item .breakdown-hours", breakdown.personal);
      setLegend(".workspace-item .breakdown-hours", breakdown.workspace);
      setLegend(".in_person-item .breakdown-hours", breakdown.in_person);
    } catch (err) {
      console.error("updateTimeBreakdown error:", err);
    }
  }

  // ✅ دالة مساعدة لتحديث عرض الأحداث
  renderEvents() {
    this.renderCurrentView();
    this.updateNextMeeting();
    this.updateTimeBreakdown();
  }
}

// Make globally available
window.CalendarCore = CalendarCore;
console.log("✅ CalendarCore class registered");
export default CalendarCore;
