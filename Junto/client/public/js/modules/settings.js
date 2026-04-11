// client/public/js/modules/settings.js

import {
  showSuccess,
  showError,
} from "/js/components/ui/toast-notifications.mjs";
import { t } from "./helpers.js";

const SETTINGS_API_ENDPOINT = "/api/users/settings";
const PASSWORD_API_ENDPOINT = "/api/v1/auth/change-password";

function serializeForm(form) {
  const formData = new FormData(form);
  const data = {};
  for (let [name, value] of formData.entries()) {
    const element = form.elements[name];
    if (element.type === "checkbox") {
      data[name] = element.checked;
    } else {
      data[name] = value;
    }
  }

  form.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
    if (!data.hasOwnProperty(checkbox.name)) {
      data[checkbox.name] = false;
    }
  });

  return data;
}

async function populateMediaDevices() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    console.warn(
      t(
        "user_dashboard.settings.media.enumeration_not_supported",
        "Media device enumeration not supported.",
      ),
    );
    return;
  }

  try {
    // Use MediaManager to request permission for enumeration labels if available
    if (
      window.mediaManager &&
      typeof window.mediaManager.ensureEnumerateDevices === "function"
    ) {
      await window.mediaManager.ensureEnumerateDevices();
    } else {
      await navigator.mediaDevices
        .getUserMedia({ audio: false, video: false })
        .catch((e) => console.log("User media access denied for enumeration."));
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    const currentSettings = window.settingsData || {};

    const micSelect = document.getElementById("default_mic");
    const cameraSelect = document.getElementById("default_camera");
    const speakerSelect = document.getElementById("default_speakers");

    if (micSelect)
      micSelect.innerHTML = `<option value="">${t(
        "user_dashboard.settings.device.select_placeholder",
        "-- اختيار جهاز --",
      )}</option>`;
    if (cameraSelect)
      cameraSelect.innerHTML = `<option value="">${t(
        "user_dashboard.settings.device.select_placeholder",
        "-- اختيار جهاز --",
      )}</option>`;
    if (speakerSelect)
      speakerSelect.innerHTML = `<option value="">${t(
        "user_dashboard.settings.device.select_placeholder",
        "-- اختيار جهاز --",
      )}</option>`;

    devices.forEach((device) => {
      const option = document.createElement("option");
      option.value = device.deviceId;
      option.textContent =
        device.label ||
        `${device.kind} (${t(
          "user_dashboard.settings.device.unknown",
          "جهاز غير معروف",
        )})`;

      if (device.kind === "audioinput" && micSelect) {
        micSelect.appendChild(option.cloneNode(true));
      } else if (device.kind === "videoinput" && cameraSelect) {
        cameraSelect.appendChild(option.cloneNode(true));
      } else if (device.kind === "audiooutput" && speakerSelect) {
        speakerSelect.appendChild(option.cloneNode(true));
      }
    });

    if (micSelect && currentSettings.default_mic)
      micSelect.value = currentSettings.default_mic;
    if (cameraSelect && currentSettings.default_camera)
      cameraSelect.value = currentSettings.default_camera;
    if (speakerSelect && currentSettings.default_speakers)
      speakerSelect.value = currentSettings.default_speakers;
  } catch (err) {
    console.error("Error populating media devices:", err);
  }
}

async function handleSettingsSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const formType = form.getAttribute("data-setting-type");
  const data = serializeForm(form);

  const submitButton = form.querySelector('button[type="submit"]');
  const originalText = submitButton.innerHTML;
  submitButton.disabled = true;
  submitButton.innerHTML = `<i class="fas fa-spinner fa-spin mr-2"></i> ${t(
    "user_dashboard.settings.saving",
    "جاري الحفظ...",
  )}`;

  try {
    const response = await fetch("/api/users/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: formType, data: data }),
    });

    const result = await response.json();

    if (response.ok && result.success) {
      showSuccess(
        t("user_dashboard.settings.saved_success", "تم حفظ الإعدادات بنجاح!"),
      );

      if (window.DASHBOARD_DATA && window.DASHBOARD_DATA.userSettings) {
        window.DASHBOARD_DATA.userSettings = {
          ...window.DASHBOARD_DATA.userSettings,
          ...data,
        };
      }

      if (data.language && window.languageManager) {
        await window.languageManager.applyLanguage(data.language);
      }

      if (data.theme && window.themeManager) {
        window.themeManager.applyTheme(data.theme);
      }
    } else {
      showError(
        result.message ||
          t("user_dashboard.settings.save_failure", "فشل في حفظ الإعدادات."),
      );
    }
  } catch (error) {
    console.error("Settings update error:", error);
    showError(
      t(
        "user_dashboard.settings.save_unexpected_error",
        "حدث خطأ غير متوقع أثناء حفظ الإعدادات.",
      ),
    );
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = originalText;
  }
}

