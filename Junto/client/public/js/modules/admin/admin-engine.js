/**
 * Universal Admin Engine v2.0
 * محرك إداري ذكي ومرن يدعم جميع الوظائف
 */
const AdminEngine = (function () {
  // حالة المحرك
  let state = {
    config: {},
    data: [],
    filteredData: [],
    currentPage: 1,
    itemsPerPage: 25,
    sortColumn: null,
    sortDirection: "desc",
    activeFilters: {},
    searchQuery: "",
    selectedItems: new Set(),
    isLoading: false,
    totalItems: 0,
    totalPages: 1,
  };

  // العناصر المرجعية
  let elements = {};

  // المحركات المساعدة
  let searchEngine = null;
  let aiEngine = null;

  // === تهيئة النظام ===
  function init(pageConfig) {
    console.log("🚀 Admin Engine Initializing...", pageConfig);

    state.config = pageConfig;

    // جمع العناصر DOM
    cacheElements();

    // إعداد الأحداث
    setupEventListeners();

    // تهيئة محرك البحث
    initSearchEngine();

    // تحميل البيانات الأولية
    loadData();

    // تحديث الإحصائيات
    updateStats();

    // إعداد WebSocket
    setupWebSocket();

    console.log("✅ Admin Engine Ready");
  }

  // Simple loader helpers (show/hide)
  function showLoader() {
    try {
      let l = document.getElementById("adminLoader");
      if (!l) {
        l = document.createElement("div");
        l.id = "adminLoader";
        l.style.position = "fixed";
        l.style.left = "0";
        l.style.top = "0";
        l.style.right = "0";
        l.style.bottom = "0";
        l.style.display = "flex";
        l.style.alignItems = "center";
        l.style.justifyContent = "center";
        l.style.background = "rgba(0,0,0,0.35)";
        l.style.zIndex = "99999";
        l.innerHTML = `<div style="background:rgba(0,0,0,0.6);color:#fff;padding:12px 18px;border-radius:8px">جارٍ التحميل...</div>`;
        document.body.appendChild(l);
      }
      l.style.display = "flex";
      // safety: if something hangs and hideLoader isn't called, auto-hide after 5s
      setTimeout(() => {
        try {
          if (l && l.style && l.style.display === "flex") hideLoader();
        } catch (e) {
          /* ignore */
        }
      }, 5000);
    } catch (e) {
      /* ignore */
    }
  }

  function hideLoader() {
    try {
      const l = document.getElementById("adminLoader");
      if (l) l.style.display = "none";
    } catch (e) {
      /* ignore */
    }
  }

  // === إعداد محرك البحث ===
  function initSearchEngine() {
    try {
      if (typeof Fuse === "undefined") {
        searchEngine = null;
        return;
      }

      const keys = (state.config && state.config.searchableColumns) || [];
      const fuseOptions = {
        keys: keys,
        includeScore: true,
        threshold: 0.4,
      };

      // wrapper to provide setCollection and search
      searchEngine = {
        _opts: fuseOptions,
        _fuse: new Fuse([], fuseOptions),
        setCollection(col = []) {
          this._fuse = new Fuse(col, this._opts);
        },
        search(q) {
          return this._fuse.search(q || "");
        },
      };
    } catch (err) {
      console.warn("initSearchEngine error:", err);
      searchEngine = null;
    }
  }

  // === تجميع العناصر ===
  function cacheElements() {
    elements = {
      // التحكم
      searchInput: document.getElementById("adminSearch"),
      statusFilter: document.getElementById("statusFilter"),
      exportBtn: document.getElementById("exportBtn"),
      addNewBtn: document.getElementById("addNewBtn"),
      aiAnalyzeBtn: document.getElementById("aiAnalyzeBtn"),

      // الجدول
      tableContainer: document.getElementById("dynamicTableContainer"),
      paginationContainer: document.getElementById("paginationContainer"),

      // Modal
      modal: document.getElementById("adminModal"),
      modalTitle: document.getElementById("modalTitle"),
      modalBody: document.getElementById("modalBody"),
      submitBtn: document.getElementById("submitBtn"),
      closeModal: document.getElementById("closeModal"),
      cancelBtn: document.getElementById("cancelBtn"),

      // الإحصائيات
      statsCards: document.getElementById("statsCards"),
      usersCount: document.getElementById("usersCount"),
      roomsCount: document.getElementById("roomsCount"),

      // Sidebar
      sidebarToggle: document.getElementById("sidebarToggle"),
    };
  }

  // === إعداد الأحداث ===
  function setupEventListeners() {
    // البحث
    if (elements.searchInput) {
      elements.searchInput.addEventListener(
        "input",
        debounce(handleSearch, 300),
      );
    }

    // الفلتر
    if (elements.statusFilter) {
      elements.statusFilter.addEventListener("change", handleFilter);
    }

    // التصدير
    if (elements.exportBtn) {
      elements.exportBtn.addEventListener("click", toggleExportDropdown);
      // bind export options (CSV/PDF/Excel) to engine export handler
      try {
        document.querySelectorAll(".export-option").forEach((opt) => {
          opt.addEventListener("click", (e) => {
            e.preventDefault();
            const t = opt.dataset.type;
            if (t) exportData(t);
          });
        });
      } catch (e) {
        /* ignore */
      }
    }

    // إضافة جديد
    if (elements.addNewBtn) {
      elements.addNewBtn.addEventListener("click", handleAddNew);
    }

    // تحليل AI
    if (elements.aiAnalyzeBtn) {
      elements.aiAnalyzeBtn.addEventListener("click", handleAIAnalysis);
    }

    // Modal
    if (elements.closeModal) {
      elements.closeModal.addEventListener("click", closeModalWindow);
    }

    if (elements.cancelBtn) {
      elements.cancelBtn.addEventListener("click", closeModalWindow);
    }

    if (elements.modal) {
      elements.modal.addEventListener("click", (e) => {
        if (e.target === elements.modal) closeModalWindow();
      });
    }

    // إرسال النموذج
    if (elements.submitBtn) {
      elements.submitBtn.addEventListener("click", handleSubmit);
    }

    // Sidebar
    if (elements.sidebarToggle) {
      elements.sidebarToggle.addEventListener("click", toggleSidebar);
    }

    // الأحداث العامة
    document.addEventListener("click", handleDocumentClick);

    // اختصارات لوحة المفاتيح
    document.addEventListener("keydown", handleKeyboardShortcuts);
  }

  // === تحميل البيانات ===
  async function loadData(page = state.currentPage) {
    if (state.isLoading) return;

    state.isLoading = true;
    showLoader();

    try {
      const token = getAuthToken();
      const headers = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      let response;
      // Special-case workspaces: server exposes GET /api/v1/admin/workspaces
      if (state.config && state.config.model === "workspaces") {
        response = await fetch(`/api/v1/admin/workspaces`, {
          method: "GET",
          headers,
          credentials: "include",
        });
      } else {
        response = await fetch(`/api/v1/admin/${state.config.model}/list`, {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify({
            page: page,
            limit: state.itemsPerPage,
            filters: state.activeFilters,
            sort: state.sortColumn
              ? {
                  column: state.sortColumn,
                  direction: state.sortDirection,
                }
              : null,
            search: state.searchQuery,
          }),
        });
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result = await response.json();

      // server may return either an array or { success,data,... }
      if (Array.isArray(result)) {
        state.data = result;
        state.filteredData = [...state.data];
        state.totalItems = state.data.length;
        state.totalPages = Math.max(
          1,
          Math.ceil(state.totalItems / state.itemsPerPage),
        );
        state.currentPage = page;
      } else if (result && result.success) {
        state.data = result.data || [];
        state.filteredData = [...state.data];
        state.totalItems = result.total || state.data.length;
        state.totalPages =
          result.pages ||
          Math.max(1, Math.ceil(state.totalItems / state.itemsPerPage));
        state.currentPage = page;
      } else {
        throw new Error(
          result && result.message ? result.message : "Failed to load data",
        );
      }

      renderTable();
      renderPagination();

      // تحديث محرك البحث
      if (searchEngine && state.config.searchableColumns) {
        searchEngine.setCollection(state.data);
      }
    } catch (error) {
      console.error("❌ Error loading data:", error);
      showError("حدث خطأ في تحميل البيانات");
    } finally {
      state.isLoading = false;
      hideLoader();
    }
  }

  // === عرض الجدول ===
  function renderTable() {
    if (!elements.tableContainer) return;

    const columns = (state.config && state.config.columns) || [];
    const actions = (state.config && state.config.actions) || [];

    let html = `
      <div class="admin-table-wrapper">
        <div class="table-responsive">
          <table class="admin-table" id="adminDataTable">
            <thead>
              <tr>
                ${columns
                  .map(
                    (col) => `
                  <th data-column="${col.key}" 
                      onclick="window.adminEngine.sortTable('${col.key}')"
                      class="${
                        state.sortColumn === col.key
                          ? `sorted-${state.sortDirection}`
                          : ""
                      }">
                    ${col.label || col.key}
                    ${
                      state.sortColumn === col.key
                        ? `<i class="fas fa-sort-${
                            state.sortDirection === "asc" ? "up" : "down"
                          }"></i>`
                        : '<i class="fas fa-sort"></i>'
                    }
                  </th>
                `,
                  )
                  .join("")}
                ${
                  actions && actions.length > 0
                    ? '<th class="actions-header">الإجراءات</th>'
                    : ""
                }
              </tr>
            </thead>
            <tbody>
    `;

    if (state.filteredData.length === 0) {
      html += `
        <tr>
          <td colspan="${
            columns.length + (actions ? 1 : 0)
          }" class="empty-state">
            <i class="fas fa-database"></i>
            <p>لا توجد بيانات لعرضها</p>
          </td>
        </tr>
      `;
    } else {
      state.filteredData.forEach((item, index) => {
        html += `<tr data-id="${item.id || item._id}" class="${
          index % 2 === 0 ? "even" : "odd"
        }">`;

        // الأعمدة
        columns.forEach((col) => {
          const value = getNestedValue(item, col.key);
          html += `<td>${formatCellValue(value, col)}</td>`;
        });

        // الإجراءات
        if (actions && actions.length > 0) {
          html += `<td class="actions-cell">`;

          actions.forEach((action) => {
            const oid = item.id || item._id || "";
            if (action === "view") {
              html += `
                <button class="action-btn view-btn" data-id="${oid}">عرض</button>
              `;
            } else if (action === "edit") {
              html += `
                <button class="action-btn edit-btn" data-id="${oid}">تعديل</button>
              `;
            } else if (action === "delete") {
              html += `
                <button class="action-btn delete-btn" data-id="${oid}">حذف</button>
              `;
            } else if (action === "sessions") {
              html += `
                <button class="action-btn sessions-btn" data-id="${oid}">جلسات</button>
              `;
            } else if (action === "ban") {
              html += `
                <button class="action-btn ban-btn" data-id="${oid}">حظر</button>
              `;
            } else if (action === "reset") {
              html += `
                <button class="action-btn reset-btn" data-id="${oid}">إعادة تعيين كلمة المرور</button>
              `;
            } else if (action === "assign") {
              html += `
                <button class="action-btn assign-btn" data-id="${oid}">تعيين</button>
              `;
            } else if (action.type === "custom") {
              const onclickStr = (action.onclick || "").replace(/\{id\}/g, oid);
              html += `
                <button class="action-btn custom-btn ${action.class || ""}" data-onclick="${onclickStr}">${action.title || "إجراء"}</button>
              `;
            }
          });

          html += `</td>`;
        }

        html += `</tr>`;
      });
    }

    html += `
            </tbody>
          </table>
        </div>
      </div>
    `;

    elements.tableContainer.innerHTML = html;

    // Diagnostic: log DOM state immediately after injecting HTML
    try {
      const rowsNow = document.querySelectorAll("#adminDataTable tbody tr");
      console.log("[AdminEngine] renderTable injected rows:", rowsNow.length);
      if (!rowsNow || rowsNow.length === 0) {
        console.warn(
          "[AdminEngine] No rows rendered (filteredData length):",
          state.filteredData.length,
        );
      }
    } catch (e) {
      /* ignore */
    }

    // إضافة تأثيرات
    setTimeout(() => {
      document
        .querySelectorAll("#adminDataTable tbody tr")
        .forEach((row, index) => {
          row.style.animationDelay = `${index * 0.05}s`;
          row.classList.add("fade-in");
          // defensive: ensure visibility in case CSS elsewhere forces opacity 0
          try {
            row.style.opacity = "1";
            row.style.visibility = "visible";
          } catch (e) {}
        });
    }, 100);

    // Delegated listener for action buttons (attach once)
    try {
      if (
        elements.tableContainer &&
        !elements.tableContainer.dataset.adminBound
      ) {
        elements.tableContainer.addEventListener("click", (evt) => {
          const btn = evt.target.closest && evt.target.closest(".action-btn");
          if (!btn) return;
          const id = btn.dataset.id || "";
          if (!id) {
            showToast("معرف العنصر غير موجود", "error");
            return;
          }

          if (btn.classList.contains("view-btn")) {
            if (
              window.adminEngine &&
              typeof window.adminEngine.viewItem === "function"
            )
              window.adminEngine.viewItem(id);
            return;
          }
          if (btn.classList.contains("edit-btn")) {
            if (
              window.adminEngine &&
              typeof window.adminEngine.editItem === "function"
            )
              window.adminEngine.editItem(id);
            return;
          }
          if (btn.classList.contains("delete-btn")) {
            if (
              window.adminEngine &&
              typeof window.adminEngine.deleteItem === "function"
            )
              window.adminEngine.deleteItem(id);
            return;
          }
          if (btn.classList.contains("sessions-btn")) {
            if (
              window.adminEngine &&
              typeof window.adminEngine.openSessions === "function"
            )
              window.adminEngine.openSessions(id);
            return;
          }
          if (btn.classList.contains("ban-btn")) {
            if (
              window.adminEngine &&
              typeof window.adminEngine.openBan === "function"
            )
              window.adminEngine.openBan(id);
            return;
          }
          if (btn.classList.contains("reset-btn")) {
            if (
              window.adminEngine &&
              typeof window.adminEngine.openReset === "function"
            )
              window.adminEngine.openReset(id);
            return;
          }
          if (btn.classList.contains("assign-btn")) {
            if (
              window.adminEngine &&
              typeof window.adminEngine.openAssign === "function"
            )
              window.adminEngine.openAssign(id);
            return;
          }

          // custom onclick execution
          if (btn.classList.contains("custom-btn")) {
            const code = btn.getAttribute("data-onclick");
            if (code) {
              try {
                new Function(code)();
              } catch (e) {
                console.warn("custom action error:", e);
              }
            }
          }
        });
        elements.tableContainer.dataset.adminBound = "1";
      }
    } catch (e) {
      /* ignore delegation errors */
    }
  }

  // === ترقيم الصفحات ===
  function renderPagination() {
    try {
      const container = elements.paginationContainer;
      if (!container) return;

      const total = state.totalPages || 1;
      const current = state.currentPage || 1;
      let html = `<div class="pagination">`;

      if (current > 1) {
        html += `<button class="page-btn" data-page="${
          current - 1
        }">«</button>`;
      }

      // simple windowed pagination
      const start = Math.max(1, current - 2);
      const end = Math.min(total, current + 2);
      for (let p = start; p <= end; p++) {
        html += `<button class="page-btn ${
          p === current ? "active" : ""
        }" data-page="${p}">${p}</button>`;
      }

      if (current < total) {
        html += `<button class="page-btn" data-page="${
          current + 1
        }">»</button>`;
      }

      html += `</div>`;
      container.innerHTML = html;

      container.querySelectorAll(".page-btn").forEach((b) => {
        b.addEventListener("click", (e) => {
          const p = Number(e.currentTarget.getAttribute("data-page"));
          if (!isNaN(p)) changePage(p);
        });
      });
    } catch (e) {
      console.warn("renderPagination error:", e);
    }
  }

  // === البحث ===
  function handleSearch(event) {
    const query = event.target.value.trim().toLowerCase();
    state.searchQuery = query;

    if (!query) {
      state.filteredData = [...state.data];
    } else if (searchEngine) {
      const results = searchEngine.search(query);
      state.filteredData = results.map((r) => r.item);
    } else {
      // بحث أساسي
      state.filteredData = state.data.filter((item) => {
        return JSON.stringify(item).toLowerCase().includes(query);
      });
    }

    renderTable();
    renderPagination();
  }

  // === الفلترة ===
  function handleFilter(event) {
    const { name, value } = event.target;

    if (value) {
      state.activeFilters[name] = value;
    } else {
      delete state.activeFilters[name];
    }

    loadData(1);
  }

  // === إضافة جديد ===
  function handleAddNew() {
    // If we're on the dashboard, try to infer active admin section from sidebar
    try {
      const active = document.querySelector(".sidebar-nav .nav-link.active");
      if (active && active.getAttribute("href")) {
        const href = active.getAttribute("href");
        const parts = href.split("/").filter(Boolean);
        const m = parts.length ? parts[parts.length - 1] : null;
        if (m) {
          // If model supports modal-based add, open add modal for that model
          if (m === "users" || m === "roles") {
            const prev = state.config.model;
            state.config.model = m;
            openModal("إضافة جديد", "add");
            state.config.model = prev;
            return;
          }
          // otherwise navigate to the specific admin page
          window.location.href = href;
          return;
        }
      }
    } catch (e) {
      /* ignore */
    }

    openModal("إضافة جديد", "add");
  }

  // === تعديل ===
  function editItem(id) {
    const item = state.data.find((d) => (d.id || d._id) === id);
    if (item) {
      openModal("تعديل", "edit", item);
    }
  }

  // === حذف ===
  async function deleteItem(id) {
    const result = await Swal.fire({
      title: "تأكيد الحذف",
      text: "هل أنت متأكد من رغبتك في حذف هذا العنصر؟",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "نعم، احذف",
      cancelButtonText: "إلغاء",
    });

    if (result.isConfirmed) {
      try {
        const response = await fetch(
          `/api/v1/admin/${state.config.model}/${id}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${getAuthToken()}`,
            },
            credentials: "include",
          },
        );

        const data = await response.json();

        if (data.success) {
          showToast("تم الحذف بنجاح", "success");
          // remove from current client state immediately to reflect soft-delete
          try {
            state.data = state.data.filter((d) => (d.id || d._id) !== id);
            state.filteredData = state.filteredData.filter(
              (d) => (d.id || d._id) !== id,
            );
            renderTable();
            renderPagination();
          } catch (e) {
            // fallback to full reload
            loadData();
          }

          // WebSocket إشعار
          const s = window._adminSocket || window.adminSocket || null;
          if (s && typeof s.emit === "function") {
            try {
              s.emit("admin_action", {
                action: "delete",
                model: state.config.model,
                id: id,
              });
            } catch (e) {
              /* ignore websocket emit errors */
            }
          }
        } else {
          throw new Error(data.message);
        }
      } catch (error) {
        showToast(`خطأ: ${error.message}`, "error");
      }
    }
  }

  // === تحليل الذكاء الاصطناعي ===
  async function handleAIAnalysis() {
    try {
      // validation: avoid sending analysis for generic dashboard or empty datasets
      if (
        !state.config ||
        !state.config.model ||
        state.config.model === "dashboard"
      ) {
        showToast(
          "لا يمكن تشغيل التحليل هنا، انتقل إلى صفحة نموذج محدد (مثل المستخدمون) ثم أعد المحاولة",
          "warning",
        );
        return;
      }
      if (!state.filteredData || state.filteredData.length === 0) {
        showToast("لا توجد بيانات كافية لإجراء التحليل", "warning");
        return;
      }
      const response = await fetch("/api/v1/admin/ai/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getAuthToken()}`,
        },
        credentials: "include",
        // Provide 'input' payload expected by server (can be any object)
        body: JSON.stringify({
          model: state.config.model,
          input: state.filteredData.slice(0, 100), // first 100 rows as input
          context: {
            totalItems: state.totalItems,
            filters: state.activeFilters,
            search: state.searchQuery,
          },
        }),
      });

      const result = await response.json();

      if (result.success) {
        // display analysis in modal; if helper not defined elsewhere, use built-in
        if (typeof openAIAnalysisModal === "function") {
          openAIAnalysisModal(result.analysis);
        } else {
          // fallback: built-in simple modal view
          showAIAnalysisInModal(result.analysis);
        }
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      showToast(`خطأ في التحليل: ${error.message}`, "error");
    }
  }

  // Fallback renderer for AI analysis results if a page-level helper is not defined
  function showAIAnalysisInModal(analysis) {
    try {
      if (!elements.modal) return;
      elements.modal.classList.add("open");
      elements.modalTitle.textContent = "نتائج التحليل";
      let html = "";
      if (!analysis) {
        html = "لا توجد نتائج";
      } else if (typeof analysis === "string") {
        html = `<pre class=\"ai-analysis-pre\">${analysis}</pre>`;
      } else if (Array.isArray(analysis)) {
        html =
          '<div class="ai-analysis-list">' +
          analysis
            .map(
              (a) =>
                `<div class=\"ai-item\"><pre>${JSON.stringify(a, null, 2)}</pre></div>`,
            )
            .join("") +
          "</div>";
      } else {
        html = `<pre>${JSON.stringify(analysis, null, 2)}</pre>`;
      }

      // add copy button
      html =
        `<div class=\"ai-analysis-wrapper\">` +
        `<div class=\"ai-actions\"><button class=\"btn-secondary\" id=\"aiCopyBtn\">نسخ</button></div>` +
        `<div class=\"ai-content\">${html}</div>` +
        `</div>`;

      elements.modalBody.innerHTML = html;

      const copyBtn = document.getElementById("aiCopyBtn");
      if (copyBtn) {
        copyBtn.addEventListener("click", () => {
          try {
            const txt =
              typeof analysis === "string"
                ? analysis
                : JSON.stringify(analysis, null, 2);
            navigator.clipboard && navigator.clipboard.writeText(txt);
            showToast("تم النسخ إلى الحافظة", "success");
          } catch (e) {
            showToast("فشل النسخ", "error");
          }
        });
      }
    } catch (e) {
      console.warn("showAIAnalysisInModal error:", e);
    }
  }

  // === التصدير ===
  async function exportData(format) {
    try {
      const response = await fetch(
        `/api/v1/admin/${state.config.model}/export`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getAuthToken()}`,
          },
          credentials: "include",
          body: JSON.stringify({
            format: format,
            filters: state.activeFilters,
            search: state.searchQuery,
            columns: (state.config.columns || []).map((c) => c.key),
          }),
        },
      );

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${state.config.model}_${
          new Date().toISOString().split("T")[0]
        }.${format}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        showToast("تم التصدير بنجاح", "success");
        return;
      }

      // Fallback: server does not implement export for this model (404).
      if (response.status === 404 || !response.ok) {
        // Provide client-side CSV export for CSV format using current data
        if (format === "csv") {
          try {
            const rows = state.filteredData || state.data || [];
            if (!rows || rows.length === 0) {
              showToast("لا توجد بيانات للتصدير", "warning");
              return;
            }

            const cols = (state.config.columns || []).map((c) => c.key);
            const header = cols.join(",") + "\n";
            const escape = (v) => {
              if (v === null || v === undefined) return "";
              const s = String(v).replace(/"/g, '""');
              return '"' + s + '"';
            };

            const body = rows
              .map((r) => cols.map((k) => escape((r && r[k]) || "")).join(","))
              .join("\n");
            const csv = header + body;
            const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${state.config.model}_${new Date().toISOString().split("T")[0]}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast("تم تنزيل CSV محلياً", "success");
            return;
          } catch (e) {
            showToast("فشل إنشاء CSV محلياً", "error");
            return;
          }
        }
        // Client-side PDF fallback: open print dialog with a simple table for user to save as PDF
        if (format === "pdf") {
          try {
            const rows = state.filteredData || state.data || [];
            if (!rows || rows.length === 0) {
              showToast("لا توجد بيانات للتصدير", "warning");
              return;
            }

            const cols = (state.config.columns || []).map((c) => ({
              key: c.key,
              label: c.label || c.key,
            }));
            let html = `<!doctype html><html><head><meta charset=\"utf-8\"><title>تصدير PDF</title><style>body{font-family:Arial,Helvetica,sans-serif;direction:rtl;text-align:right}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px}</style></head><body>`;
            html += `<h3>تصدير: ${state.config.model}</h3>`;
            html +=
              `<table><thead><tr>` +
              cols.map((c) => `<th>${c.label}</th>`).join("") +
              `</tr></thead><tbody>`;
            html += rows
              .map(
                (r) =>
                  `<tr>` +
                  cols
                    .map(
                      (c) =>
                        `<td>${(r && r[c.key]) != null ? String(r[c.key]) : ""}</td>`,
                    )
                    .join("") +
                  `</tr>`,
              )
              .join("");
            html += `</tbody></table>`;
            html += `<script>setTimeout(()=>{window.print();},200);</script></body></html>`;
            const w = window.open("", "_blank");
            if (!w) {
              showToast(
                "تعذر فتح نافذة الطباعة، قد يحظر المتصفح النوافذ المنبثقة",
                "error",
              );
              return;
            }
            w.document.write(html);
            w.document.close();
            showToast(
              'فتح معالج الطباعة — اختر "حفظ كـ PDF" لحفظ الملف',
              "info",
            );
            return;
          } catch (e) {
            showToast("فشل إنشاء PDF محلياً", "error");
            return;
          }
        }
        showToast("لم يتم إيجاد نقطة نهاية التصدير على الخادم", "error");
        return;
      }
    } catch (error) {
      showToast(`خطأ في التصدير: ${error.message}`, "error");
    }
  }

  // === WebSocket ===
  async function setupWebSocket() {
    try {
      if (typeof io === "undefined") return null;

      // Prevent multiple initializations
      if (window._adminSocketInitialized) return window._adminSocket || null;

      let socket = null;

      // Prefer a socket manager if present (may return a root socket)
      const sm = window.getSocketManager ? window.getSocketManager() : null;
      if (sm && typeof sm.initializeSocket === "function") {
        try {
          socket = await sm.initializeSocket();
        } catch (e) {
          /* ignore socket manager init error */
        }
      }

      // Try root namespace first (many server handlers emit on root)
      if (!socket) {
        try {
          // prefer polling transport to avoid WebSocket handshake failures behind proxies
          // and disable upgrade to WebSocket
          socket = io({ transports: ["polling"], upgrade: false });
        } catch (e) {
          /* ignore */
        }
      }

      // Fallback: explicit admin namespace
      if (!socket) {
        try {
          socket = io("/admin", { transports: ["polling"], upgrade: false });
        } catch (e) {
          /* ignore */
        }
      }

      if (!socket) return null;

      window._adminSocketInitialized = true;
      window._adminSocket = socket;

      socket.on("data_updated", (data) => {
        if (
          window.adminEngine &&
          data.model === window.ADMIN_PAGE_CONFIG.model
        ) {
          window.adminEngine.refreshTable();
        }
      });

      socket.on("user_registered", (data) => {
        showToast(`مستخدم جديد: ${data.email}`, "success");
        updateStats();
      });

      socket.on("room_created", (data) => {
        showToast(`غرفة جديدة: ${data.title}`, "success");
        updateStats();
      });

      // Listen for admin-relevant room events to refresh UI in real-time
      socket.on("meeting:ended_by_admin", (data) => {
        try {
          showToast(`تم إنهاء الاجتماع: ${data.roomId}`, "info");
        } catch (e) {}
        try {
          // refresh rooms/list if current admin page concerns rooms
          if (window.adminEngine) window.adminEngine.refreshTable();
        } catch (e) {}
      });

      socket.on("rooms:updated", (data) => {
        try {
          if (window.adminEngine) window.adminEngine.refreshTable();
        } catch (e) {}
      });

      socket.on("room:participant_count_changed", (data) => {
        try {
          if (window.adminEngine) window.adminEngine.refreshTable();
        } catch (e) {}
      });

      window.adminSocket = socket;
      return socket;
    } catch (err) {
      return null;
    }
  }

  // === دوال مساعدة ===
  function getNestedValue(obj, path) {
    return path.split(".").reduce((acc, part) => acc && acc[part], obj);
  }

  function formatCellValue(value, col) {
    if (value === null || value === undefined || value === "")
      return '<span class="empty-value">-</span>';

    if (col.formatter) {
      return col.formatter(value);
    }

    // معالجة أنواع البيانات
    if (typeof value === "boolean") {
      return value
        ? '<span class="badge badge-success"><i class="fas fa-check"></i> نعم</span>'
        : '<span class="badge badge-danger"><i class="fas fa-times"></i> لا</span>';
    }

    if (
      value instanceof Date ||
      (typeof value === "string" && Date.parse(value))
    ) {
      const date = new Date(value);
      return `
        <div class="date-cell">
          <span>${date.toLocaleDateString("ar-SA")}</span>
          <small>${date.toLocaleTimeString("ar-SA", {
            hour: "2-digit",
            minute: "2-digit",
          })}</small>
        </div>
      `;
    }

    if (typeof value === "number") {
      return new Intl.NumberFormat("ar-SA").format(value);
    }

    // تقليم النصوص الطويلة
    if (typeof value === "string" && value.length > 100) {
      return `<span title="${value}">${value.substring(0, 100)}...</span>`;
    }

    return String(value);
  }

  function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  function showToast(message, type = "info") {
    if (typeof showNotification === "function") {
      showNotification(message, type);
    } else {
      alert(message);
    }
  }

  function getAuthToken() {
    // Prefer an explicit admin token (new clients), but fall back to
    // the canonical auth cookies used by the app (sb-access-token / auth_token)
    return (
      localStorage.getItem("admin_token") ||
      document.cookie.match(/admin_token=([^;]+)/)?.[1] ||
      localStorage.getItem("admin_token") ||
      document.cookie.match(/sb-access-token=([^;]+)/)?.[1] ||
      document.cookie.match(/auth_token=([^;]+)/)?.[1] ||
      null
    );
  }

  // === Modal helpers ===
  function openModal(title, mode = "view", item = {}) {
    if (!elements.modal) return;
    elements.modal.classList.add("open");
    elements.modalTitle.textContent = title || "";
    elements.submitBtn.dataset.mode = mode;
    elements.submitBtn.dataset.id = item.id || item._id || "";
    elements.submitBtn.style.display =
      mode === "view" ? "none" : "inline-block";

    // Build body content based on mode and model
    if (state.config.model === "users") {
      if (mode === "add") {
        // Add user form
        elements.modalBody.innerHTML = `
          <form id="adminForm" class="form-grid">
            <label for="fld_email">البريد الإلكتروني</label>
            <input type="email" id="fld_email" value="" />
            <label for="fld_name">الاسم</label>
            <input type="text" id="fld_name" value="" />
            <label for="fld_phone">الهاتف</label>
            <input type="text" id="fld_phone" value="" />
            <label for="fld_role">الدور</label>
            <select id="fld_role">
              <option value="user">مستخدم</option>
              <option value="admin">مدير</option>
            </select>
            <label for="fld_super">المشرف العالي</label>
            <input type="checkbox" id="fld_super" />
          </form>
        `;
        return;
      }
      if (mode === "view") {
        elements.modalBody.innerHTML = `
          <div class="user-view">
            <p><strong>البريد:</strong> ${item.email || "-"}</p>
            <p><strong>الاسم:</strong> ${item.name || "-"}</p>
            <p><strong>الدور:</strong> ${item.role || "-"}</p>
            <p><strong>الهاتف:</strong> ${item.phone || "-"}</p>
            <p><strong>محظور حتى:</strong> ${item.banned_until || "-"}</p>
          </div>
        `;
      } else if (mode === "edit") {
        elements.modalBody.innerHTML = `
          <form id="adminForm" class="form-grid">
            <label for="fld_email">البريد الإلكتروني</label>
            <input type="email" id="fld_email" value="${item.email || ""}" />
            <label for="fld_name">الاسم</label>
            <input type="text" id="fld_name" value="${item.name || ""}" />
            <label for="fld_phone">الهاتف</label>
            <input type="text" id="fld_phone" value="${item.phone || ""}" />
            <label for="fld_role">الدور</label>
            <select id="fld_role">
              <option value="user" ${
                item.role === "user" ? "selected" : ""
              }>مستخدم</option>
              <option value="admin" ${
                item.role === "admin" ? "selected" : ""
              }>مدير</option>
            </select>
            <label for="fld_super">المشرف العالي</label>
            <input type="checkbox" id="fld_super" ${
              item.is_super_admin ? "checked" : ""
            } />
            <label for="fld_banned_until">محظور حتى (ISO)</label>
            <input type="datetime-local" id="fld_banned_until" value="${
              item.banned_until
                ? new Date(item.banned_until).toISOString().slice(0, 16)
                : ""
            }" />
          </form>
        `;
      } else if (mode === "ban") {
        elements.modalBody.innerHTML = `
          <form id="adminForm" class="form-grid">
            <label for="fld_until">مدة الحظر (YYYY-MM-DD HH:MM) أو اكتب 'permanent' للحظر الدائم</label>
            <input type="text" id="fld_until" placeholder="permanent or 2025-01-01T00:00" />
            <label for="fld_reason">السبب</label>
            <textarea id="fld_reason"></textarea>
          </form>
        `;
      } else if (mode === "reset") {
        elements.modalBody.innerHTML = `
          <form id="adminForm" class="form-grid">
            <label for="fld_password">كلمة المرور الجديدة</label>
            <input type="password" id="fld_password" />
          </form>
        `;
      } else if (mode === "sessions") {
        elements.modalBody.innerHTML = `<div id="sessionsContainer">جاري التحميل...</div>`;
        // determine user id from passed item or dataset
        const uid =
          (item && (item.id || item._id)) ||
          elements.submitBtn.dataset.id ||
          "";
        // Load sessions
        fetch(`/api/v1/admin/users/${encodeURIComponent(uid)}/sessions`, {
          credentials: "include",
          headers: { Authorization: `Bearer ${getAuthToken()}` },
        })
          .then((r) => r.json())
          .then((res) => {
            if (res.success) {
              const container = document.getElementById("sessionsContainer");
              if (!res.data || res.data.length === 0) {
                container.innerHTML = "لا توجد جلسات";
                return;
              }
              const list = document.createElement("div");
              list.className = "sessions-list";
              res.data.forEach((s) => {
                const el = document.createElement("div");
                el.className = "session-item";
                el.innerHTML = `
                  <div><strong>id:</strong> ${s.id}</div>
                  <div><strong>expires_at:</strong> ${s.expires_at || "-"}</div>
                `;
                list.appendChild(el);
              });
              const termBtn = document.createElement("button");
              termBtn.className = "btn-primary";
              termBtn.textContent = "إنهاء جميع الجلسات";
              termBtn.addEventListener("click", async () => {
                const r = await fetch(
                  `/api/v1/admin/users/${encodeURIComponent(uid)}/terminate-sessions`,
                  {
                    method: "POST",
                    credentials: "include",
                    headers: { Authorization: `Bearer ${getAuthToken()}` },
                  },
                );
                const rr = await r.json();
                if (rr.success) {
                  showToast("تم إنهاء الجلسات", "success");
                  loadData();
                  closeModalWindow();
                } else {
                  showToast(rr.message || "خطأ", "error");
                }
              });
              container.innerHTML = "";
              container.appendChild(list);
              container.appendChild(termBtn);
            } else {
              document.getElementById("sessionsContainer").innerText =
                res.message || "خطأ";
            }
          })
          .catch((e) => {
            document.getElementById("sessionsContainer").innerText =
              e.message || String(e);
          });
      }
    } else if (state.config.model === "roles") {
      // Roles specific UI
      if (mode === "view") {
        elements.modalBody.innerHTML = `
          <div class="role-view">
            <p><strong>الاسم:</strong> ${item.name || "-"}</p>
            <p><strong>الوصف:</strong> ${item.description || "-"}</p>
            <p><strong>الصلاحيات:</strong> ${
              item.permissions && item.permissions.length
                ? item.permissions.join(", ")
                : "-"
            }</p>
            <p><strong>نشط:</strong> ${item.is_active ? "نعم" : "لا"}</p>
          </div>
        `;
      } else if (mode === "edit" || mode === "add") {
        elements.modalBody.innerHTML = `
          <form id="adminForm" class="form-grid">
            <label for="fld_name">الاسم</label>
            <input type="text" id="fld_name" value="${item.name || ""}" />
            <label for="fld_description">الوصف</label>
            <textarea id="fld_description">${item.description || ""}</textarea>
            <label for="fld_permissions">الصلاحيات (افصل باستخدام فاصلة)</label>
            <textarea id="fld_permissions">${
              item.permissions ? item.permissions.join(",") : ""
            }</textarea>
            <label for="fld_active">نشط</label>
            <input type="checkbox" id="fld_active" ${
              item.is_active ? "checked" : ""
            } />
          </form>
        `;
      } else if (mode === "assign") {
        elements.modalBody.innerHTML = `<div id="roleAssignContainer">جاري التحميل...</div>`;
        const container = document.getElementById("roleAssignContainer");
        // load assigned users
        fetch(`/api/v1/admin/roles/${elements.submitBtn.dataset.id}/users`)
          .then((r) => r.json())
          .then((res) => {
            if (!res.success) {
              container.innerText = res.message || "خطأ";
              return;
            }
            const list = document.createElement("div");
            list.className = "assigned-users-list";

            const addRow = document.createElement("div");
            addRow.className = "assign-row";
            addRow.innerHTML = `
              <label for="fld_assign_user">البريد الإلكتروني أو user_id</label>
              <input type="text" id="fld_assign_user" placeholder="البريد الإلكتروني أو user_id" />
              <button class="btn-primary" id="btn_assign_user">تعيين</button>
            `;
            container.innerHTML = "";
            container.appendChild(addRow);

            res.data.forEach((u) => {
              const el = document.createElement("div");
              el.className = "assigned-user-item";
              el.innerHTML = `
                <div><strong>${u.email || u.name || u.id}</strong></div>
                <div><button class="btn-secondary btn-unassign" data-user="${
                  u.id
                }">إلغاء التعيين</button></div>
              `;
              list.appendChild(el);
            });

            container.appendChild(list);

            document
              .getElementById("btn_assign_user")
              .addEventListener("click", async () => {
                const val = document
                  .getElementById("fld_assign_user")
                  .value.trim();
                if (!val)
                  return showToast("الرجاء إدخال البريد أو المعرف", "warning");
                // try assign by email first
                const resp = await fetch(
                  `/api/v1/admin/roles/${elements.submitBtn.dataset.id}/assign`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: val }),
                  },
                );
                const rr = await resp.json();
                if (rr.success) {
                  showToast("تم التعيين", "success");
                  loadData();
                  openModal("تعيين دور", "assign", {
                    id: elements.submitBtn.dataset.id,
                  });
                } else {
                  showToast(rr.message || "خطأ", "error");
                }
              });

            list.querySelectorAll(".btn-unassign").forEach((b) => {
              b.addEventListener("click", async (e) => {
                const uid = e.target.dataset.user;
                const resp = await fetch(
                  `/api/v1/admin/roles/${elements.submitBtn.dataset.id}/unassign`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ user_id: uid }),
                  },
                );
                const rr = await resp.json();
                if (rr.success) {
                  showToast("تم إلغاء التعيين", "success");
                  loadData();
                  openModal("تعيين دور", "assign", {
                    id: elements.submitBtn.dataset.id,
                  });
                } else {
                  showToast(rr.message || "خطأ", "error");
                }
              });
            });
          })
          .catch((e) => {
            container.innerText = e.message || String(e);
          });
      }
    } else {
      // generic fallback
      elements.modalBody.innerHTML = `<pre>${JSON.stringify(
        item,
        null,
        2,
      )}</pre>`;
    }

    // Workspaces specific UI
    if (state.config.model === "workspaces") {
      if (mode === "view") {
        elements.modalBody.innerHTML = `
          <div class="workspace-view">
            <p><strong>الاسم:</strong> ${item.name || "-"}</p>
            <p><strong>الوصف:</strong> ${item.description || "-"}</p>
            <p><strong>المالك:</strong> ${item.created_by || "-"}</p>
            <p><strong>نشط:</strong> ${item.is_active ? "نعم" : "لا"}</p>
          </div>
        `;
      } else if (mode === "edit" || mode === "add") {
        elements.modalBody.innerHTML = `
          <form id="adminForm" class="form-grid">
            <label for="fld_name">الاسم</label>
            <input type="text" id="fld_name" value="${item.name || ""}" />
            <label for="fld_description">الوصف</label>
            <textarea id="fld_description">${item.description || ""}</textarea>
            <label for="fld_access_mode">وضع الوصول</label>
            <select id="fld_access_mode">
              <option value="public" ${item.access_mode === "public" ? "selected" : ""}>عام</option>
              <option value="private" ${item.access_mode === "private" ? "selected" : ""}>خاص</option>
            </select>
            <label for="fld_password">كلمة مرور (اختياري)</label>
            <input type="text" id="fld_password" value="${item.password || ""}" />
            <label for="fld_is_active">نشط</label>
            <input type="checkbox" id="fld_is_active" ${item.is_active ? "checked" : ""} />
          </form>
        `;
      }
    }
  }

  function closeModalWindow() {
    if (!elements.modal) return;
    elements.modal.classList.remove("open");
    elements.modalBody.innerHTML = "";
    elements.submitBtn.dataset.mode = "";
    elements.submitBtn.dataset.id = "";
  }

  async function handleSubmit() {
    const mode = elements.submitBtn.dataset.mode;
    const id = elements.submitBtn.dataset.id;

    try {
      if (mode === "edit") {
        const payload = {
          email: document.getElementById("fld_email").value,
          name: document.getElementById("fld_name").value,
          phone: document.getElementById("fld_phone").value,
          role: document.getElementById("fld_role").value,
          is_super_admin: document.getElementById("fld_super").checked,
          banned_until:
            document.getElementById("fld_banned_until").value || null,
        };

        const resp = await fetch(`/api/v1/admin/users/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(payload),
        });
        const r = await resp.json();
        if (r.success) {
          showToast("تم التحديث", "success");
          loadData();
          closeModalWindow();
        } else {
          showToast(r.message || "خطأ", "error");
        }
      } else if (mode === "ban") {
        const until = document.getElementById("fld_until").value;
        const reason = document.getElementById("fld_reason").value;
        const resp = await fetch(`/api/v1/admin/users/${id}/ban`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ until, reason }),
        });
        const r = await resp.json();
        if (r.success) {
          showToast("تم الحظر", "success");
          loadData();
          closeModalWindow();
        } else {
          showToast(r.message || "خطأ", "error");
        }
      } else if (mode === "reset") {
        const password = document.getElementById("fld_password").value;
        const resp = await fetch(`/api/v1/admin/users/${id}/reset-password`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ password }),
        });
        const r = await resp.json();
        if (r.success) {
          showToast("تم إعادة تعيين كلمة المرور", "success");
          closeModalWindow();
        } else {
          showToast(r.message || "خطأ", "error");
        }
      } else if (
        state.config.model === "roles" &&
        (mode === "edit" || mode === "add")
      ) {
        const payload = {
          name: document.getElementById("fld_name").value,
          description: document.getElementById("fld_description").value,
          permissions: (document.getElementById("fld_permissions").value || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          is_active: !!document.getElementById("fld_active").checked,
        };

        const url =
          mode === "add" ? `/api/v1/admin/roles` : `/api/v1/admin/roles/${id}`;
        const method = mode === "add" ? "POST" : "PUT";

        const resp = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(payload),
        });
        const r = await resp.json();
        if (r.success) {
          showToast(mode === "add" ? "تم الإنشاء" : "تم التحديث", "success");
          loadData();
          closeModalWindow();
        } else {
          showToast(r.message || "خطأ", "error");
        }
      } else if (
        state.config.model === "workspaces" &&
        (mode === "add" || mode === "edit")
      ) {
        const payload = {
          name: document.getElementById("fld_name").value,
          description: document.getElementById("fld_description").value,
          access_mode: document.getElementById("fld_access_mode").value,
          password: document.getElementById("fld_password").value || null,
          is_active: !!document.getElementById("fld_is_active").checked,
        };

        const url =
          mode === "add"
            ? `/api/v1/admin/workspaces`
            : `/api/v1/admin/workspaces/${id}`;
        const method = mode === "add" ? "POST" : "PUT";

        const resp = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(payload),
        });
        const r = await resp.json();
        if (r.success) {
          showToast(mode === "add" ? "تم الإنشاء" : "تم التحديث", "success");
          loadData();
          closeModalWindow();
        } else {
          showToast(r.message || "خطأ", "error");
        }
      }
    } catch (error) {
      showToast(error.message || "خطأ", "error");
    }
  }

  // exposed helpers for special actions
  function openSessions(id) {
    openModal("جلسات المستخدم", "sessions", { id });
  }

  function openBan(id) {
    openModal("حظر المستخدم", "ban", { id });
  }

  function openReset(id) {
    openModal("إعادة تعيين كلمة المرور", "reset", { id });
  }

  function openAssign(id) {
    openModal("تعيين دور", "assign", { id });
  }

  // === API العامة ===
  return {
    init,
    editItem,
    deleteItem,
    viewItem: (id) => {
      const item = state.data.find((d) => (d.id || d._id) === id);
      if (item) {
        openModal("عرض التفاصيل", "view", item);
      }
    },
    sortTable: (column) => {
      if (state.sortColumn === column) {
        state.sortDirection = state.sortDirection === "asc" ? "desc" : "asc";
      } else {
        state.sortColumn = column;
        state.sortDirection = "asc";
      }
      loadData(1);
    },
    refreshTable: () => loadData(state.currentPage),
    changePage: (page) => loadData(page),
    exportData,
    endMeeting: async (roomId, reason = "Ended by admin") => {
      try {
        const token = getAuthToken();
        const res = await fetch(
          `/api/v1/admin/meetings/${encodeURIComponent(roomId)}/force-end`,
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              Authorization: token ? `Bearer ${token}` : undefined,
            },
            body: JSON.stringify({ reason }),
          },
        );

        if (!res.ok) {
          const txt = await res.text();
          throw new Error(txt || `HTTP ${res.status}`);
        }

        const json = await res.json();
        if (json && json.success) {
          showToast("تم إنهاء الاجتماع بنجاح", "success");
          // Refresh table and stats
          try {
            window.adminEngine.refreshTable();
            window.adminEngine.updateStats();
          } catch (e) {}
          return json.data;
        }

        throw new Error((json && json.message) || "Failed to end meeting");
      } catch (e) {
        showToast(`خطأ في إنهاء الاجتماع: ${e.message}`, "error");
        throw e;
      }
    },
    updateStats: () => {
      // Call page-level updateStats if present, otherwise no-op
      try {
        if (typeof window.updateStats === "function") {
          return window.updateStats();
        }
      } catch (e) {
        console.warn("updateStats wrapper failed:", e);
      }
      return Promise.resolve();
    },
    applyFilter: (filterName, value) => {
      state.activeFilters[filterName] = value;
      loadData(1);
    },
    clearFilters: () => {
      state.activeFilters = {};
      state.searchQuery = "";
      if (elements.searchInput) elements.searchInput.value = "";
      if (elements.statusFilter) elements.statusFilter.value = "";
      loadData(1);
    },
    getState: () => ({ ...state }),
    getSelectedItems: () => Array.from(state.selectedItems),
    openSessions,
    openBan,
    openReset,
    openAssign,
    openModal,
  };
})();

// جعل المحرك متاحاً عالمياً
window.adminEngine = AdminEngine;

// Export as ES module default for module consumers that import it
// (keeps backward compatibility with window.adminEngine global).
export default AdminEngine;
