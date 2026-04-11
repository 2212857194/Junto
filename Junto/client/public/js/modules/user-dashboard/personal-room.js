import {
  showSuccess,
  showError,
} from "/js/components/ui/toast-notifications.mjs";
import { openModal } from "/js/components/ui/modal.mjs";
import { t } from "../helpers.js";

class PersonalRoomManager {
  constructor() {
    this.roomData = null;
    this.currentRealtimeChannel = null;
    this.participantMap = new Map();
    this.baseUrl = window.location.origin;
    this.updateTimeout = null;
    // Keep a registry of DOM event listeners we attach so we can remove them on destroy
    this._boundHandlers = [];
    // Track per-setting pending updates to avoid duplicate requests
    this._pendingSettingUpdates = new Map();
    // Flags to avoid duplicate init/destroy races
    this._creating = true;
    this._initialized = false;
    this.init();
  }

  async init() {
    try {
      await this.loadRoomData();
      this.setupEventListeners();
      this.setupRealtimeUpdates();
      // Mark initialized after successful setup
      this._creating = false;
      this._initialized = true;
    } catch (error) {
      console.error("Error initializing personal room:", error);
      showError(
        t(
          "user_dashboard.personal_room.failed_load",
          "فشل تحميل بيانات الغرفة الشخصية",
        ),
      );
      this._creating = false;
    }
  }

  async loadRoomData() {
    try {
      const response = await fetch("/api/v1/personal-room/data", {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        credentials: "include",
      });

      // If server responds with non-JSON (e.g., an HTML redirect to login), read the body and show an error instead of throwing a parse exception
      const ct = response.headers.get("content-type") || "";
      if (!ct.includes("application/json")) {
        const text = await response.text();
        console.error("loadRoomData: expected JSON but received:", text);
        showError(
          t(
            "user_dashboard.personal_room.failed_load",
            "فشل تحميل بيانات الغرفة الشخصية",
          ),
        );
        return;
      }

      if (!response.ok) {
        if (response.status === 401) {
          // Not authenticated - direct the user to login
          showError(
            t(
              "user_dashboard.personal_room.please_login",
              "الرجاء تسجيل الدخول للوصول إلى الغرفة الشخصية",
            ),
          );
          window.location.href = "/auth/login";
          return;
        }

        if (response.status === 403) {
          showError(
            t(
              "user_dashboard.personal_room.not_authorized",
              "غير مصرح لك بالوصول إلى الغرفة الشخصية",
            ),
          );
          return;
        }

        const errJson = await response.json().catch(() => null);
        const msg =
          errJson?.message || errJson?.error || `HTTP ${response.status}`;
        showError(
          t(
            "user_dashboard.personal_room.failed_load",
            "فشل تحميل بيانات الغرفة الشخصية",
          ),
        );
        return;
      }

      const result = await response.json();
      if (result && result.success && result.personalRoom) {
        this.roomData = result.personalRoom;
        this.roomData.user_full_name =
          result.user?.full_name ||
          t("user_dashboard.personal_room.default_user_name", "المستخدم");
        this.updateUI();
        return this.roomData;
      } else {
        throw new Error(result.message || "Failed to load room data");
      }
    } catch (error) {
      console.error("Error loading room data:", error);
      throw error;
    }
  }

  // Track DOM event listeners so they can be removed during destroy()
  addBoundListener(el, event, handler) {
    if (!el || !event || !handler) return;
    el.addEventListener(event, handler);
    this._boundHandlers.push({ el, event, handler });
  }