async function handlePasswordSubmit(event) {
  event.preventDefault();
  const form = event.target;
  const current_password = form.elements["current_password"].value;
  const new_password = form.elements["new_password"].value;
  const confirm_password = form.elements["confirm_password"].value;

  if (new_password !== confirm_password) {
    showError(
      t(
        "user_dashboard.settings.password_mismatch",
        "كلمة المرور الجديدة وتأكيدها غير متطابقين.",
      ),
    );
    return;
  }

  const submitButton = form.querySelector('button[type="submit"]');
  const originalText = submitButton.innerHTML;
  submitButton.disabled = true;
  submitButton.innerHTML = `<i class="fas fa-spinner fa-spin mr-2"></i> ${t(
    "user_dashboard.settings.changing_password",
    "جاري التغيير...",
  )}`;

  try {
    const response = await fetch(PASSWORD_API_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_password, new_password }),
    });

    const result = await response.json();

    if (response.ok && result.success) {
      showSuccess(
        t(
          "user_dashboard.settings.password_changed",
          "تم تغيير كلمة المرور بنجاح.",
        ),
      );
      form.reset();
    } else {
      showError(
        result.message ||
          t(
            "user_dashboard.settings.password_change_failure",
            "فشل في تغيير كلمة المرور.",
          ),
      );
    }
  } catch (error) {
    console.error("Password change error:", error);
    showError(
      t(
        "user_dashboard.settings.password_change_unexpected",
        "حدث خطأ غير متوقع أثناء تغيير كلمة المرور.",
      ),
    );
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = originalText;
  }
}

export function initializeSettingsPage() {
  console.log("🚀 تهيئة صفحة الإعدادات...");

  if (window.DASHBOARD_DATA) {
    console.log("📊 بيانات لوحة التحكم متوفرة:", window.DASHBOARD_DATA);
  }

  document.querySelectorAll(".settings-form").forEach((form) => {
    if (form.id !== "password-form") {
      form.addEventListener("submit", handleSettingsSubmit);
    }
  });

  const passwordForm = document.getElementById("password-form");
  if (passwordForm) {
    passwordForm.addEventListener("submit", handlePasswordSubmit);
  }

  populateMediaDevices();

  // Tabs navigation handling (Audio/Video, Privacy etc.)
  try {
    const tabButtons = Array.from(document.querySelectorAll(".tab-button"));
    const tabContents = Array.from(document.querySelectorAll(".tab-content"));

    const onTabClick = (e) => {
      const btn = e.currentTarget;
      const targetId = btn.getAttribute("data-tab");
      if (!targetId) return;

      tabButtons.forEach((b) => b.classList.remove("tab-button-active"));
      btn.classList.add("tab-button-active");

      tabContents.forEach((c) => {
        if (c.id === targetId) c.classList.add("active");
        else c.classList.remove("active");
      });
    };

    tabButtons.forEach((btn) => btn.addEventListener("click", onTabClick));

    // expose for cleanup
    window.__settings_tabs = { tabButtons, onTabClick };
  } catch (e) {
    console.warn("Failed to initialize settings tabs", e);
  }
}

