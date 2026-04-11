if (typeof window.WorkspaceDashboard === "undefined") {
  class WorkspaceDashboard {
    constructor() {
      this.workspaceId = null;
      this.currentTab = "home";
      this.socket = null;
      this.calendar = null;
    }

    // في WorkspaceDashboard class
    async initializeChat() {
      try {
        await this.waitForElement("#chat-input");

        // تحميل وتنفيذ workspace-chat.js
        await this.loadChatModule();
      } catch (error) {
        console.error("❌ فشل في تهيئة الدردشة:", error);
        this.showChatError("فشل في تحميل نظام الدردشة. يرجى تحديث الصفحة.");
      }
    }

    waitForElement(selector, timeout = 5000) {
      return new Promise((resolve, reject) => {
        const startTime = Date.now();

        const checkElement = () => {
          const element = document.querySelector(selector);
          if (element) {
            resolve(element);
          } else if (Date.now() - startTime >= timeout) {
            reject(
              new Error(`Element ${selector} not found within ${timeout}ms`),
            );
          } else {
            setTimeout(checkElement, 100);
          }
        };

        checkElement();
      });
    }

    async loadChatModule() {
      return new Promise((resolve, reject) => {
        // التحقق إذا كان الموديول محمل مسبقاً
        if (window.WorkspaceChat) {
          this.createChatInstance();
          resolve();
          return;
        }

        // إنشاء سكريبت ديناميكي لتحميل الموديول
        const script = document.createElement("script");
        script.type = "module";
        script.textContent = `
      import WorkspaceChat from '/js/modules/workspace/workspace-chat.js';
      
      if (typeof window.workspaceDashboard !== 'undefined' && window.workspaceDashboard.workspaceId) {
        window.workspaceChatInstance = new WorkspaceChat(window.workspaceDashboard.workspaceId);
        console.log('💬 Workspace chat instance created:', window.workspaceChatInstance);
        
        // تعيين علامة أن الدردشة جاهزة
        window.chatInitialized = true;
        
        // إرسال حدث أن الدردشة جاهزة
        document.dispatchEvent(new CustomEvent('chatInitialized', {
          detail: { instance: window.workspaceChatInstance }
        }));
      } else {
        console.error('❌ Cannot initialize chat: workspaceDashboard not found');
      }
    `;

        script.onload = () => {
          console.log("✅ Chat module loaded successfully");
          // ننتظر حتى يتم إنشاء instance
          this.waitForChatInitialization().then(resolve).catch(reject);
        };

        script.onerror = (error) => {
          console.error("❌ Failed to load chat module:", error);
          reject(error);
        };

        document.head.appendChild(script);
      });
    }

    waitForChatInitialization(timeout = 10000) {
      return new Promise((resolve, reject) => {
        const startTime = Date.now();

        const checkInitialization = () => {
          if (window.chatInitialized && window.workspaceChatInstance) {
            resolve(window.workspaceChatInstance);
          } else if (Date.now() - startTime >= timeout) {
            reject(new Error("Chat initialization timeout"));
          } else {
            setTimeout(checkInitialization, 100);
          }
        };

        // الاستماع لحدث التهيئة
        document.addEventListener(
          "chatInitialized",
          (event) => {
            resolve(event.detail.instance);
          },
          { once: true },
        );

        checkInitialization();
      });
    }

    createChatInstance() {
      if (window.WorkspaceChat && this.workspaceId) {
        window.workspaceChatInstance = new window.WorkspaceChat(
          this.workspaceId,
        );
        window.chatInitialized = true;
        return window.workspaceChatInstance;
      }
      return null;
    }

    showChatError(message) {
      const chatContainer = document.getElementById("workspace-chat-wrapper");
      if (chatContainer) {
        const errorHTML = `
      <div class="chat-error-state">
        <div class="error-icon">
          <i class="fas fa-exclamation-triangle"></i>
        </div>
        <h4>فشل في تحميل الدردشة</h4>
        <p>${message}</p>
        <button class="btn btn-primary" onclick="window.workspaceDashboard.retryChat()">
          <i class="fas fa-redo"></i> إعادة المحاولة
        </button>
      </div>
    `;
        chatContainer.innerHTML = errorHTML;
      }
    }

    retryChat() {
      this.initializeChat();
    }

    async init(workspaceId) {
      try {
        this.workspaceId = workspaceId;
        await this.loadWorkspaceData();
        this.setupEventListeners();
        await this.loadTab("home");

        await this.updateStatisticsTabVisibility();
        this.showContent();
      } catch (error) {
        console.error("Initialization failed:", error);
        this.showErrorUI(
          "فشل في تحميل بيانات مساحة العمل. يرجى المحاولة مرة أخرى.",
        );
      }
    }

    async loadWorkspaceData() {
      try {
        const response = await fetch(`/api/v1/workspaces/${this.workspaceId}`, {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        });

        if (!response.ok) {
          throw new Error("Failed to load workspace data");
        }

        const data = await response.json();
        this.updateWorkspaceHeader(data.workspace);
        this.updateWorkspaceStats(data.stats || {});
        this.updateWorkspaceAvatar(data.workspace);
      } catch (error) {
        console.error("Error loading workspace data:", error);
        throw error;
      }
    }

    updateWorkspaceHeader(workspace) {
      // يجب أن يشير إلى عنوان الرأس الرئيسي
      const mainTitleElement = document.getElementById(
        "workspace-title-header",
      );

      // العنوان داخل منطقة التفاصيل/الإحصائيات (الحالي)
      const detailsTitleElement = document.getElementById("workspace-name");
      const descriptionElement = document.querySelector(
        ".workspace-description",
      );

      // إضافة تحديث للعنوان الرئيسي
      if (mainTitleElement) mainTitleElement.textContent = workspace.name;

      // تحديث العنوان داخل قسم التفاصيل
      if (detailsTitleElement) detailsTitleElement.textContent = workspace.name;

      if (descriptionElement)
        descriptionElement.textContent = workspace.description;
    }

    setupEventListeners() {
      // Tab switching
      document.querySelectorAll(".workspace-tabs .tab").forEach((tab) => {
        tab.addEventListener("click", (e) => {
          // use currentTarget to ensure we get the element the listener
          // was attached to (not a child element that was clicked)
          let tabName = e.currentTarget?.dataset?.tab;

          // fallback: if currentTarget has no data-tab, try to find the
          // closest ancestor of the actual click target that has data-tab
          if (!tabName) {
            const closest = e.target.closest("[data-tab]");
            tabName = closest ? closest.dataset.tab : undefined;
          }

          this.switchTab(tabName);
        });
      });

      // Action buttons
      document
        .getElementById("newMeetingBtn")
        ?.addEventListener("click", () => {
          this.createNewMeeting();
        });

      document
        .getElementById("scheduleMeetingBtn")
        ?.addEventListener("click", () => {
          this.scheduleMeeting();
        });
    }

    switchTab(tabName) {
      document.querySelectorAll(".workspace-tabs .tab").forEach((tab) => {
        tab.classList.remove("active");
      });

      const targetTab = document.querySelector(`[data-tab="${tabName}"]`);
      if (targetTab && targetTab.classList) {
        targetTab.classList.add("active");
      }
      this.currentTab = tabName;
      this.loadTab(tabName);
    }

    // في class WorkspaceDashboard، أضف في دالة loadTab:
    async loadTab(tabName) {
      const contentContainer = document.getElementById("tab-content");

      try {
        let html = "";

        switch (tabName) {
          case "home":
            html = await this.loadHomeTab();
            break;
          case "upcoming":
            html = await this.loadUpcomingTab();
            break;
          case "previous":
            html = await this.loadPreviousTab();
            break;
          case "recordings":
            html = await this.loadRecordingsTab();
            break;
          case "chat":
            html = await this.loadChatTab();
            break;
          case "calendar":
            html = await this.loadCalendarTab();
            break;
          case "files":
            html = await this.loadFilesTab();
            break;
          case "settings":
            html = await this.loadSettingsTab();
            break;
          case "statistics": // ✅ تبويب التقارير الجديد
            html = await this.loadStatisticsTab();
            break;
          default:
            html = `
          <div class="tab-placeholder">
            <h3>التبويب: ${tabName}</h3>
            <p>محتوى هذا التبويب قيد التطوير</p>
          </div>
        `;
        }

        contentContainer.innerHTML = html;

        setTimeout(async () => {
          await this.initializeTabComponents(tabName);
        }, 100);
      } catch (error) {
        console.error(`Error loading ${tabName} tab:`, error);
        contentContainer.innerHTML = `
      <div class="error-message">
        <i class="fas fa-exclamation-triangle"></i>
        <p>فشل في تحميل المحتوى</p>
        <button class="btn btn-sm btn-secondary" onclick="window.workspaceDashboard.loadTab('${tabName}')">
          إعادة المحاولة
        </button>
      </div>
    `;
      }
    }

    // أضف دالة loadStatisticsTab
    async loadStatisticsTab() {
      try {
        // التحقق أولاً إذا كان المستخدم مالكاً للمساحة
        const isOwner = await this.checkIfOwner();

        if (!isOwner) {
          return `
        <div class="access-denied">
          <i class="fas fa-lock"></i>
          <h3>غير مصرح بالوصول</h3>
          <p>يجب أن تكون مالك مساحة العمل للوصول إلى التقارير والإحصائيات.</p>
        </div>
      `;
        }

        return `
      <div class="workspace-statistics-wrapper" id="workspace-statistics-wrapper">
        <div class="statistics-header">
          <h3>التقارير والإحصائيات</h3>
          <div class="header-actions">
            <div class="date-range-selector">
              <select id="report-period" class="form-control">
                <option value="7days">آخر 7 أيام</option>
                <option value="30days" selected>آخر 30 يوم</option>
                <option value="90days">آخر 90 يوم</option>
                <option value="custom">مخصص</option>
              </select>
            </div>
            <div class="export-actions">
              <button class="btn btn-secondary" id="export-pdf-btn">
                <i class="fas fa-file-pdf"></i> PDF
              </button>
              <button class="btn btn-secondary" id="export-excel-btn">
                <i class="fas fa-file-excel"></i> Excel
              </button>
              <button class="btn btn-primary" id="schedule-report-btn">
                <i class="fas fa-calendar-alt"></i> جدولة تقرير
              </button>
            </div>
          </div>
        </div>

        <div class="statistics-tabs">
          <div class="statistics-nav">
            <button class="stat-nav-btn active" data-report="attendance">
              <i class="fas fa-user-check"></i>
              تقرير الحضور
            </button>
            <button class="stat-nav-btn" data-report="engagement">
              <i class="fas fa-chart-line"></i>
              تحليل المشاركة
            </button>
            <button class="stat-nav-btn" data-report="members">
              <i class="fas fa-users"></i>
              نشاط الأعضاء
            </button>
            <button class="stat-nav-btn" data-report="meetings">
              <i class="fas fa-video"></i>
              إحصائيات الاجتماعات
            </button>
          </div>

          <div class="statistics-content" id="statistics-content">
            <!-- سيتم تحميل محتوى التقرير هنا -->
          </div>
        </div>
      </div>
    `;
      } catch (error) {
        console.error("Error loading statistics tab:", error);
        return '<p class="error-message">فشل تحميل التقارير</p>';
      }
    }

    async checkIfOwner() {
      try {
        // محاولة الحصول على ID المستخدم من localStorage أو من الصفحة
        const userId = this.getCurrentUserId();
        if (!userId) return false;

        // طريقة 1: استخدام API مباشرة
        const response = await fetch(`/api/v1/workspaces/${this.workspaceId}`, {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        });

        if (response.ok) {
          const data = await response.json();
          return data.workspace?.created_by === userId;
        }

        // طريقة 2: استخدام بيانات الصفحة (إن وجدت)
        const workspaceOwnerId = document.querySelector(
          "#workspace-owner-id",
        )?.value;
        if (workspaceOwnerId) {
          return workspaceOwnerId === userId;
        }

        return false;
      } catch (error) {
        console.error("Error checking ownership:", error);
        return false;
      }
    }

    getCurrentUserId() {
      // محاولة الحصول من localStorage أولاً
      const user = JSON.parse(localStorage.getItem("user") || "{}");
      if (user && user.id) return user.id;

      // محاولة الحصول من عنصر HTML في الصفحة
      const userIdElement = document.getElementById("user-id");
      if (userIdElement && userIdElement.value) return userIdElement.value;

      return null;
    }

    async initializeTabComponents(tabName) {
      switch (tabName) {
        case "home":
          // initialize home helpers and attach home-specific UI handlers
          // NOTE: do not initialize the full files module here — files container
          // only exists in the Files tab. We previously attempted to initialize
          // files on the home tab which caused waitForElement('#files-container')
          // to time out.
          try {
            const events = await this.fetchWorkspaceCalendarEvents(
              this.workspaceId,
            );
            const upcoming = events?.upcoming || [];
            const past = events?.past || [];
            this.updateCalendarLists(upcoming, past);
          } catch (e) {
            // non-fatal
          }

          // sync header stats into the welcome card if present
          const membersCount =
            document.getElementById("total-members")?.textContent || "0";
          const meetingsCount =
            document.getElementById("total-meetings")?.textContent || "0";
          const welcomeMembers = document.getElementById(
            "welcome-total-members",
          );
          const welcomeMeetings = document.getElementById(
            "welcome-total-meetings",
          );
          if (welcomeMembers) welcomeMembers.textContent = membersCount;
          if (welcomeMeetings) welcomeMeetings.textContent = meetingsCount;

          // attach welcome action buttons
          document
            .getElementById("home-new-meeting-btn")
            ?.addEventListener("click", () => this.createNewMeeting());
          document
            .getElementById("home-schedule-btn")
            ?.addEventListener("click", () => this.scheduleMeeting());
          break;
        case "chat":
          await this.initializeChat();
          break;
        case "files":
          await this.initializeFiles();
          break;
        case "calendar":
          await this.initializeWorkspaceCalendar();
          break;
        case "settings":
          await this.initializeSettings();
          break;
        case "statistics": // ✅ تهيئة التقارير
          await this.initializeStatistics();
          break;
        // ... باقي التبويبات
      }
    }

    // أضف دالة initializeStatistics
    async initializeStatistics() {
      try {
        // تحميل الوحدة
        await this.loadStatisticsModule();

        // إنشاء instance من WorkspaceStatistics
        if (window.WorkspaceStatistics) {
          window.workspaceStatisticsInstance = new window.WorkspaceStatistics(
            this.workspaceId,
          );
          window.workspaceStatisticsInstance.init();
          // expose a short global name used by inline onclick handlers in templates
          window.workspaceStatistics = window.workspaceStatisticsInstance;
        }
      } catch (error) {
        console.error("❌ فشل في تهيئة التقارير:", error);
        this.showStatisticsError(
          "فشل في تحميل نظام التقارير. يرجى تحديث الصفحة.",
        );
      }
    }

    async loadStatisticsModule() {
      return new Promise((resolve, reject) => {
        // التحقق إذا كان الموديول محمل مسبقاً
        if (window.WorkspaceStatistics) {
          resolve();
          return;
        }

        // إنشاء سكريبت ديناميكي لتحميل الموديول
        const script = document.createElement("script");
        script.type = "module";
        script.textContent = `
      import WorkspaceStatistics from '/js/modules/workspace/workspace-statistics.js';
      console.log('📊 Workspace statistics module loaded');
    `;

        script.onload = () => {
          console.log("✅ Statistics module loaded successfully");
          resolve();
        };

        script.onerror = (error) => {
          console.error("❌ Failed to load statistics module:", error);
          reject(error);
        };

        document.head.appendChild(script);
      });
    }

    // دالة لعرض الخطأ
    showStatisticsError(message) {
      const container = document.getElementById("workspace-statistics-wrapper");
      if (container) {
        const errorHTML = `
      <div class="statistics-error-state">
        <div class="error-icon">
          <i class="fas fa-exclamation-triangle"></i>
        </div>
        <h4>فشل في تحميل التقارير</h4>
        <p>${message}</p>
        <button class="btn btn-primary" onclick="window.workspaceDashboard.retryStatistics()">
          <i class="fas fa-redo"></i> إعادة المحاولة
        </button>
      </div>
    `;
        container.innerHTML = errorHTML;
      }
    }

    retryStatistics() {
      this.initializeStatistics();
    }

    async updateStatisticsTabVisibility() {
      try {
        const isOwner = await this.checkIfOwner();
        const statisticsTab = document.querySelector('[data-tab="statistics"]');
        // Tabs that should be owner-only
        const ownerOnlyTabs = ["statistics", "settings", "reports"];
        ownerOnlyTabs.forEach((tabName) => {
          const el = document.querySelector(`[data-tab="${tabName}"]`);
          if (!el) return;
          if (!isOwner) {
            el.style.display = "none";
          } else {
            el.style.display = "flex";
            if (!el.hasAttribute("data-listener-added")) {
              el.addEventListener("click", (e) => {
                const t = e.currentTarget.dataset.tab;
                this.switchTab(t);
              });
              el.setAttribute("data-listener-added", "true");
            }
          }
        });
      } catch (error) {
        console.error("Error updating statistics tab visibility:", error);
      }
    }

    async loadCalendarTab() {
      return `
        <div class="calendar-container">
            <div class="calendar-header">
            </div>
            <div id="workspace-calendar-container"></div>
        </div>
    `;
    }

    async loadSettingsTab() {
      return `
        <div class="workspace-settings-container" id="workspace-settings-container">
            <!-- سيتم تحميل الإعدادات هنا ديناميكياً -->
        </div>
    `;
    }

    async initializeSettings() {
      try {
        // ❌ إزالة waitForElement واستخدام document.getElementById مباشرة
        const container = document.getElementById(
          "workspace-settings-container",
        );

        if (!container) {
          console.warn("⚠️ Container not found, waiting briefly...");
          // محاولة مرة أخرى بعد فترة قصيرة
          await new Promise((resolve) => setTimeout(resolve, 300));
          const container = document.getElementById(
            "workspace-settings-container",
          );

          if (!container) {
            throw new Error(
              "Container #workspace-settings-container not found after waiting",
            );
          }
        }

        // تحميل وتنفيذ workspace-settings.js
        await this.loadSettingsModule();
      } catch (error) {
        console.error("❌ فشل في تهيئة الإعدادات:", error);
        this.showSettingsError(
          "فشل في تحميل نظام الإعدادات. يرجى تحديث الصفحة.",
        );
      }
    }

    async loadSettingsModule() {
      return new Promise((resolve, reject) => {
        // التحقق إذا كان الموديول محمل مسبقاً
        if (window.WorkspaceSettings) {
          this.createSettingsInstance();
          resolve();
          return;
        }

        // إنشاء سكريبت ديناميكي لتحميل الموديول
        const script = document.createElement("script");
        script.type = "module";
        script.textContent = `
            import WorkspaceSettings from '/js/modules/workspace/workspace-settings.js';
            
            if (typeof window.workspaceDashboard !== 'undefined' && window.workspaceDashboard.workspaceId) {
                window.workspaceSettingsInstance = new WorkspaceSettings(window.workspaceDashboard.workspaceId);
                window.workspaceSettingsInstance.init();
                console.log('⚙️ Workspace settings instance created:', window.workspaceSettingsInstance);
            }
        `;

        script.onload = () => {
          console.log("✅ Settings module loaded successfully");
          resolve();
        };

        script.onerror = (error) => {
          console.error("❌ Failed to load settings module:", error);
          reject(error);
        };

        document.head.appendChild(script);
      });
    }

    createSettingsInstance() {
      if (window.WorkspaceSettings && this.workspaceId) {
        window.workspaceSettingsInstance = new window.WorkspaceSettings(
          this.workspaceId,
        );
        window.workspaceSettingsInstance.init();
        return window.workspaceSettingsInstance;
      }
      return null;
    }

    showSettingsError(message) {
      const container = document.getElementById("workspace-settings-container");
      if (container) {
        const errorHTML = `
            <div class="alert alert-error">
                <div class="error-icon">
                    <i class="fas fa-exclamation-triangle"></i>
                </div>
                <h4>فشل في تحميل الإعدادات</h4>
                <p>${message}</p>
                <button class="btn btn-primary" onclick="window.workspaceDashboard.retrySettings()">
                    <i class="fas fa-redo"></i> إعادة المحاولة
                </button>
            </div>
        `;
        container.innerHTML = errorHTML;
      }
    }

    retrySettings() {
      this.initializeSettings();
    }

    async initializeWorkspaceCalendar() {
      const calendarContainerId = "workspace-calendar-container";
      const container = document.getElementById(calendarContainerId);

      if (!container) {
        console.warn(
          `❌ لم يتم العثور على حاوية التقويم #${calendarContainerId}. تأكد من تحميل HTML التبويب أولاً.`,
        );
        return;
      }

      // 1. تأكيد وجود CalendarCore
      if (typeof CalendarCore !== "undefined") {
        // 2. تهيئة التقويم مع تمرير الخيار isWorkspace: true
        this.calendar = new CalendarCore(calendarContainerId, {
          isWorkspace: true,
          workspaceId: this.workspaceId, // تمرير معرف مساحة العمل
          // تمرير معرّفات قوائم الأحداث لتحديثها في calendar-core.js
          upcomingListId: "upcoming-events-list-ws",
          pastListId: "past-events-list-ws",
          upcomingCountId: "upcoming-count-ws",
          pastCountId: "past-count-ws",
          // قد تحتاج لتمرير معلومات أخرى مثل لغة العرض
          currentLanguage: this.currentLanguage || "ar",
        });
        console.log("✅ تم تهيئة تقويم مساحة العمل.");

        // 3. ربط زر إضافة حدث (تم التعديل هنا)
        const addEventBtn = document.getElementById("add-event-btn");
        if (addEventBtn) {
          addEventBtn.addEventListener("click", () => {
            // ✅ تمرير workspaceId إلى الدالة مع التحقق من وجود الدالة
            if (
              this.calendar &&
              typeof this.calendar.openAddEventModal === "function"
            ) {
              this.calendar.openAddEventModal(null, {
                workspaceId: this.workspaceId, // تمرير معرّف مساحة العمل
              });
            } else {
              console.error(
                "❌ دالة openAddEventModal غير متوفرة في كائن التقويم.",
              );
            }
          });
        } else {
          console.warn("❌ لم يتم العثور على زر إضافة الحدث (add-event-btn).");
        }
      } else {
        console.error(
          "❌ لم يتم تحميل فئة CalendarCore. تأكد من استيرادها في ملف EJS.",
        );
      }
    }

    // ✅ دالة جديدة لجلب أحداث التقويم لمساحة العمل
    async fetchWorkspaceCalendarEvents(workspaceId) {
      try {
        const startDate = new Date();
        const endDate = new Date();
        endDate.setMonth(endDate.getMonth() + 3); // 3 أشهر قادمة

        const response = await fetch(
          `/api/v1/calendar/events?start_date=${startDate.toISOString()}&end_date=${endDate.toISOString()}&workspace_id=${workspaceId}`,
          {
            headers: {
              Authorization: `Bearer ${this.getAccessToken()}`,
              "Content-Type": "application/json",
            },
          },
        );

        if (!response.ok) {
          throw new Error(
            `Failed to fetch calendar events: ${response.status}`,
          );
        }

        const data = await response.json();

        // التنسيق المتوقع من API
        return {
          upcoming: data.upcoming || [],
          past: data.past || [],
        };
      } catch (error) {
        console.error("❌ Error fetching workspace calendar events:", error);
        return { upcoming: [], past: [] };
      }
    }

    // ✅ جديد: دالة مساعدة لعرض قوائم الاجتماعات القادمة والسابقة
    updateCalendarLists(upcomingEvents, pastEvents, isError = false) {
      const upcomingContainer = document.querySelector(
        "#upcoming-events-list-ws",
      );
      const pastContainer = document.querySelector("#past-events-list-ws");
      const upcomingCountSpan = document.querySelector("#upcoming-count-ws");
      const pastCountSpan = document.querySelector("#past-count-ws");

      if (!upcomingContainer || !pastContainer) return;

      if (isError) {
        upcomingContainer.innerHTML =
          '<p class="error-message">فشل في تحميل الأحداث.</p>';
        pastContainer.innerHTML =
          '<p class="error-message">فشل في تحميل الأحداث.</p>';
        upcomingCountSpan.textContent = "0";
        pastCountSpan.textContent = "0";
        return;
      }

      // تحديث الأعداد في التبويبات
      upcomingCountSpan.textContent = upcomingEvents.length;
      pastCountSpan.textContent = pastEvents.length;

      // 1. عرض قائمة الاجتماعات القادمة (أول 5)
      upcomingContainer.innerHTML = "";
      if (upcomingEvents.length === 0) {
        upcomingContainer.innerHTML =
          '<p class="no-events-message">لا توجد اجتماعات قادمة في هذه المساحة.</p>';
      } else {
        upcomingEvents.slice(0, 5).forEach((event) => {
          upcomingContainer.appendChild(this.createEventListItem(event, true));
        });
      }

      // 2. عرض قائمة الاجتماعات السابقة (آخر 5)
      pastContainer.innerHTML = "";
      if (pastEvents.length === 0) {
        pastContainer.innerHTML =
          '<p class="no-events-message">لا توجد اجتماعات سابقة في هذه المساحة.</p>';
      } else {
        // نعرض الأحدث من الماضي أولاً (Past events sorted descendingly)
        pastEvents.slice(0, 5).forEach((event) => {
          pastContainer.appendChild(this.createEventListItem(event, false));
        });
      }
    }

    // ✅ دالة مساعدة لإنشاء عنصر قائمة حدث (Event List Item)
    createEventListItem(event, isUpcoming) {
      const eventItem = document.createElement("div");
      eventItem.className = "event-list-item";

      const timeOptions = { hour: "2-digit", minute: "2-digit", hour12: true };
      const dateOptions = { year: "numeric", month: "numeric", day: "numeric" };

      const startDate = new Date(event.start_time);

      let eventTimeDisplay;
      if (isUpcoming) {
        // عرض الوقت فقط إذا كان اليوم، وإلا عرض التاريخ والوقت
        const isToday = startDate.toDateString() === new Date().toDateString();
        eventTimeDisplay = isToday
          ? `${startDate.toLocaleTimeString(undefined, timeOptions)}`
          : `${startDate.toLocaleDateString(undefined, {
              month: "numeric",
              day: "numeric",
            })} @ ${startDate.toLocaleTimeString(undefined, timeOptions)}`;
      } else {
        // للأحداث السابقة، نعرض التاريخ والوقت
        eventTimeDisplay = `${startDate.toLocaleDateString(
          undefined,
          dateOptions,
        )} @ ${startDate.toLocaleTimeString(undefined, timeOptions)}`;
      }

      eventItem.innerHTML = `
        <div class="event-time">${eventTimeDisplay}</div>
        <div class="event-details">
            <div class="event-title">${event.title}</div>
            <div class="event-source">المصدر: ${
              event.source_type || "شخصي"
            }</div>
        </div>
    `;
      return eventItem;
    }

    async initializeFiles() {
      try {
        // تحميل وتنفيذ workspace-files.js بنفس الطريقة
        await this.waitForElement("#files-container");

        const script = document.createElement("script");
        script.type = "module";
        script.textContent = `
      import WorkspaceFiles from '/js/modules/workspace/workspace-files.js';
      if (typeof window.workspaceDashboard !== 'undefined' && window.workspaceDashboard.workspaceId) {
        if (!window.workspaceFiles) {
          window.workspaceFilesInstance = new WorkspaceFiles(window.workspaceDashboard.workspaceId);
          window.workspaceFiles = window.workspaceFilesInstance;
          console.log('WorkspaceFiles initialized');
        } else {
          console.log('WorkspaceFiles already initialized, skipping');
        }
      }
    `;
        document.head.appendChild(script);
      } catch (error) {
        console.error("❌ Failed to initialize files:", error);
      }
    }

    async loadHomeTab() {
      const meetings = await this.fetchWorkspaceMeetings();

      return `
        <div class="home-tab">
          <div class="workspace-welcome-card">
            <div class="welcome-left">
              <h2 class="welcome-title">مرحبًا بكم في</h2>
              <h1 class="workspace-welcome-name" id="welcome-workspace-name">دليل المبرمجين العرب</h1>
              <p class="workspace-welcome-sub">مساحة عمل مخصصة للمطورين — تعاون، تعلم وشارك المشاريع بسهولة.</p>
            </div>

            <div class="welcome-stats"
            </div>
          </div>

          <div class="home-content-sections">
           
          </div>
        </div>
      `;
    }

    async fetchWorkspaceMeetings() {
      try {
        const response = await fetch(
          `/api/v1/meetings/workspace/${this.workspaceId}`,
          {
            headers: {
              Authorization: `Bearer ${this.getAccessToken()}`,
            },
          },
        );

        if (!response.ok) {
          throw new Error(`Failed to fetch meetings: ${response.status}`);
        }

        const data = await response.json();
        // API returns { upcoming, past } — combine for generic listing
        const upcoming = data.upcoming || [];
        const past = data.past || [];
        return [...upcoming, ...past];
      } catch (err) {
        console.error("Error fetching workspace meetings:", err);
        return [];
      }
    }

    async loadUpcomingTab() {
      const meetings = await this.fetchWorkspaceMeetings();
      const now = Date.now();
      const upcoming = meetings.filter((m) => {
        const st = m.scheduled_start_time || m.start_time || m.created_at;
        return st && new Date(st).getTime() > now;
      });

      return `
      <div class="upcoming-tab">
        <h3>Upcoming Meetings</h3>
        ${this.renderMeetingsList(upcoming)}
      </div>
    `;
    }

    async loadPreviousTab() {
      const meetings = await this.fetchWorkspaceMeetings();
      const now = Date.now();
      const previous = meetings.filter((m) => {
        const st = m.scheduled_start_time || m.start_time || m.created_at;
        return st && new Date(st).getTime() <= now;
      });

      return `
      <div class="previous-tab">
        <h3>Previous Meetings</h3>
        ${this.renderMeetingsList(previous)}
      </div>
    `;
    }

    async loadRecordingsTab() {
      try {
        const response = await fetch(
          `/api/v1/workspaces/${this.workspaceId}/recordings`,
          {
            headers: {
              Authorization: `Bearer ${this.getAccessToken()}`,
            },
          },
        );

        if (!response.ok) throw new Error("Failed to load recordings");

        const data = await response.json();
        const recordings = data.recordings || [];

        if (recordings.length === 0) {
          return `
          <div class="empty-state">
            <i class="fas fa-video fa-3x"></i>
            <h3>لا توجد تسجيلات</h3>
            <p>لم يتم تسجيل أي اجتماعات بعد</p>
          </div>
        `;
        }

        return `
        <div class="recordings-container">
          <div class="recordings-header">
            <h3>التسجيلات والملخصات</h3>
            <div class="filter-buttons">
              <button class="btn btn-sm" data-filter="all">الكل</button>
              <button class="btn btn-sm" data-filter="with-summary">مع ملخص</button>
              <button class="btn btn-sm" data-filter="no-summary">بدون ملخص</button>
            </div>
          </div>
          <div class="recordings-grid">
            ${recordings
              .map(
                (recording) => `
              <div class="recording-card">
                <div class="recording-thumbnail">
                  <i class="fas fa-play-circle"></i>
                  <span class="recording-duration">${this.formatDuration(
                    recording.duration,
                  )}</span>
                </div>
                <div class="recording-info">
                  <h4>${recording.title || "اجتماع بدون عنوان"}</h4>
                  <p class="recording-date">${new Date(
                    recording.created_at,
                  ).toLocaleDateString("ar-SA")}</p>
                  ${
                    recording.has_summary
                      ? '<span class="badge badge-success">يتضمن ملخص AI</span>'
                      : ""
                  }
                </div>
                <div class="recording-actions">
                  <button class="btn btn-primary btn-sm" onclick="window.open('${
                    recording.recording_url
                  }', '_blank')">
                    <i class="fas fa-play"></i> تشغيل
                  </button>
                  <button class="btn btn-secondary btn-sm" data-recording-id="${
                    recording.recording_id
                  }">
                    <i class="fas fa-download"></i> تنزيل
                  </button>
                </div>
              </div>
            `,
              )
              .join("")}
          </div>
        </div>
      `;
      } catch (error) {
        console.error("Error loading recordings:", error);
        return '<p class="error-message">فشل تحميل التسجيلات</p>';
      }
    }

    async loadChatTab() {
      return `
    <div class="workspace-chat-wrapper whatsapp-theme">
        <div class="workspace-chat-container">
            <div class="chat-messages-container" id="chat-messages">
                <div class="whatsapp-bg-overlay"></div>
                <div class="messages-list" id="messages-list">
                    </div>
            </div>

            <div class="chat-input-area">
                <div class="reply-preview hidden" id="reply-preview"></div>
                
                <div class="whatsapp-input-bar">
                    <div class="input-card">
                        <button class="icon-btn" id="emoji-btn"><i class="far fa-smile"></i></button>
                        <textarea id="chat-input" placeholder="مراسلة" rows="1"></textarea>
                        <button class="icon-btn" id="chat-attach-btn"><i class="fas fa-paperclip"></i></button>
                    </div>
                    <button class="send-btn-circle" id="chat-send-btn">
                        <i class="fas fa-paper-plane"></i>
                    </button>
                </div>
            </div>
        </div>
    </div>
    <input type="file" id="file-upload-input" multiple style="display: none;" />
    `;
    }

    async loadFilesTab() {
      // تحميل واجهة الملفات
      return `
      <div class="workspace-files-wrapper" id="workspace-files-wrapper">
        <div class="files-toolbar">
          <div class="files-search">
            <i class="fas fa-search"></i>
            <input type="text" id="files-search" placeholder="ابحث عن الملفات..." />
          </div>
          <div class="files-actions">
            <select id="sort-select" class="form-control">
              <option value="created_at">الأحدث</option>
              <option value="file_name">الاسم</option>
              <option value="file_size">الحجم</option>
            </select>
            <button class="btn btn-icon" id="view-mode-toggle" title="تغيير العرض">
              <i class="fas fa-th"></i>
            </button>
            <button class="btn btn-primary" id="upload-file-btn">
              <i class="fas fa-upload"></i> رفع ملف
            </button>
            <input type="file" id="file-input" style="display: none;" />
          </div>
        </div>

        <div class="files-container" id="files-container">
          <!-- سيتم ملؤها ديناميكياً -->
        </div>

        <!-- Upload Progress Container -->
        <div class="upload-progress-container" id="upload-progress-container"></div>
      </div>

      <!-- WorkspaceFiles module will be initialized by initializeFiles() -->
    `;
    }

    // async loadSettingsTab() {
    //   try {
    //     const response = await fetch(
    //       `/api/v1/workspaces/${this.workspaceId}/settings`,
    //       {
    //         headers: {
    //           Authorization: `Bearer ${this.getAccessToken()}`,
    //         },
    //       }
    //     );

    //     if (!response.ok) throw new Error("Failed to load settings");

    //     const data = await response.json();
    //     const settings = data.settings || {};

    //     return `
    //     <div class="settings-container">
    //       <div class="settings-header">
    //         <h3>إعدادات مساحة العمل</h3>
    //       </div>

    //       <div class="settings-sections">
    //         <!-- معلومات أساسية -->
    //         <div class="settings-section">
    //           <h4>المعلومات الأساسية</h4>
    //           <div class="form-group">
    //             <label>اسم المساحة</label>
    //             <input type="text" class="form-control" id="workspace-name-input" value="${
    //               settings.name || ""
    //             }" />
    //           </div>
    //           <div class="form-group">
    //             <label>الوصف</label>
    //             <textarea class="form-control" id="workspace-description-input" rows="3">${
    //               settings.description || ""
    //             }</textarea>
    //           </div>
    //           <div class="form-group">
    //             <label>اللون المميز</label>
    //             <input type="color" class="form-control" id="workspace-color-input" value="${
    //               settings.color || "#ea9836"
    //             }" />
    //           </div>
    //         </div>

    //         <!-- إعدادات الخصوصية -->
    //         <div class="settings-section">
    //           <h4>الخصوصية والوصول</h4>
    //           <div class="form-group">
    //             <label>نوع الوصول</label>
    //             <select class="form-control" id="access-mode-select">
    //               <option value="public" ${
    //                 settings.access_mode === "public" ? "selected" : ""
    //               }>عامة</option>
    //               <option value="private" ${
    //                 settings.access_mode === "private" ? "selected" : ""
    //               }>خاصة</option>
    //               <option value="password" ${
    //                 settings.access_mode === "password" ? "selected" : ""
    //               }>محمية بكلمة مرور</option>
    //             </select>
    //           </div>
    //         </div>

    //         <!-- إعدادات الاجتماعات -->
    //         <div class="settings-section">
    //           <h4>إعدادات الاجتماعات</h4>
    //           <div class="form-check">
    //             <input type="checkbox" class="form-check-input" id="auto-recording" ${
    //               settings.auto_recording ? "checked" : ""
    //             } />
    //             <label class="form-check-label" for="auto-recording">
    //               تسجيل الاجتماعات تلقائياً
    //             </label>
    //           </div>
    //           <div class="form-check">
    //             <input type="checkbox" class="form-check-input" id="ai-enabled" ${
    //               settings.ai_enabled ? "checked" : ""
    //             } />
    //             <label class="form-check-label" for="ai-enabled">
    //               تفعيل الذكاء الاصطناعي (الملخصات والترجمة)
    //             </label>
    //           </div>
    //         </div>

    //         <!-- زر الحفظ -->
    //         <div class="settings-actions">
    //           <button class="btn btn-primary" id="save-settings-btn">
    //             <i class="fas fa-save"></i> حفظ التغييرات
    //           </button>
    //           <button class="btn btn-danger" id="delete-workspace-btn">
    //             <i class="fas fa-trash"></i> حذف مساحة العمل
    //           </button>
    //         </div>
    //       </div>
    //     </div>

    //     <script>
    //       // حفظ الإعدادات
    //       document.getElementById('save-settings-btn')?.addEventListener('click', async () => {
    //         const settings = {
    //           name: document.getElementById('workspace-name-input').value,
    //           description: document.getElementById('workspace-description-input').value,
    //           color: document.getElementById('workspace-color-input').value,
    //           access_mode: document.getElementById('access-mode-select').value,
    //           auto_recording: document.getElementById('auto-recording').checked,
    //           ai_enabled: document.getElementById('ai-enabled').checked,
    //         };

    //         try {
    //           const response = await fetch('/api/v1/workspaces/${
    //             this.workspaceId
    //           }', {
    //             method: 'PUT',
    //             headers: {
    //               'Content-Type': 'application/json',
    //               'Authorization': 'Bearer ' + localStorage.getItem('access_token'),
    //             },
    //             body: JSON.stringify(settings),
    //           });

    //           if (response.ok) {
    //             alert('تم حفظ التغييرات بنجاح');
    //             location.reload();
    //           } else {
    //             alert('فشل في حفظ التغييرات');
    //           }
    //         } catch (error) {
    //           console.error('Error saving settings:', error);
    //           alert('حدث خطأ أثناء حفظ التغييرات');
    //         }
    //       });

    //       // حذف مساحة العمل
    //       document.getElementById('delete-workspace-btn')?.addEventListener('click', async () => {
    //         if (!confirm('هل أنت متأكد من حذف مساحة العمل؟ لا يمكن التراجع عن هذا الإجراء.')) {
    //           return;
    //         }

    //         try {
    //           const response = await fetch('/api/v1/workspaces/${
    //             this.workspaceId
    //           }', {
    //             method: 'DELETE',
    //             headers: {
    //               'Authorization': 'Bearer ' + localStorage.getItem('access_token'),
    //             },
    //           });

    //           if (response.ok) {
    //             alert('تم حذف مساحة العمل بنجاح');
    //             window.location.href = '/dashboard';
    //           } else {
    //             alert('فشل في حذف مساحة العمل');
    //           }
    //         } catch (error) {
    //           console.error('Error deleting workspace:', error);
    //           alert('حدث خطأ أثناء حذف مساحة العمل');
    //         }
    //       });
    //     </script>
    //   `;
    //   } catch (error) {
    //     console.error("Error loading settings:", error);
    //     return '<p class="error-message">فشل تحميل الإعدادات</p>';
    //   }
    // }

    formatDuration(seconds) {
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const secs = seconds % 60;

      if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, "0")}:${secs
          .toString()
          .padStart(2, "0")}`;
      }
      return `${minutes}:${secs.toString().padStart(2, "0")}`;
    }

    renderMeetingsList(meetings) {
      if (meetings.length === 0) {
        return '<div class="empty-state">No upcoming meetings</div>';
      }

      return meetings
        .map((meeting) => {
          const start = meeting.scheduled_start_time
            ? new Date(meeting.scheduled_start_time).toLocaleString()
            : "—";
          const meetingUrl = meeting.meeting_url || meeting.join_url || "#";
          const meetingId = meeting.meeting_id || meeting.room_id || "—";
          const passcode = meeting.passcode || meeting.password || "—";
          const workspaceTag = meeting.workspace
            ? `<span class="meeting-badge" title="Workspace: ${meeting.workspace.name}">${meeting.workspace.name}</span>`
            : "";

          return `
            <div class="meeting-card glass">
              <div class="meeting-card-left">
                <h4 class="meeting-title">${
                  meeting.title || meeting.room_name || "Meeting"
                } ${workspaceTag}</h4>
                <div class="meeting-meta">${start} • ${
                  meeting.participant_count || 0
                } participants</div>
                <div class="meeting-room-details">
                  <a href="${meetingUrl}" target="_blank" rel="noopener" class="meeting-link">Join Link</a>
                  <div class="meeting-ids">ID: <strong>${meetingId}</strong> &nbsp; Passcode: <strong>${passcode}</strong></div>
                </div>
              </div>
              <div class="meeting-card-right">
                <button class="btn btn-sm btn-primary" onclick="workspaceDashboard.joinMeeting('${
                  meeting.room_id
                }')">Join</button>
              </div>
            </div>
          `;
        })
        .join("");
    }

    async createNewMeeting() {
      try {
        // show a modal for creating a workspace-scoped meeting
        const modalId = "ws-create-meeting-modal";
        if (document.getElementById(modalId)) {
          return document.getElementById(modalId).classList.remove("hidden");
        }

        const modal = document.createElement("div");
        modal.id = modalId;
        modal.className = "ws-modal";
        modal.innerHTML = `
          <div class="ws-modal-backdrop"></div>
          <div class="ws-modal-dialog">
            <h3>إنشاء اجتماع جديد — مساحة العمل</h3>
            <div class="form-group">
              <label>عنوان الاجتماع</label>
              <input type="text" id="ws-meeting-title" class="form-control" />
            </div>
            <div class="form-group">
              <label>تاريخ ووقت البدء</label>
              <input type="datetime-local" id="ws-meeting-start" class="form-control" />
            </div>
            <div class="form-group">
              <label>المدة (دقائق)</label>
              <input type="number" id="ws-meeting-duration" class="form-control" value="60" />
            </div>
            <div class="form-group">
              <label>وصف</label>
              <textarea id="ws-meeting-description" class="form-control" rows="3"></textarea>
            </div>
            <div class="modal-actions">
              <button class="btn btn-secondary" id="ws-meeting-cancel">إلغاء</button>
              <button class="btn btn-primary" id="ws-meeting-create">إنشاء</button>
            </div>
          </div>
        `;

        document.body.appendChild(modal);

        document
          .getElementById("ws-meeting-cancel")
          .addEventListener("click", () => {
            modal.remove();
          });

        document
          .getElementById("ws-meeting-create")
          .addEventListener("click", async () => {
            const title = document.getElementById("ws-meeting-title").value;
            const start = document.getElementById("ws-meeting-start").value;
            const durationMinutes = parseInt(
              document.getElementById("ws-meeting-duration").value || "60",
              10,
            );
            const description = document.getElementById(
              "ws-meeting-description",
            ).value;

            if (!title || !start) {
              alert("الرجاء إدخال عنوان ووقت البدء");
              return;
            }

            try {
              const payload = {
                title,
                start_time: new Date(start).toISOString(),
                duration_minutes: durationMinutes,
                description,
              };

              const res = await fetch(
                `/api/v1/workspaces/${this.workspaceId}/meetings`,
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${this.getAccessToken()}`,
                  },
                  body: JSON.stringify(payload),
                },
              );

              if (!res.ok) {
                const errText = await res.text();
                console.error("Failed to create meeting:", errText);
                alert("فشل إنشاء الاجتماع");
                return;
              }

              modal.remove();
              await this.loadTab("home");
            } catch (err) {
              console.error(err);
              alert("حدث خطأ أثناء إنشاء الاجتماع");
            }
          });
      } catch (error) {
        console.error("Error showing create meeting modal:", error);
      }
    }

    async scheduleMeeting() {
      // Open the workspace calendar tab (in-place, no reload)
      this.switchTab("calendar");
      await this.initializeWorkspaceCalendar();
    }

    getAccessToken() {
      return localStorage.getItem("access_token") || "";
    }

    // 🔥 دالة جديدة لإخفاء شاشة التحميل وإظهار المحتوى
    showContent() {
      const loadingElement = document.getElementById("workspace-loading");
      const mainContentElement = document.getElementById(
        "workspace-main-content",
      );
      const errorElement = document.getElementById("workspace-error"); // للتأكد من إخفاء الخطأ

      if (loadingElement) {
        loadingElement.style.display = "none";
      }
      if (mainContentElement) {
        mainContentElement.style.display = "block"; // أو "block" حسب التصميم
      }
      if (errorElement) {
        errorElement.style.display = "none";
      }
    }

    // 🔥 دالة جديدة لعرض رسالة الخطأ
    showErrorUI(message) {
      const loadingElement = document.getElementById("workspace-loading");
      const mainContentElement = document.getElementById(
        "workspace-main-content",
      );
      const errorElement = document.getElementById("workspace-error");
      const errorMessageElement = document.getElementById("error-message");

      if (loadingElement) {
        loadingElement.style.display = "none";
      }
      if (mainContentElement) {
        mainContentElement.style.display = "none";
      }
      if (errorElement) {
        errorElement.style.display = "flex"; // أظهر رسالة الخطأ
      }
      if (errorMessageElement && message) {
        errorMessageElement.textContent = message;
      }
    }

    // Update workspace stats in the header/stats area
    updateWorkspaceStats(stats = {}) {
      const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
      };

      setText("total-members", stats.total_members || 0);
      setText("total-meetings", stats.total_meetings || 0);
      setText("upcoming-meetings", stats.upcoming_meetings || 0);
    }

    // Update workspace avatar / fallback letter + color
    updateWorkspaceAvatar(workspace = {}) {
      const avatarElement = document.getElementById("workspace-avatar");
      const avatarLetterElement = document.getElementById(
        "workspace-avatar-letter",
      );
      if (!avatarElement) return;

      if (workspace.image_url) {
        avatarElement.innerHTML = `<img src="${workspace.image_url}" alt="${
          workspace.name || ""
        }" style="width: 100%; height: 100%; border-radius: inherit; object-fit: cover;">`;
      } else {
        if (avatarLetterElement) {
          avatarLetterElement.textContent = (workspace.name || "W")
            .charAt(0)
            .toUpperCase();
        }
        const colors = ["#ea9836", "#3b82f6", "#10b981", "#8b5cf6", "#f59e0b"];
        const randomColor = colors[Math.floor(Math.random() * colors.length)];
        avatarElement.style.background = `linear-gradient(135deg, ${randomColor}, ${this.darkenColor(
          randomColor,
          20,
        )})`;
      }
    }

    // Helper: darken a hex color by percent
    darkenColor(color, percent) {
      try {
        const num = parseInt(color.replace("#", ""), 16);
        const amt = Math.round(2.55 * percent);
        let R = (num >> 16) - amt;
        let G = ((num >> 8) & 0x00ff) - amt;
        let B = (num & 0x0000ff) - amt;
        R = R < 0 ? 0 : R > 255 ? 255 : R;
        G = G < 0 ? 0 : G > 255 ? 255 : G;
        B = B < 0 ? 0 : B > 255 ? 255 : B;
        return (
          "#" + ((1 << 24) + (R << 16) + (G << 8) + B).toString(16).slice(1)
        );
      } catch (e) {
        return color;
      }
    }
  }

  // 🔥 تأكد من أن الكائن المعرف مرة واحدة فقط
  if (typeof workspaceDashboard === "undefined") {
    const workspaceDashboard = new WorkspaceDashboard();

    // Added helper methods to avoid missing function errors from inline onclicks
    window.workspaceDashboard = workspaceDashboard;

    // implement join and recordings helpers on the instance
    workspaceDashboard.joinMeeting = function (roomIdentifier) {
      if (!roomIdentifier) {
        const promptId = prompt("Enter room URL or slug to join:", "");
        if (!promptId) return;
        // if user pasted a full URL, extract slug
        try {
          const u = new URL(promptId);
          const parts = u.pathname.split("/").filter(Boolean);
          roomIdentifier = parts[parts.length - 1] || promptId;
        } catch (e) {
          // not a URL -- keep promptId as-is
          roomIdentifier = promptId;
        }
      }

      // navigate to room (meetingController will handle join/redirect policies)
      window.location.href = `/room/${roomIdentifier}`;
    };

    workspaceDashboard.viewRecordings = function () {
      // Navigate to workspace recordings page (best-effort).
      if (this && this.workspaceId) {
        window.location.href = `/workspace/${this.workspaceId}/recordings`;
      } else {
        // fallback to general recordings page
        window.location.href = `/recordings`;
      }
    };

    // أضف هذه الدوال في نهاية workspace-dashboard.js
    workspaceDashboard.updateWorkspaceStats = function (stats) {
      const setText = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
      };

      setText("total-members", stats.total_members || 0);
      setText("total-meetings", stats.total_meetings || 0);
      setText("upcoming-meetings", stats.upcoming_meetings || 0);
    };

    workspaceDashboard.updateWorkspaceAvatar = function (workspace) {
      const avatarElement = document.getElementById("workspace-avatar");
      const avatarLetterElement = document.getElementById(
        "workspace-avatar-letter",
      );

      if (workspace.image_url) {
        avatarElement.innerHTML = `<img src="${workspace.image_url}" alt="${workspace.name}" style="width: 100%; height: 100%; border-radius: inherit; object-fit: cover;">`;
      } else {
        avatarLetterElement.textContent = workspace.name
          .charAt(0)
          .toUpperCase();

        // إضافة لون عشوائي إذا لم يكن هناك صورة
        const colors = ["#ea9836", "#3b82f6", "#10b981", "#8b5cf6", "#f59e0b"];
        const randomColor = colors[Math.floor(Math.random() * colors.length)];
        avatarElement.style.background = `linear-gradient(135deg, ${randomColor}, ${this.darkenColor(
          randomColor,
          20,
        )})`;
      }
    };

    workspaceDashboard.darkenColor = function (color, percent) {
      // دالة مساعدة لتغميق الألوان
      const num = parseInt(color.replace("#", ""), 16);
      const amt = Math.round(2.55 * percent);
      const R = (num >> 16) - amt;
      const G = ((num >> 8) & 0x00ff) - amt;
      const B = (num & 0x0000ff) - amt;
      return (
        "#" +
        (
          0x1000000 +
          (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 +
          (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 +
          (B < 255 ? (B < 1 ? 0 : B) : 255)
        )
          .toString(16)
          .slice(1)
      );
    };
  }
  window.WorkspaceDashboard = WorkspaceDashboard;
}