  ensureDomElements() {
    // Defensive DOM creation in case template misses elements
    const startSection =
      document.querySelector(".start-section") || document.body;

    let personalRoomLink = document.getElementById("personalRoomLink");
    if (!personalRoomLink) {
      const wrapper = document.createElement("div");
      wrapper.className = "room-link";
      wrapper.style.display = "flex";
      wrapper.style.gap = "8px";
      wrapper.style.alignItems = "center";
      wrapper.style.marginTop = "8px";

      personalRoomLink = document.createElement("input");
      personalRoomLink.type = "text";
      personalRoomLink.id = "personalRoomLink";
      personalRoomLink.className = "form-control";
      personalRoomLink.readOnly = true;
      personalRoomLink.placeholder = "Room link";

      const copyBtn = document.createElement("button");
      copyBtn.id = "copyRoomLinkBtn";
      copyBtn.className = "btn btn-secondary btn-sm";
      copyBtn.textContent = t(
        "user_dashboard.personal_room.copy_link_label",
        "نسخ الرابط",
      );
      this.addBoundListener(copyBtn, "click", () =>
        this.copyToClipboard("personalRoomLink"),
      );

      wrapper.appendChild(personalRoomLink);
      wrapper.appendChild(copyBtn);
      // Provide an "Open" button for convenience if template missed it
      const openBtn = document.createElement("a");
      openBtn.id = "openPersonalRoomBtn";
      openBtn.className = "btn btn-primary btn-sm";
      openBtn.textContent = t(
        "user_dashboard.personal_room.open_button",
        "افتح الغرفة",
      );
      openBtn.target = "_blank";
      openBtn.href = "#";
      wrapper.appendChild(openBtn);
      startSection.appendChild(wrapper);
    }

    if (!document.getElementById("roomStatus")) {
      const status = document.createElement("div");
      status.id = "roomStatus";
      status.className = "room-status status-offline";
      const span = document.createElement("span");
      span.id = "roomStatusText";
      span.textContent = t("user_dashboard.personal_room.inactive", "غير نشطة");
      status.appendChild(span);
      startSection.appendChild(status);
    }
  }

  updateUI() {
    if (!this.roomData) return;

    this.ensureDomElements();

    const elements = {
      personalRoomLink: document.getElementById("personalRoomLink"),
      copyRoomLinkBtn: document.getElementById("copyRoomLinkBtn"),
      openPersonalRoomBtn: document.getElementById("openPersonalRoomBtn"),
      roomStatus: document.getElementById("roomStatus"),
      roomStatusText: document.getElementById("roomStatusText"),
      participantCountSummary: document.getElementById(
        "participantCountSummary",
      ),
      roomTopic: document.getElementById("roomTopic"),
    };

    // تحديث واجهة المستخدم
    const roomUrl = `${this.baseUrl}/room/${this.roomData.room_slug}`;
    const status = this.roomData.is_active ? "online" : "offline";
    const statusText = this.roomData.is_active
      ? t(
          "user_dashboard.personal_room.active_with_count",
          `نشطة ({count} مشارك)`,
        ).replace("{count}", this.roomData.participant_count)
      : t("user_dashboard.personal_room.inactive", "غير نشطة");

    if (elements.personalRoomLink) {
      elements.personalRoomLink.value = roomUrl;
    } else {
      console.warn("personalRoomLink not found in DOM when updating UI");
    }

    if (elements.openPersonalRoomBtn) {
      elements.openPersonalRoomBtn.href = roomUrl;
    } else {
      console.warn("openPersonalRoomBtn not found in DOM when updating UI");
    }

    if (elements.roomStatus) {
      elements.roomStatus.className = `room-status status-${status}`;
    }

    if (elements.roomStatusText) {
      elements.roomStatusText.textContent = statusText;
    }

    if (elements.participantCountSummary) {
      elements.participantCountSummary.textContent = t(
        "user_dashboard.personal_room.participants_now",
        "{count} مشارك حالياً",
      ).replace("{count}", this.roomData.participant_count);
    }

    if (elements.roomTopic) {
      elements.roomTopic.textContent = `${this.roomData.user_full_name}'s Personal Room`;
    }

    // تحديث الإعدادات
    this.loadSettingsIntoUI(this.roomData.room_settings || {});
  }