export async function enumerateAndPopulateDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) {
    console.warn("MediaDevices API not supported.");
    return;
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();

    const micSelect = document.getElementById("default_mic");
    const cameraSelect = document.getElementById("default_camera");
    const speakerSelect = document.getElementById("default_speakers");

    [micSelect, cameraSelect, speakerSelect].forEach((select) => {
      if (select) {
        select.innerHTML = `<option value="">${t(
          "user_dashboard.settings.device.select_placeholder",
          "-- اختيار جهاز --",
        )}</option>`;
        const defaultOption = document.createElement("option");
        defaultOption.value = "default";
        defaultOption.textContent = t(
          "user_dashboard.settings.device.default_label",
          "الجهاز الافتراضي للنظام",
        );
        select.appendChild(defaultOption);
      }
    });

    devices.forEach((device) => {
      if (device.deviceId === "default") return;

      const option = document.createElement("option");
      option.value = device.deviceId;
      option.textContent = device.label || `${device.kind} device`;

      const currentSettings = window.DASHBOARD_DATA?.userSettings || {};

      if (device.kind === "audioinput" && micSelect) {
        option.selected = device.deviceId === currentSettings.default_mic;
        micSelect.appendChild(option.cloneNode(true));
      } else if (device.kind === "videoinput" && cameraSelect) {
        option.selected = device.deviceId === currentSettings.default_camera;
        cameraSelect.appendChild(option.cloneNode(true));
      } else if (device.kind === "audiooutput" && speakerSelect) {
        option.selected = device.deviceId === currentSettings.default_speakers;
        speakerSelect.appendChild(option.cloneNode(true));
      }
    });
  } catch (err) {
    console.error("Error accessing media devices:", err);

    const micSelect = document.getElementById("default_mic");
    const cameraSelect = document.getElementById("default_camera");
    const speakerSelect = document.getElementById("default_speakers");

    const fallbackDevices = [
      { id: "default_mic", name: "ميكروفون النظام الافتراضي" },
      { id: "default_camera", name: "كاميرا النظام الافتراضية" },
      { id: "default_speakers", name: "سماعات النظام الافتراضية" },
    ];

    fallbackDevices.forEach((device) => {
      const select = document.getElementById(device.id);
      if (select) {
        const option = document.createElement("option");
        option.value = device.id;
        option.textContent = t(
          `user_dashboard.settings.device.fallback_${device.id.replace(/default_/, "")}`,
          device.name,
        );
        select.appendChild(option);
      }
    });
  }
}

export function initSettingsPage() {
  console.log("✅ تهيئة صفحة الإعدادات...");

  const isCallsPage = document.querySelector('[data-setting-type="calls"]');
  if (isCallsPage) {
    enumerateAndPopulateDevices();
  }

  initializeSettingsPage();

  // Device sign-out handlers (per-device)
  try {
    document.querySelectorAll(".device-signout-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        const deviceId = btn.getAttribute("data-device-id");
        if (!deviceId) return;
        if (!confirm("هل أنت متأكد من تسجيل الخروج من هذا الجهاز؟")) return;

        try {
          const resp = await fetch(`/api/users/devices/${deviceId}`, {
            method: "DELETE",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
          });
          const result = await resp.json();
          if (resp.ok && result.success) {
            // remove device element from DOM
            const el = document.querySelector(`[data-device-id="${deviceId}"]`);
            if (el && el.parentNode) el.parentNode.removeChild(el);
            showSuccess("تم تسجيل الخروج من الجهاز المحدد");
          } else {
            showError(result?.message || "فشل في تسجيل الخروج من الجهاز");
          }
        } catch (err) {
          showError("حدث خطأ أثناء عملية تسجيل الخروج");
        }
      });
    });
  } catch (e) {
    // ignore
  }
}

export function destroySettingsPage() {
  console.log("🧹 Destroying settings page listeners");
  try {
    document.querySelectorAll(".settings-form").forEach((form) => {
      form.removeEventListener("submit", handleSettingsSubmit);
    });

    const passwordForm = document.getElementById("password-form");
    if (passwordForm) {
      passwordForm.removeEventListener("submit", handlePasswordSubmit);
    }
    // cleanup tab listeners
    try {
      if (window.__settings_tabs) {
        const { tabButtons, onTabClick } = window.__settings_tabs;
        tabButtons.forEach((btn) =>
          btn.removeEventListener("click", onTabClick),
        );
        delete window.__settings_tabs;
      }
    } catch (e) {
      console.warn("Failed to cleanup tab listeners", e);
    }
  } catch (e) {
    console.warn("Failed to remove settings listeners", e);
  }
}

/**
 * حفظ إعداد واحد فورياً: يقوم بتحديث localStorage للـ UX الفوري
 * ويحاول مزامنته مع الخادم (إن كان المستخدم مصادقاً).
 */
export async function saveUserSetting(key, value) {
  try {
    if (key === "language") {
      localStorage.setItem("language", value);
    } else if (key === "theme") {
      localStorage.setItem("theme", value);
    } else if (key === "timezone") {
      localStorage.setItem("userTimezone", value);
    }

    // محاولة تحديث الإعداد في قاعدة البيانات (PUT /api/users/settings)
    await fetch(SETTINGS_API_ENDPOINT, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ data: { [key]: value } }),
    });
  } catch (err) {
    console.error("Failed to sync settings with DB", err);
  }
}

// جعل الدالة متاحة عالمياً للاستخدام من صفحات أخرى (مثلاً من home.ejs)
window.saveUserSetting = saveUserSetting;
