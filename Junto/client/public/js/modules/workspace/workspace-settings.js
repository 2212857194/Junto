// workspace-settings.js
class WorkspaceSettings {
  constructor(workspaceId) {
    this.workspaceId = workspaceId;
    this.currentSection = "general";
    this.settings = {};
    this.members = [];
    this.pendingInvitations = [];
    this.isLoading = false;
    this.hasSettingsAccess = true; // set false if API returns 403
    this.hasInvitationsAccess = true;
  }

  async init() {
    try {
      this.isLoading = true;
      this.showLoading && this.showLoading();

      await Promise.allSettled([
        this.loadSettings(),
        this.loadMembers(),
        this.loadPendingInvitations(),
      ]);

      this.render();
      this.bindEvents();
      this.hideLoading && this.hideLoading();
    } catch (error) {
      console.error("WorkspaceSettings.init error", error);
      this.showError &&
        this.showError("فشل في تحميل الإعدادات. يرجى المحاولة مرة أخرى.");
    }
  }

  async loadSettings() {
    try {
      const res = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/settings`,
        {
          headers: { Authorization: `Bearer ${this.getAccessToken()}` },
        },
      );
      if (!res.ok) {
        if (res.status === 403) {
          this.hasSettingsAccess = false;
          return;
        }
        return;
      }
      const data = await res.json();
      this.settings = data.settings || {};
    } catch (e) {
      console.warn("loadSettings failed", e);
    }
  }

  async loadMembers() {
    try {
      const res = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/members`,
        {
          headers: { Authorization: `Bearer ${this.getAccessToken()}` },
        },
      );
      if (!res.ok) {
        if (res.status === 403) {
          this.members = [];
          return;
        }
        throw new Error("failed to load members");
      }
      const data = await res.json();
      this.members = data.members || [];
    } catch (e) {
      console.warn("loadMembers error", e);
      this.members = [];
    }
  }

  async loadPendingInvitations() {
    try {
      const res = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/invitations/pending`,
        {
          headers: { Authorization: `Bearer ${this.getAccessToken()}` },
        },
      );
      if (!res.ok) {
        if (res.status === 403) {
          this.hasInvitationsAccess = false;
          this.pendingInvitations = [];
          return;
        }
        return;
      }
      const data = await res.json();
      this.pendingInvitations = data.invitations || [];
    } catch (e) {
      console.warn("loadPendingInvitations error", e);
    }
  }

  render() {
    const container = document.getElementById("workspace-settings-container");
    if (!container) return;

    container.innerHTML = `
      <div class="settings-header">
        <h2>إعدادات مساحة العمل</h2>
        <p>إدارة إعدادات مساحة العمل الخاصة بك</p>
      </div>

      <div class="settings-layout">
        <div class="settings-sidebar">
          <ul class="settings-menu">
            <li class="settings-menu-item"><a href="#" class="settings-menu-link ${this.currentSection === "general" ? "active" : ""}" data-section="general">المعلومات الأساسية</a></li>
            <li class="settings-menu-item"><a href="#" class="settings-menu-link ${this.currentSection === "access" ? "active" : ""}" data-section="access">الخصوصية والوصول</a></li>
            <li class="settings-menu-item"><a href="#" class="settings-menu-link ${this.currentSection === "members" ? "active" : ""}" data-section="members">إدارة الأعضاء</a></li>
            <li class="settings-menu-item"><a href="#" class="settings-menu-link ${this.currentSection === "recording" ? "active" : ""}" data-section="recording">التسجيل والذكاء الاصطناعي</a></li>
            <li class="settings-menu-item"><a href="#" class="settings-menu-link ${this.currentSection === "files" ? "active" : ""}" data-section="files">إدارة الملفات</a></li>
            <li class="settings-menu-item"><a href="#" class="settings-menu-link ${this.currentSection === "danger" ? "active" : ""}" data-section="danger">منطقة الخطر</a></li>
          </ul>
        </div>

        <div class="settings-content">
          <div id="settings-alerts"></div>

          <div class="settings-section ${this.currentSection === "general" ? "active" : ""}" id="general-section">
            ${this.renderGeneralSection()}
          </div>

          <div class="settings-section ${this.currentSection === "access" ? "active" : ""}" id="access-section">
            ${this.renderAccessSection()}
          </div>

          <div class="settings-section ${this.currentSection === "members" ? "active" : ""}" id="members-section">
            ${this.renderMembersSection()}
          </div>

          <div class="settings-section ${this.currentSection === "recording" ? "active" : ""}" id="recording-section">
            ${this.renderRecordingSection()}
          </div>

          <div class="settings-section ${this.currentSection === "files" ? "active" : ""}" id="files-section">
            ${this.renderFilesSection()}
          </div>

          <div class="settings-section ${this.currentSection === "danger" ? "active" : ""}" id="danger-section">
            ${this.renderDangerSection()}
          </div>

          <div class="settings-actions" id="settings-actions">
            <button class="btn-save" id="save-settings" data-section="${this.currentSection}"><i class="fas fa-save"></i> حفظ التغييرات</button>
          </div>
        </div>
      </div>
    `;

    // After DOM is rendered, enhance member list to show avatars correctly
    this.postRenderMembers();

    // If user lacks access to settings, replace the section with an access denied message
    if (!this.hasSettingsAccess) {
      const settingsSection = document.getElementById("settings-section");
      if (settingsSection) {
        settingsSection.innerHTML = `
          <div class="access-denied">
            <i class="fas fa-lock"></i>
            <h4>غير مصرح بالوصول</h4>
            <p>يجب أن تكون مالك مساحة العمل للوصول لإعدادات هذه المساحة.</p>
          </div>
        `;
      }
      const actions = document.getElementById("settings-actions");
      if (actions) actions.style.display = "none";
    }
  }

  renderGeneralSection() {
    return `
      <div class="section-header">
        <h3>المعلومات الأساسية</h3>
      </div>
      <div class="settings-form">
        <div class="form-group">
          <label>اسم مساحة العمل</label>
          <input type="text" id="workspace-name" class="form-control" value="${this.settings.name || ""}" />
        </div>
        <div class="form-group">
          <label>الوصف</label>
          <textarea id="workspace-description" class="form-control">${this.settings.description || ""}</textarea>
        </div>
      </div>
    `;
  }

  renderAccessSection() {
    const isPasswordProtected =
      this.settings.access_mode === "password_protected";
    return `
      <div class="section-header"><h3>الخصوصية والوصول</h3></div>
      <div class="settings-form">
        <div class="form-group">
          <label>نوع الوصول</label>
          <select id="access-mode" class="form-control">
            <option value="private" ${this.settings.access_mode === "private" ? "selected" : ""}>خاص</option>
            <option value="password_protected" ${isPasswordProtected ? "selected" : ""}>محمي بكلمة مرور</option>
            <option value="public" ${this.settings.access_mode === "public" ? "selected" : ""}>عام</option>
          </select>
        </div>
        <div class="form-group">
          <label>رمز الانضمام</label>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="text" id="access-code" class="form-control" readonly value="${this.settings.access_code || ""}" />
            <button class="btn btn-secondary" id="regenerate-code-btn">تجديد الرمز</button>
          </div>
          <small class="text-muted">يمكنك تجديد رمز الدخول لمساحة العمل لإبطال الرموز السابقة.</small>
        </div>
      </div>
    `;
  }

  renderMembersSection() {
    const owner = this.members.find((m) => m.role === "owner");
    const admins = this.members.filter((m) => m.role === "admin");
    const regular = this.members.filter((m) => m.role === "member");
    const guests = this.members.filter((m) => m.role === "guest");

    return `
      <div class="section-header"><h3>إدارة الأعضاء</h3></div>
      <div class="settings-form">
        <div class="form-group">
          <label>دعوة أعضاء جدد</label>
          <div style="display:flex;gap:10px;"><input id="invite-email" placeholder="البريد الإلكتروني" /><select id="invite-role"><option value="member">عضو</option><option value="admin">مشرف</option><option value="guest">ضيف</option></select><button id="send-invite">إرسال</button></div>
        </div>

        <div class="members-list" id="members-list-container">
          ${this.renderMemberList("المالك", owner ? [owner] : [])}
          ${this.renderMemberList("المشرفون", admins)}
          ${this.renderMemberList("الأعضاء", regular)}
          ${this.renderMemberList("الضيوف", guests)}
        </div>

        ${this.pendingInvitations.length > 0 ? `<div class="form-group"><h4>الدعوات المعلقة</h4>${this.renderPendingInvitations()}</div>` : ""}
      </div>
    `;
  }

  renderMemberList(title, members) {
    if (!members || members.length === 0) return "";
    let html = `<div class="form-group"><h4 style="margin-bottom:15px;">${title} (${members.length})</h4>`;
    members.forEach((member) => {
      const user = member.user || {};
      const name =
        user.user_metadata?.name ||
        user.name ||
        user.full_name ||
        user.display_name ||
        member.display_name ||
        user.email ||
        "مستخدم";
      const email = user.email || "";
      const avatarUrl =
        user.user_metadata?.avatar_url ||
        user.avatar_url ||
        user.profile?.avatar_url ||
        member.avatar_url ||
        null;
      const initials = String(name || "")
        .split(" ")
        .map((p) => p[0])
        .filter(Boolean)
        .slice(0, 2)
        .join("")
        .toUpperCase();

      const avatarHtml = avatarUrl
        ? `<img class="member-avatar-img" src="${avatarUrl}" alt="${this.escapeHtml(name)}" onerror="this.style.display='none'"/>`
        : `<div class="member-avatar-initials">${this.escapeHtml(initials || "?")}</div>`;

      html += `
        <div class="member-item" data-user-id="${member.user_id}">
          <div class="member-avatar">${avatarHtml}</div>
          <div class="member-info"><div class="member-name">${this.escapeHtml(name)}</div><div class="member-email">${this.escapeHtml(email)}</div></div>
          <div class="member-role">${member.role === "owner" ? `<span class="role-badge role-owner">مالك</span>` : `<select class="role-select" data-user-id="${member.user_id}"><option value="admin" ${member.role === "admin" ? "selected" : ""}>مشرف</option><option value="member" ${member.role === "member" ? "selected" : ""}>عضو</option><option value="guest" ${member.role === "guest" ? "selected" : ""}>ضيف</option></select>`}</div>
          <div class="member-actions">${member.role !== "owner" ? `<button class="btn btn-danger btn-sm remove-member" data-user-id="${member.user_id}"><i class="fas fa-user-slash"></i></button>` : ""}</div>
        </div>
      `;
    });
    html += `</div>`;
    return html;
  }

  renderPendingInvitations() {
    return `
      <div>
        ${this.pendingInvitations
          .map(
            (inv) =>
              `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #eee;"><div><strong>${this.escapeHtml(inv.invited_email)}</strong> <small>${inv.role}</small></div><div><button class="cancel-invite" data-id="${inv.invitation_id}">إلغاء</button></div></div>`,
          )
          .join("")}
      </div>
    `;
  }

  renderRecordingSection() {
    return `
      <div class="section-header"><h3>التسجيل والذكاء الاصطناعي</h3></div>
      <div class="settings-form">
        <div class="form-group">
          <label>التسجيل التلقائي</label>
          <input type="checkbox" id="auto-recording" ${this.settings.auto_recording ? "checked" : ""} />
        </div>
        <div class="form-group">
          <label>الاحتفاظ بالتسجيلات (أيام)</label>
          <input type="number" id="retention-days" value="${this.settings.retention_days || 90}" />
        </div>
      </div>
    `;
  }

  renderFilesSection() {
    return `
      <div class="section-header"><h3>إدارة الملفات</h3></div>
      <div class="settings-form">
        <p>إعدادات تنظيم وأرشفة الملفات.</p>
      </div>
    `;
  }

  renderDangerSection() {
    return `
      <div class="section-header"><h3>منطقة الخطر</h3></div>
      <div class="settings-form">
        <p>أدوات الحذف والأرشفة (يتطلب تأكيد).</p>
        <div style="margin-top:12px;">
          <label>حذف مساحة العمل نهائياً</label>
          <p class="text-muted">لحذف جميع البيانات المرتبطة بهذه المساحة نهائياً، اكتب <code>DELETE ${this.workspaceId}</code> في الحقل ثم اضغط حذف.</p>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="text" id="permanent-delete-confirm" class="form-control" placeholder="اكتب: DELETE ${this.workspaceId}" />
            <button class="btn btn-danger" id="permanent-delete-btn">حذف نهائي</button>
          </div>
        </div>
      </div>
    `;
  }

  postRenderMembers() {
    // Ensure avatars and names are visible — in case server rendered placeholders
    const container = document.getElementById("members-list-container");
    if (!container) return;
    // Already rendered with correct data in renderMemberList; nothing else required.
  }

  bindEvents() {
    document.querySelectorAll(".settings-menu-link").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        const s = el.dataset.section;
        if (s) {
          this.currentSection = s;
          this.render();
          this.bindEvents();
        }
      });
    });

    document.querySelectorAll(".role-select").forEach((sel) => {
      sel.addEventListener("change", async (e) => {
        const userId = sel.dataset.userId;
        const newRole = sel.value;
        try {
          await fetch(
            `/api/v1/workspaces/${this.workspaceId}/members/${userId}`,
            {
              method: "PUT",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${this.getAccessToken()}`,
              },
              body: JSON.stringify({ role: newRole }),
            },
          );
        } catch (e) {
          console.warn("failed to change role", e);
        }
      });
    });

    document.querySelectorAll(".remove-member").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const userId = btn.dataset.userId;
        if (!confirm("هل أنت متأكد؟")) return;
        try {
          await fetch(
            `/api/v1/workspaces/${this.workspaceId}/members/${userId}`,
            {
              method: "DELETE",
              headers: { Authorization: `Bearer ${this.getAccessToken()}` },
            },
          );
          // reload members
          await this.loadMembers();
          this.render();
          this.bindEvents();
        } catch (e) {
          console.warn("failed to remove member", e);
        }
      });
    });

    document
      .getElementById("send-invite")
      ?.addEventListener("click", async () => {
        const email = document.getElementById("invite-email").value;
        const role = document.getElementById("invite-role").value;
        try {
          await fetch(`/api/v1/workspaces/${this.workspaceId}/members/invite`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${this.getAccessToken()}`,
            },
            body: JSON.stringify({ email, role }),
          });
          await this.loadPendingInvitations();
          this.render();
          this.bindEvents();
        } catch (e) {
          console.warn("invite failed", e);
        }
      });

    // Regenerate access code
    document
      .getElementById("regenerate-code-btn")
      ?.addEventListener("click", async () => {
        if (
          !confirm(
            "هل أنت متأكد من تجديد رمز الانضمام؟ سيتم إبطال الرموز القديمة.",
          )
        )
          return;
        try {
          const res = await fetch(
            `/api/v1/workspaces/${this.workspaceId}/regenerate-code`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${this.getAccessToken()}`,
                "Content-Type": "application/json",
              },
            },
          );
          if (!res.ok) throw new Error("Failed to regenerate code");
          const data = await res.json();
          this.settings.access_code = data.access_code || data.code || "";
          // update UI
          const input = document.getElementById("access-code");
          if (input) input.value = this.settings.access_code;
          alert("تم تجديد رمز الانضمام بنجاح.");
        } catch (e) {
          console.error("regenerate code failed", e);
          alert("فشل في تجديد الرمز.");
        }
      });

    // Save settings
    document
      .getElementById("save-settings")
      ?.addEventListener("click", async (e) => {
        try {
          const btn = e.currentTarget;
          btn.disabled = true;
          btn.textContent = "جاري الحفظ...";

          const payload = {};
          const nameEl = document.getElementById("workspace-name");
          const descEl = document.getElementById("workspace-description");
          const accessEl = document.getElementById("access-mode");
          const autoRec = document.getElementById("auto-recording");
          const retentionEl = document.getElementById("retention-days");

          if (nameEl) payload.name = nameEl.value;
          if (descEl) payload.description = descEl.value;
          if (accessEl) payload.access_mode = accessEl.value;
          if (autoRec) payload.auto_recording = !!autoRec.checked;
          if (retentionEl)
            payload.retention_days =
              parseInt(retentionEl.value || "0", 10) || undefined;

          const res = await fetch(`/api/v1/workspaces/${this.workspaceId}`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${this.getAccessToken()}`,
            },
            body: JSON.stringify(payload),
          });

          if (!res.ok) {
            const text = await res.text();
            throw new Error(text || "Failed to save settings");
          }

          alert("تم حفظ الإعدادات بنجاح.");
          // Reload settings from server to reflect any normalization
          await this.loadSettings();
          this.render();
          this.bindEvents();
        } catch (err) {
          console.error("save settings failed", err);
          alert("فشل في حفظ الإعدادات. تحقق من الصلاحيات أو حاول لاحقاً.");
        } finally {
          const btn = document.getElementById("save-settings");
          if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-save"></i> حفظ التغييرات';
          }
        }
      });

    // Permanent delete handler
    document
      .getElementById("permanent-delete-btn")
      ?.addEventListener("click", async () => {
        const input = document.getElementById("permanent-delete-confirm");
        if (!input) return;
        const v = (input.value || "").trim();
        const expected = `DELETE ${this.workspaceId}`;
        if (v !== expected) {
          alert("نص التأكيد غير مطابق. اكتب بالضبط: " + expected);
          return;
        }
        if (
          !confirm(
            "هذا الإجراء سيحذف جميع بيانات المساحة نهائياً ولا يمكن التراجع عنه. هل تريد المتابعة؟",
          )
        )
          return;
        try {
          const res = await fetch(
            `/api/v1/workspaces/${this.workspaceId}/purge`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${this.getAccessToken()}`,
              },
              body: JSON.stringify({ confirm: v }),
            },
          );
          if (!res.ok) {
            const body = await res.text();
            throw new Error(body || "Failed to permanently delete workspace");
          }
          alert("تم حذف مساحة العمل نهائياً.");
          // redirect to dashboard
          window.location.href = "/dashboard";
        } catch (e) {
          console.error("permanent delete failed", e);
          alert("فشل في حذف مساحة العمل. تحقق من الصلاحيات أو حاول لاحقاً.");
        }
      });
  }

  escapeHtml(text) {
    if (!text) return "";
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  getAccessToken() {
    return localStorage.getItem("access_token") || "";
  }
}

export default WorkspaceSettings;