  loadSettingsIntoUI(settings) {
    // تحديث جميع حقول التبديل (Toggles)
    const toggles = [
      { id: "passwordEnabledToggle", key: "password_enabled" },
      { id: "allowGuestsToggle", key: "allow_guests" },
      { id: "chatEnabledToggle", key: "chat_enabled" },
      { id: "recordingEnabledToggle", key: "recording_enabled" },
      { id: "muteOnJoinToggle", key: "mute_on_join" },
      { id: "hideVideoOnJoinToggle", key: "hide_video_on_join" },
      { id: "waitingRoomToggle", key: "waiting_room_enabled" },
      { id: "audioEnabledToggle", key: "audio_enabled" },
      { id: "videoEnabledToggle", key: "video_enabled" },
    ];

    toggles.forEach(({ id, key }) => {
      const element = document.getElementById(id);
      if (element) {
        element.checked = settings[key] || false;
      }
    });

    // تحديث حقول الاختيار (Selects)
    const entryPermissions = document.getElementById("entryPermissions");
    if (entryPermissions) {
      entryPermissions.value = settings.permissions || "open";
    }

    // لا نقوم بتعبئة كلمة المرور في الحقل لأسباب أمنية
    // التعامل مع حقل كلمة المرور
    if (settings.password_enabled) {
      this.showPasswordField();
    }
  }

  setupEventListeners() {
    if (this._listenersAttached) return;
    this._listenersAttached = true;

    // نسخ رابط الغرفة
    const copyRoomLinkBtn = document.getElementById("copyRoomLinkBtn");
    if (copyRoomLinkBtn) {
      this.addBoundListener(copyRoomLinkBtn, "click", () =>
        this.copyToClipboard("personalRoomLink"),
      );
    }

    // زر حفظ كلمة المرور
    const savePasswordBtn = document.getElementById("savePasswordBtn");
    if (savePasswordBtn) {
      this.addBoundListener(savePasswordBtn, "click", () =>
        this.savePassword(),
      );
    }

    // Toggle لكلمة المرور
    const passwordEnabledToggle = document.getElementById(
      "passwordEnabledToggle",
    );
    if (passwordEnabledToggle) {
      this.addBoundListener(passwordEnabledToggle, "change", (e) => {
        this.handleSettingChange(e);
        if (e.target.checked) {
          this.showPasswordField();
        } else {
          this.hidePasswordField();
          // عند إيقاف تفعيل كلمة المرور، إرسال تحديث فوري
          this.updateSingleSetting("password", "");
        }
      });
    }

    // زر تغيير كلمة المرور
    const changePasswordBtn = document.getElementById("changePasswordBtn");
    if (changePasswordBtn) {
      this.addBoundListener(changePasswordBtn, "click", () =>
        this.showPasswordField(),
      );
    }

    // جميع حقول الإعدادات
    const settingElements = document.querySelectorAll("[data-setting]");
    settingElements.forEach((element) => {
      const changeHandler = (e) => this.handleSettingChange(e);
      this.addBoundListener(element, "change", changeHandler);
      if (element.tagName === "INPUT" && element.type !== "checkbox") {
        const blurHandler = (e) => this.handleSettingChange(e);
        this.addBoundListener(element, "blur", blurHandler);
      }
    });

    // نسخ معلومات الدعوة
    const copyInvitationBtn = document.getElementById("copyInvitationBtn");
    if (copyInvitationBtn) {
      this.addBoundListener(copyInvitationBtn, "click", () =>
        this.showInvitationModal(),
      );
    }

    // إضافة إلى التقويم
    const addToCalendarBtn = document.getElementById("addToCalendarBtn");
    if (addToCalendarBtn) {
      this.addBoundListener(addToCalendarBtn, "click", () =>
        this.addToCalendar(),
      );
    }
  }

  handleSettingChange(event) {
    const element = event.target;
    const settingKey = element.getAttribute("data-setting");

    if (!settingKey) return;

    let settingValue;
    if (element.type === "checkbox") {
      settingValue = element.checked;
    } else {
      settingValue = element.value;
    }

    // استدعاء دالة التحديث الفوري
    this.updateSingleSetting(settingKey, settingValue);
  }

