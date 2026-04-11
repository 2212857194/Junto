class WorkspaceManager {
  constructor() {
    this.workspaces = [];
    this.currentStep = 1;
    this.totalSteps = 3;
  }

  async init() {
    await this.loadWorkspaces();
    this.setupEventListeners();
    this.setupJoinCodeListener();
  }

  displayWorkspaces(containerId, workspaces) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = "";

    if (!workspaces || workspaces.length === 0) {
      const emptyMsg =
        containerId === "ownedWorkspaces"
          ? "You haven't created any workspaces yet."
          : "You haven't joined any workspaces yet.";

      container.innerHTML = `
      <div class="empty-category">
        <p>${emptyMsg}</p>
      </div>
    `;
      return;
    }

    workspaces.forEach((workspace) => {
      const workspaceCard = this.createWorkspaceCard(workspace);
      container.appendChild(workspaceCard);
    });
  }

  createWorkspaceCard(workspace) {
    const card = document.createElement("div");
    card.className = "workspace-card";
    card.setAttribute("data-workspace-id", workspace.workspace_id);

    card.innerHTML = `
      <div class="workspace-card-header">
        <div class="workspace-avatar" style="background-color: ${
          workspace.color || "#ea9836"
        };">
          ${
            workspace.image_url
              ? `<img src="${workspace.image_url}" alt="${workspace.name}">`
              : `<span>${workspace.name.charAt(0).toUpperCase()}</span>`
          }
        </div>
        <div class="workspace-info">
          <h3 class="workspace-name">${workspace.name}</h3>
          <p class="workspace-description">${
            workspace.description || "No description"
          }</p>
        </div>
      </div>
      <div class="workspace-stats">
        <div class="stat">
          <span class="stat-value">${workspace.total_members || 0}</span>
          <span class="stat-label">Members</span>
        </div>
        <div class="stat">
          <span class="stat-value">${
            workspace.upcoming_meetings_count || 0
          }</span>
          <span class="stat-label">Upcoming</span>
        </div>
      </div>
      <div class="workspace-actions">
        <button class="btn btn-sm btn-primary" onclick="workspaceManager.openWorkspace('${
          workspace.workspace_id
        }')">
          Open
        </button>
        ${
          workspace.created_by === this.getCurrentUserId()
            ? `<button class="btn btn-sm btn-secondary" onclick="workspaceManager.editWorkspace('${workspace.workspace_id}')">
                Settings
              </button>`
            : ""
        }
      </div>
    `;

    return card;
  }

  showNotification(message, type = "info") {
    // يمكن استبدال هذا بتنفيذ إشعارات أفضل
    const notification = document.createElement("div");
    notification.className = `notification notification-${type}`;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 20px;
      background: ${
        type === "error"
          ? "#f44336"
          : type === "success"
            ? "#4CAF50"
            : "#2196F3"
      };
      color: white;
      border-radius: 4px;
      z-index: 1000;
      box-shadow: 0 2px 10px rgba(0,0,0,0.2);
    `;
    notification.textContent = message;

    document.body.appendChild(notification);

    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 5000);
  }

  // دالة مساعدة للتحقق من نوع الاستجابة
  async loadWorkspaces() {
    try {
      const response = await fetch("/api/v1/workspaces", {
        method: "GET",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        throw new Error("Failed to fetch workspaces");
      }

      const result = await this.parseJsonSafe(response);

      if (result && result.__raw) {
        // server returned non-JSON (likely HTML redirect/login). Surface a helpful error.
        console.error(
          "Non-JSON response when loading workspaces:",
          result.__raw,
        );
        throw new Error("Invalid server response (expected JSON)");
      }

      // ✅ التحسين: التعامل مع الهيكل الجديد والقديم للبيانات
      let ownedWorkspaces = [];
      let joinedWorkspaces = [];

      if (result.workspaces && result.workspaces.owned) {
        // الهيكل الجديد
        ownedWorkspaces = result.workspaces.owned;
        joinedWorkspaces = result.workspaces.joined;
      } else if (Array.isArray(result.workspaces)) {
        // الهيكل القديم - تصفية يدوي
        ownedWorkspaces = result.workspaces.filter(
          (ws) => ws.created_by === this.getCurrentUserId(),
        );
        joinedWorkspaces = result.workspaces.filter(
          (ws) => ws.created_by !== this.getCurrentUserId(),
        );
      } else if (Array.isArray(result)) {
        // إذا كانت البيانات مصفوفة مباشرة
        ownedWorkspaces = result.filter(
          (ws) => ws.created_by === this.getCurrentUserId(),
        );
        joinedWorkspaces = result.filter(
          (ws) => ws.created_by !== this.getCurrentUserId(),
        );
      }

      this.displayWorkspaces("ownedWorkspaces", ownedWorkspaces);
      this.displayWorkspaces("memberWorkspaces", joinedWorkspaces);
      this.toggleEmptyState(ownedWorkspaces, joinedWorkspaces);
    } catch (error) {
      console.error("Error loading workspaces:", error);
      this.showNotification("Failed to load workspaces", "error");
    }
  }

  toggleEmptyState(ownedWorkspaces, joinedWorkspaces) {
    const emptyState = document.getElementById("emptyState");
    const hasOwned = ownedWorkspaces && ownedWorkspaces.length > 0;
    const hasJoined = joinedWorkspaces && joinedWorkspaces.length > 0;

    if (!hasOwned && !hasJoined) {
      emptyState.style.display = "block";
    } else {
      emptyState.style.display = "none";
    }
  }

  async checkWorkspaceType(joinCode) {
    try {
      const normalizedCode = joinCode.toUpperCase().trim();
      console.log(`🔍 التحقق من نوع المساحة: ${normalizedCode}`);

      const response = await fetch(
        `/api/v1/workspaces/check-type/${normalizedCode}`,
        { credentials: "include" },
      );

      if (response.ok) {
        const data = await this.parseJsonSafe(response);
        if (data && data.__raw) {
          console.error(
            "Non-JSON response when checking workspace type:",
            data.__raw,
          );
          throw new Error("Invalid server response (expected JSON)");
        }
        console.log(`✅ استجابة التحقق:`, data);

        const passwordField = document.getElementById("passwordFieldJoin");

        if (data.access_mode === "password_protected") {
          passwordField.style.display = "block";
          const passwordInput = document.getElementById(
            "workspacePasswordJoin",
          );
          if (passwordInput) {
            passwordInput.required = true;
          }
        } else {
          passwordField.style.display = "none";
          const passwordInput = document.getElementById(
            "workspacePasswordJoin",
          );
          if (passwordInput) {
            passwordInput.required = false;
          }
        }
      } else {
        console.log(`❌ فشل التحقق: ${response.status}`);
        const passwordField = document.getElementById("passwordFieldJoin");
        if (passwordField) {
          passwordField.style.display = "none";
        }
      }
    } catch (error) {
      console.error("❌ Error checking workspace type:", error);
      const passwordField = document.getElementById("passwordFieldJoin");
      if (passwordField) {
        passwordField.style.display = "none";
      }
    }
  }

  renderWorkspaces() {
    const ownedContainer = document.getElementById("ownedWorkspaces");
    const memberContainer = document.getElementById("memberWorkspaces");
    const emptyState = document.getElementById("emptyState");

    // ✅ التصحيح: استخدام created_by بدلاً من user_id للمقارنة
    const ownedWorkspaces = this.workspaces.filter(
      (ws) => ws.created_by === this.getCurrentUserId(),
    );

    const memberWorkspaces = this.workspaces.filter(
      (ws) => ws.created_by !== this.getCurrentUserId(),
    );

    if (this.workspaces.length === 0) {
      emptyState.style.display = "block";
      ownedContainer.style.display = "none";
      memberContainer.style.display = "none";
      return;
    }

    emptyState.style.display = "none";

    ownedContainer.innerHTML = this.generateWorkspaceCards(ownedWorkspaces);
    memberContainer.innerHTML = this.generateWorkspaceCards(memberWorkspaces);

    this.bindWorkspaceCardEvents();
  }

  renderWorkspaceCards(workspaces, container) {
    if (workspaces.length === 0) {
      container.style.display = "none";
      return;
    }

    container.style.display = "block";
    container.innerHTML = this.generateWorkspaceCards(workspaces);
  }

  generateWorkspaceCards(workspaces) {
    return workspaces
      .map(
        (workspace) => `
            <div class="workspace-card" data-workspace-id="${
              workspace.workspace_id
            }">
                <div class="workspace-card-header">
                    <div class="workspace-avatar" style="background-color: ${
                      workspace.color || "#ea9836"
                    };">
                        ${
                          workspace.image_url
                            ? `<img src="${workspace.image_url}" alt="${workspace.name}">`
                            : `<span>${workspace.name
                                .charAt(0)
                                .toUpperCase()}</span>`
                        }
                    </div>
                    <div class="workspace-info">
                        <h3 class="workspace-name">${workspace.name}</h3>
                        <p class="workspace-description">${
                          workspace.description || "No description"
                        }</p>
                    </div>
                </div>
                <div class="workspace-stats">
                    <div class="stat">
                        <span class="stat-value">${
                          workspace.total_members
                        }</span>
                        <span class="stat-label">Members</span>
                    </div>
                    <div class="stat">
                        <span class="stat-value">${
                          workspace.upcoming_meetings_count
                        }</span>
                        <span class="stat-label">Upcoming</span>
                    </div>
                </div>
                <div class="workspace-actions">
                    <button class="btn btn-sm btn-primary" onclick="workspaceManager.openWorkspace('${
                      workspace.workspace_id
                    }')">
                        Open
                    </button>
                    ${
                      workspace.created_by === this.getCurrentUserId()
                        ? `<button class="btn btn-sm btn-secondary" onclick="workspaceManager.editWorkspace('${workspace.workspace_id}')">
                            Settings
                        </button>`
                        : ""
                    }
                </div>
            </div>
        `,
      )
      .join("");
  }

  // دالة معالجة النقر على بطاقة مساحة العمل
  handleWorkspaceClick(event) {
    // التأكد من الحصول على بطاقة مساحة العمل
    const card = event.target.closest(".workspace-card");
    if (!card) return;

    const workspaceId = card.dataset.workspaceId;

    if (workspaceId) {
      // المسار الجديد الذي أضفناه في frontend-routes.js
      const url = `/user-dashboard/workspace/${workspaceId}`;
      const componentName = "workspace-dashboard";

      if (window.loadContent) {
        // استخدام التوجيه من جهة العميل (AJAX) لتحميل لوحة تحكم مساحة العمل
        window.loadContent(url, componentName);
      } else {
        // التوجيه الكامل كخيار احتياطي
        window.location.href = url;
      }
    }
  }

  // ربط أحداث النقر على بطاقات مساحات العمل
  bindWorkspaceCardEvents() {
    document.querySelectorAll(".workspace-card").forEach((card) => {
      card.addEventListener("click", this.handleWorkspaceClick.bind(this));
    });
  }

  async createWorkspace(formData) {
    try {
      // build headers conditionally so we don't send an empty Authorization
      const headers = { "Content-Type": "application/json" };
      const token = this.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch("/api/v1/workspaces", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        // Handle insufficient account level
        if (response.status === 403) {
          let err = null;
          try {
            err = await this.parseJsonSafe(response);
          } catch (e) {
            err = null;
          }
          if (
            err &&
            !err.__raw &&
            err.error === "email_verification_required"
          ) {
            // store pending data so user can retry after verification
            this.pendingWorkspaceData = formData;
            this.openVerificationModal();
            return null;
          }
        }
        // If server returned HTML (e.g., login page) the parseJsonSafe will be handled below.
        throw new Error("Failed to create workspace");
      }
      const data = await this.parseJsonSafe(response);
      if (data && data.__raw) {
        // server returned HTML (likely unauthenticated redirect). Inform user and redirect to login.
        console.error(
          "createWorkspace: server returned non-JSON:",
          data.__raw.slice(0, 512),
        );
        this.showError("Authentication required — redirecting to login...");
        setTimeout(() => {
          // attempt to send user to the auth page; fallback to reload which may trigger server redirect
          if (window.location.pathname !== "/auth/login") {
            window.location.href = "/auth/login";
          } else {
            window.location.reload();
          }
        }, 900);
        return null;
      }
      this.showSuccess("Workspace created successfully");
      this.closeModal();
      await this.loadWorkspaces();
      return data.workspace;
    } catch (error) {
      console.error("Error creating workspace:", error);
      this.showError(error.message || "Failed to create workspace");
    }
  }

  openWorkspace(workspaceId) {
    // استخدام التحميل الديناميكي بدلاً من التوجيه الكامل
    const url = `/user-dashboard/workspace/${workspaceId}`;
    const componentName = "workspace-dashboard";

    if (window.loadContent) {
      window.loadContent(url, componentName);
    } else {
      window.location.href = url;
    }
  }

  setupEventListeners() {
    // helper for verification modal
    this.pendingWorkspaceData = null;

    this.openVerificationModal = function () {
      const modal = document.getElementById("verificationModal");
      if (!modal) return;
      modal.style.display = "block";
      const status = document.getElementById("verificationStatus");
      if (status) status.innerText = "";
    }.bind(this);

    this.closeVerificationModal = function () {
      const modal = document.getElementById("verificationModal");
      if (!modal) return;
      modal.style.display = "none";
      const status = document.getElementById("verificationStatus");
      if (status) status.innerText = "";
    }.bind(this);

    // Create workspace modal
    document
      .getElementById("createWorkspaceBtn")
      ?.addEventListener("click", () => {
        this.openCreateModal();
      });

    document
      .getElementById("createFirstWorkspaceBtn")
      ?.addEventListener("click", () => {
        this.openCreateModal();
      });

    // Form steps
    document.getElementById("nextStepBtn")?.addEventListener("click", () => {
      this.nextStep();
    });

    document.getElementById("prevStepBtn")?.addEventListener("click", () => {
      this.prevStep();
    });

    const privacyElements = [];
    document
      .querySelectorAll('input[name="privacy_setting"]')
      .forEach((el) => privacyElements.push(el));
    const privacySelect = document.getElementById("privacySetting");
    if (privacySelect) privacyElements.push(privacySelect);

    privacyElements.forEach((el) => {
      el.addEventListener("change", (e) => {
        const value =
          e.target.value || e.target.options?.[e.target.selectedIndex]?.value;
        this.togglePasswordField(value);
      });
    });

    // Form submission
    document
      .getElementById("createWorkspaceForm")
      ?.addEventListener("submit", (e) => {
        e.preventDefault();
        this.submitForm();
      });

    // Verification modal listeners
    const sendVerificationBtn = document.getElementById("sendVerificationBtn");
    const verifiedRetryBtn = document.getElementById("verifiedRetryBtn");
    const closeVerificationModal = document.getElementById(
      "closeVerificationModal",
    );

    if (sendVerificationBtn) {
      sendVerificationBtn.addEventListener("click", async () => {
        await this.sendVerificationEmail();
      });
    }

    if (verifiedRetryBtn) {
      verifiedRetryBtn.addEventListener("click", async () => {
        // allow user to retry after they believe they verified their email
        if (this.pendingWorkspaceData) {
          this.closeVerificationModal();
          await this.createWorkspace(this.pendingWorkspaceData);
          this.pendingWorkspaceData = null;
        }
      });
    }

    if (closeVerificationModal) {
      closeVerificationModal.addEventListener("click", () => {
        this.closeVerificationModal();
      });
    }

    // expose a method to send verification email
    this.sendVerificationEmail = async function () {
      const statusEl = document.getElementById("verificationStatus");
      const sendBtn = document.getElementById("sendVerificationBtn");
      if (statusEl) statusEl.innerText = "Sending verification email...";
      if (sendBtn) sendBtn.disabled = true;

      try {
        const response = await fetch("/api/v1/auth/issue-verification", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          body: JSON.stringify({}),
        });

        const data = await this.parseJsonSafe(response);
        if (!response.ok || !data || data.__raw || !data.success) {
          if (statusEl)
            statusEl.innerText =
              (data && !data.__raw && data.error) ||
              "Failed to send verification email.";
          return false;
        }

        if (statusEl)
          statusEl.innerText =
            "Verification email sent. Please check your inbox (expires in 15 minutes).";

        // temporary cooldown on send button
        if (sendBtn) {
          let cooldown = 60; // seconds
          const originalText = sendBtn.innerText;
          sendBtn.disabled = true;
          const interval = setInterval(() => {
            cooldown -= 1;
            sendBtn.innerText = `Send again (${cooldown}s)`;
            if (cooldown <= 0) {
              clearInterval(interval);
              sendBtn.disabled = false;
              sendBtn.innerText = originalText;
            }
          }, 1000);
        }

        return true;
      } catch (err) {
        console.error("Error sending verification email:", err);
        if (statusEl) statusEl.innerText = "Failed to send verification email.";
        if (sendBtn) sendBtn.disabled = false;
        return false;
      }
    }.bind(this);

    // Modal close
    document.querySelector(".close-btn")?.addEventListener("click", () => {
      this.closeCreateModal();
    });

    // 💡 المستمعات الجديدة لوظيفة الانضمام
    const joinBtn = document.getElementById("joinWorkspaceBtn");
    const joinModal = document.getElementById("joinWorkspaceModal");
    const closeJoinModal = document.getElementById("closeJoinModal");
    const joinForm = document.getElementById("joinWorkspaceForm");

    if (joinBtn) {
      joinBtn.addEventListener("click", () => this.openModal(joinModal));
    }

    // quick links inside empty state
    const createWorkspaceLink = document.getElementById("createWorkspaceLink");
    const joinWorkspaceLink = document.getElementById("joinWorkspaceLink");

    if (createWorkspaceLink)
      createWorkspaceLink.addEventListener("click", () =>
        this.openCreateModal(),
      );
    if (joinWorkspaceLink)
      joinWorkspaceLink.addEventListener("click", () =>
        this.openModal(joinModal),
      );

    if (closeJoinModal) {
      closeJoinModal.addEventListener("click", () =>
        this.closeModal(joinModal),
      );
    }

    if (joinForm) {
      joinForm.addEventListener("submit", (e) => {
        e.preventDefault();
        this.handleJoinWorkspace(joinForm);
      });
    }

    // الاستماع للنقر على بطاقات مساحات العمل (يتم ربطها ديناميكياً في bindWorkspaceCardEvents)
  }

  async handleJoinWorkspace(form) {
    const joinCode = form.elements.joinCode.value.trim();

    // Clear pending verification data when performing other actions
    this.pendingWorkspaceData = null;

    // If the server responds with an email verification requirement, show the modal
    const joinEndpointOriginal = async (endpoint, body) => {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        if (response.status === 403) {
          let err = null;
          try {
            err = await this.parseJsonSafe(response);
          } catch (e) {
            err = null;
          }
          if (
            err &&
            !err.__raw &&
            err.error === "email_verification_required"
          ) {
            // For join actions, we don't store pending workspace data; just prompt verification
            this.openVerificationModal();
            return null;
          }
        }
        throw new Error("Join failed");
      }

      return await this.parseJsonSafe(response);
    };

    let endpoint = "";
    let body = {};
    const password = form.elements.password ? form.elements.password.value : "";
    const joinModal = document.getElementById("joinWorkspaceModal");

    if (!joinCode) {
      this.showNotification(
        "Please enter a join code or invitation link.",
        "error",
      );
      return;
    }

    // ✅ التحسين: دعم multiple formats
    if (joinCode.includes("/workspace/invite/")) {
      const token = joinCode.split("/").pop();
      endpoint = "/api/v1/workspaces/join/invite";
      body = { token };
    } else if (joinCode.match(/^[A-Z0-9]{6}$/i)) {
      // رمز مكون من 6 أحرف/أرقام
      endpoint = "/api/v1/workspaces/join/code";
      body = {
        joinCode: joinCode.toUpperCase(),
        ...(password && { password }), // إضافة كلمة المرور إذا كانت موجودة
      };
    } else {
      this.showNotification(
        "Invalid format. Use 6-character code or invitation link.",
        "error",
      );
      return;
    }

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
        body: JSON.stringify(body),
      });

      const data = await this.parseJsonSafe(response);

      if (!response.ok) {
        const message =
          data && !data.__raw && data.error
            ? data.error
            : `Failed to join workspace (status ${response.status})`;
        throw new Error(message);
      }

      this.showNotification("Successfully joined the workspace!", "success");
      this.closeModal(joinModal);
      form.reset(); // إعادة تعيين النموذج
      await this.loadWorkspaces();
    } catch (error) {
      console.error("Error joining workspace:", error);
      this.showNotification(
        error.message || "An unexpected error occurred during join.",
        "error",
      );
    }
  }

  // في workspace-manager.js داخل الكلاس
  setupJoinCodeListener() {
    const joinCodeInput = document.getElementById("joinCode");
    if (joinCodeInput) {
      joinCodeInput.addEventListener("input", (e) => {
        const code = e.target.value.trim();
        if (code.match(/^[A-Z0-9]{6}$/i)) {
          this.checkWorkspaceType(code);
        } else {
          // إخفاء حقل كلمة المرور إذا لم يكن الرمز صالحاً
          const passwordField = document.getElementById("passwordFieldJoin");
          if (passwordField) {
            passwordField.style.display = "none";
          }
        }
      });
    }
  }

  // 💡 الدوال المساعدة الجديدة لفتح وإغلاق النماذج
  openModal(modalElement) {
    if (modalElement) {
      modalElement.style.display = "block";
    }
  }

  closeModal(modalElement) {
    if (modalElement) {
      modalElement.style.display = "none";
    }
  }

  getClientUrl() {
    // يمكن استبدال هذا بالحصول على الرابط من متغير بيئي أو من إعدادات التطبيق
    return window.location.origin || "http://localhost:3000";
  }

  // Attempt to parse JSON safely; if response is HTML or plain text, return an object
  // with __raw property so callers can handle non-JSON responses (e.g. auth redirects)
  async parseJsonSafe(response) {
    if (!response) return null;
    const contentType = response.headers?.get
      ? response.headers.get("content-type") || ""
      : "";

    // If server didn't send JSON, capture text and return it under __raw
    if (!contentType.includes("application/json")) {
      const text = await response.text();
      return { __raw: text, __status: response.status, __ok: response.ok };
    }

    try {
      return await response.json();
    } catch (e) {
      // parsing failed despite content-type header; fallback to raw text
      try {
        const text = await response.text();
        return { __raw: text, __status: response.status, __ok: response.ok };
      } catch (e2) {
        return null;
      }
    }
  }

  openCreateModal() {
    const modal = document.getElementById("createWorkspaceModal");
    this.openModal(modal);
    this.resetForm();
  }

  closeCreateModal() {
    // ✅ تغيير الاسم لتجنب التعارض
    const modal = document.getElementById("createWorkspaceModal");
    this.closeModal(modal);
    this.resetForm();
  }

  resetForm() {
    this.currentStep = 1;
    this.updateFormSteps();
    document.getElementById("createWorkspaceForm").reset();
    this.togglePasswordField("public");
  }

  nextStep() {
    if (this.currentStep < this.totalSteps) {
      this.currentStep++;
      this.updateFormSteps();
    }
  }

  prevStep() {
    if (this.currentStep > 1) {
      this.currentStep--;
      this.updateFormSteps();
    }
  }

  updateFormSteps() {
    // 💡 يمكن استخدام محدد .form-step[id^="step"]
    const allSteps = document.querySelectorAll(".form-step");

    // Hide all steps
    allSteps.forEach((step) => {
      step.classList.remove("active");
      step.style.display = "none"; // إخفاء العرض أيضاً للتأكد
    });

    // Show current step
    const currentStepElement = document.getElementById(
      `step${this.currentStep}`,
    ); // ✅ التحديث لاستخدام ID

    if (currentStepElement) {
      // 💡 تحقق من وجود العنصر قبل الوصول إلى خصائصه
      currentStepElement.classList.add("active");
      currentStepElement.style.display = "block"; // إظهار الخطوة الحالية
    } else {
      // يمكن وضع تسجيل للخطأ هنا لمعرفة إذا كان رقم الخطوة غير صالح
      console.error(`Step element step${this.currentStep} not found.`);
      return; // الخروج من الدالة لمنع الخطأ
    }

    // Update buttons
    const prevBtn = document.getElementById("prevStepBtn");
    const nextBtn = document.getElementById("nextStepBtn");
    const submitBtn = document.getElementById("submitBtn");
    // Safely update button visibility if elements exist
    if (this.currentStep === 1) {
      if (prevBtn) prevBtn.style.display = "none";
      if (nextBtn) nextBtn.style.display = "block";
      if (submitBtn) submitBtn.style.display = "none";
    } else if (this.currentStep === this.totalSteps) {
      if (prevBtn) prevBtn.style.display = "block";
      if (nextBtn) nextBtn.style.display = "none";
      if (submitBtn) submitBtn.style.display = "block";
    } else {
      if (prevBtn) prevBtn.style.display = "block";
      if (nextBtn) nextBtn.style.display = "block";
      if (submitBtn) submitBtn.style.display = "none";
    }
  }

  togglePasswordField(privacySetting) {
    const passwordField = document.getElementById("passwordField");
    // Guard against missing element (modal not mounted or different template)
    if (!passwordField) {
      // No password field in the current DOM—nothing to toggle.
      return;
    }

    if (privacySetting === "password_protected") {
      passwordField.style.display = "block";
    } else {
      passwordField.style.display = "none";
    }
  }

  async submitForm() {
    // Prevent double submits by short-circuiting if a create is in progress
    if (this._creatingWorkspace) return;
    this._creatingWorkspace = true;

    const submitBtn = document.getElementById("submitBtn");
    let originalText = null;
    if (submitBtn) {
      originalText = submitBtn.innerText;
      submitBtn.disabled = true;
      submitBtn.innerText = "Creating...";
    }

    try {
      const formData = new FormData(
        document.getElementById("createWorkspaceForm"),
      );
      const data = Object.fromEntries(formData.entries());

      await this.createWorkspace(data);
    } finally {
      this._creatingWorkspace = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerText = originalText || "Create";
      }
    }
  }

  getAccessToken() {
    return localStorage.getItem("access_token") || "";
  }

  getCurrentUserId() {
    return document.body.dataset.userId || "";
  }

  showSuccess(message) {
    // يمكن استخدام مكتبة الإشعارات هنا
    alert(message);
  }

  showError(message) {
    alert(message);
  }

  // Cleanup method to remove listeners and DOM bindings
  destroy() {
    console.log("🧹 WorkspaceManager: destroy() called");
    try {
      // Remove or replace elements to strip attached listeners
      const idsToReplace = [
        "createWorkspaceBtn",
        "createFirstWorkspaceBtn",
        "nextStepBtn",
        "prevStepBtn",
        "joinWorkspaceBtn",
        "createWorkspaceForm",
        "joinWorkspaceForm",
        "sendVerificationBtn",
        "verifiedRetryBtn",
        "closeVerificationModal",
        "closeJoinModal",
        "createWorkspaceLink",
        "joinWorkspaceLink",
        "joinCode",
      ];

      idsToReplace.forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.parentNode) {
          const clone = el.cloneNode(true);
          el.parentNode.replaceChild(clone, el);
          console.log(
            `🧹 WorkspaceManager: replaced ${id} to remove listeners`,
          );
        }
      });

      // Remove global close buttons listeners
      document.querySelectorAll(".close-btn").forEach((btn) => {
        const clone = btn.cloneNode(true);
        btn.parentNode.replaceChild(clone, btn);
      });

      // Clear workspace containers
      const owned = document.getElementById("ownedWorkspaces");
      if (owned) owned.innerHTML = "";
      const member = document.getElementById("memberWorkspaces");
      if (member) member.innerHTML = "";

      // Clear modal elements
      const createModal = document.getElementById("createWorkspaceModal");
      if (createModal) createModal.style.display = "none";
      const joinModal = document.getElementById("joinWorkspaceModal");
      if (joinModal) joinModal.style.display = "none";

      // Nullify runtime helpers
      this.pendingWorkspaceData = null;
      this.sendVerificationEmail = null;
      this.openVerificationModal = null;
      this.closeVerificationModal = null;
      this.workspaces = [];

      console.log("✅ WorkspaceManager: destroy completed");
    } catch (e) {
      console.warn("⚠️ WorkspaceManager: destroy error", e);
    }
  }
}

const workspaceManager = new WorkspaceManager();
// expose to window to allow other modules/pages to interact
if (typeof window !== "undefined") window.workspaceManager = workspaceManager;

// Expose helper for other modules to trigger verification modal when they receive a 403
window.requestEmailVerification = async function () {
  try {
    if (
      workspaceManager &&
      typeof workspaceManager.openVerificationModal === "function"
    ) {
      workspaceManager.openVerificationModal();
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
};

// Expose helper to send verification programmatically
window.sendEmailVerification = async function () {
  if (
    workspaceManager &&
    typeof workspaceManager.sendVerificationEmail === "function"
  ) {
    return await workspaceManager.sendVerificationEmail();
  }
  return false;
};