  async updateSingleSetting(settingKey, settingValue) {
    // Block concurrent updates for the same setting
    if (this._pendingSettingUpdates.get(settingKey)) return;
    this._pendingSettingUpdates.set(settingKey, true);

    try {
      // إذا كانت كلمة المرور غير مفعلة، لا نرسل القيمة
      if (
        settingKey === "password" &&
        !document.getElementById("passwordEnabledToggle").checked
      ) {
        return;
      }

      const response = await fetch("/api/v1/personal-room/update-setting", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          setting: settingKey,
          value: settingValue,
        }),
      });

      const result = await response.json();

      if (result.success) {
        // تحديث البيانات المحلية
        if (!this.roomData.room_settings) {
          this.roomData.room_settings = {};
        }
        this.roomData.room_settings[settingKey] = settingValue;

        showSuccess(
          t(
            "user_dashboard.personal_room.setting_updated",
            "تم تحديث الإعداد بنجاح",
          ),
        );
      } else {
        showError(
          result.message ||
            t(
              "user_dashboard.personal_room.setting_update_failed",
              "فشل تحديث الإعداد",
            ),
        );
      }
    } catch (error) {
      console.error("Error updating setting:", error);
      showError(
        t(
          "user_dashboard.personal_room.setting_update_error",
          "خطأ في تحديث الإعداد",
        ),
      );
    } finally {
      this._pendingSettingUpdates.delete(settingKey);
    }
  }

  // دالة جديدة لحفظ كلمة المرور
  async savePassword() {
    const passwordInput = document.getElementById("roomPassword");
    if (!passwordInput) return;

    const newPassword = passwordInput.value.trim();

    // التحقق من صحة كلمة المرور
    if (newPassword.length < 4) {
      showError(
        t(
          "user_dashboard.personal_room.password_too_short",
          "كلمة المرور يجب أن تكون 4 أحرف على الأقل",
        ),
      );
      return;
    }

    const savePasswordBtn = document.getElementById("savePasswordBtn");
    if (this._savingPassword) return;
    this._savingPassword = true;
    if (savePasswordBtn) savePasswordBtn.disabled = true;

    try {
      // إرسال طلب تحديث كلمة المرور
      const response = await fetch("/api/v1/personal-room/update-setting", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          setting: "password",
          value: newPassword,
        }),
      });

      const result = await response.json();

      if (result.success) {
        // تحديث البيانات المحلية
        if (!this.roomData.room_settings) {
          this.roomData.room_settings = {};
        }
        this.roomData.room_settings.password = newPassword;

        showSuccess(
          t(
            "user_dashboard.personal_room.password_saved",
            "تم حفظ كلمة المرور بنجاح",
          ),
        );

        // إخفاء الحقل بعد الحفظ (اختياري)
        // this.hidePasswordField();
      } else {
        showError(
          result.message ||
            t(
              "user_dashboard.personal_room.password_save_failed",
              "فشل حفظ كلمة المرور",
            ),
        );
      }
    } catch (error) {
      console.error("Error saving password:", error);
      showError(
        t(
          "user_dashboard.personal_room.password_save_error",
          "خطأ في حفظ كلمة المرور",
        ),
      );
    } finally {
      this._savingPassword = false;
      if (savePasswordBtn) savePasswordBtn.disabled = false;
    }
  }

  showPasswordField() {
    const passwordFieldGroup = document.getElementById("passwordFieldGroup");
    if (passwordFieldGroup) {
      passwordFieldGroup.style.display = "block";

      // تفريغ حقل كلمة المرور عند العرض
      const passwordInput = document.getElementById("roomPassword");
      if (passwordInput) {
        passwordInput.value = "";
      }
    }
  }

  hidePasswordField() {
    const passwordFieldGroup = document.getElementById("passwordFieldGroup");
    if (passwordFieldGroup) {
      passwordFieldGroup.style.display = "none";
    }
  }

  copyToClipboard(elementId) {
    const element = document.getElementById(elementId);
    if (!element) return;

    element.select();
    document.execCommand("copy");
    showSuccess(t("user_dashboard.personal_room.link_copied", "تم نسخ الرابط"));
  }

  showInvitationModal() {
    // Build invitation text dynamically
    const invitationText = `${t(
      "user_dashboard.personal_room.invitation_subject_label",
      "الموضوع:",
    )} ${this.roomData.user_full_name}'s Personal Room\n\n${t(
      "user_dashboard.personal_room.invitation_link_label",
      "الرابط:",
    )} ${this.baseUrl}/room/${this.roomData.room_slug}\n\n${t(
      "user_dashboard.personal_room.invitation_time_label",
      "الوقت: في أي وقت (غرفة دائمة)",
    )}\n\n${t(
      "user_dashboard.personal_room.invitation_join_request",
      "يرجى الانضمام إلى الاجتماع باستخدام الرابط أعلاه.",
    )}`;

    // Use the reusable modal component
    const modal = openModal({
      title: "Copy Invitation Information",
      content: `<div class="invitation-text-box">${invitationText.replace(
        /\n/g,
        "<br />",
      )}</div>`,
      size: "auto",
      buttons: [
        {
          label: "Cancel",
          class: "btn-secondary",
          onClick: (_m) => {
            // nothing else needed; modal will close automatically
          },
        },
        {
          label: "Copy",
          class: "btn-primary",
          onClick: (m) => {
            const body = m.getBody();
            const text = body
              ? body.textContent || body.innerText
              : invitationText;
            navigator.clipboard
              .writeText(text)
              .then(() =>
                showSuccess(
                  t(
                    "user_dashboard.personal_room.invitation_copied",
                    "تم نسخ الدعوة",
                  ),
                ),
              )
              .catch(() =>
                showError(
                  t(
                    "user_dashboard.personal_room.invitation_copy_failed",
                    "فشل نسخ الدعوة",
                  ),
                ),
              );
          },
        },
      ],
    });

    return modal;
  }

  addToCalendar() {
    const roomLink = `${this.baseUrl}/room/${this.roomData.room_slug}`;
    const title = `${this.roomData.user_full_name}'s Personal Room`;
    const description = `Join ${title}\n\n${roomLink}`;

    // Google Calendar URL
    const googleCalendarUrl = `https://calendar.google.com/calendar/r/eventedit?text=${encodeURIComponent(
      title,
    )}&details=${encodeURIComponent(description)}&location=${encodeURIComponent(
      roomLink,
    )}`;

    window.open(googleCalendarUrl, "_blank");
  }

  setupRealtimeUpdates() {
    // Supabase Realtime disabled in dashboard — no-op to avoid client-side Supabase initialization
    return;
  }

  cleanupRealtimeUpdates() {
    // no-op
    this.currentRealtimeChannel = null;
  }

  destroy() {
    // Remove any DOM event listeners we previously added
    try {
      if (Array.isArray(this._boundHandlers)) {
        this._boundHandlers.forEach(({ el, event, handler }) => {
          try {
            el.removeEventListener(event, handler);
          } catch (e) {}
        });
      }
    } catch (e) {
      console.warn("Error removing bound handlers on destroy:", e);
    }

    this._boundHandlers = [];
    this._listenersAttached = false;
    this.cleanupRealtimeUpdates();
  }
}

// Export single initialization function
export function initializePersonalRoom() {
  // If there's an instance already initializing or initialized, avoid recreating
  try {
    if (window.personalRoomManager) {
      if (window.personalRoomManager._creating) {
        // initialization already in progress
        return window.personalRoomManager;
      }
      if (window.personalRoomManager._initialized) {
        // already initialized; reuse
        return window.personalRoomManager;
      }
      // otherwise, safely destroy old instance before creating a new one
      if (typeof window.personalRoomManager.destroy === "function") {
        try {
          window.personalRoomManager.destroy();
        } catch (e) {
          console.warn("Error destroying existing PersonalRoomManager:", e);
        }
        window.personalRoomManager = null;
      }
    }
  } catch (e) {
    console.warn("Error during personal room init guard check:", e);
  }

  window.personalRoomManager = new PersonalRoomManager();
  return window.personalRoomManager;
}

// Cleanup on page unload
window.addEventListener("beforeunload", () => {
  if (window.personalRoomManager) {
    window.personalRoomManager.destroy();
  }
});

// Export a cleanup helper (called by page lifecycle or legacy hooks)
export function destroyPersonalRoom() {
  try {
    if (
      window.personalRoomManager &&
      typeof window.personalRoomManager.destroy === "function"
    ) {
      window.personalRoomManager.destroy();
      delete window.personalRoomManager;
    }
  } catch (e) {}
}

// Keep a legacy alias but DO NOT auto-initialize on module import
if (typeof window !== "undefined") {
  window.personalRoomCleanup = destroyPersonalRoom;
}
