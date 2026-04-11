// client/public/js/modules/datetime.js - UPDATED

import { t } from "./helpers.js";

function updateLoginDateTime() {
  let dateDisplay = document.getElementById("login-current-date-display");
  let dateDate = document.getElementById("login-date-date");

  if (!dateDisplay) {
    dateDisplay = document.getElementById("register-current-date-display");
  }
  if (!dateDate) {
    dateDate = document.getElementById("register-date-date");
  }

  if (!dateDisplay || !dateDate) return;

  // 🔥 استخدام المنطقة الزمنية من إعدادات السيرفر أو localStorage إذا كانت متاحة
  const userTimezone =
    (window.APP_SETTINGS && window.APP_SETTINGS.timezone) ||
    localStorage.getItem("userTimezone") ||
    "Africa/Tripoli";
  const now = new Date();
  const lang = document.documentElement.lang || "en";
  const locale = lang === "ar" ? "ar-EG" : "en-US";

  const timeOptions = {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: userTimezone, // 🔥 تطبيق المنطقة الزمنية
  };

  const dateOptions = {
    timeZone: userTimezone, // 🔥 تطبيق المنطقة الزمنية على التواريخ أيضاً
    weekday: "long",
    month: "long",
    day: "numeric",
  };

  const timeStringEN = now.toLocaleTimeString("en-US", timeOptions);
  let timeString = timeStringEN;

  if (lang === "ar") {
    timeString = timeString
      .replace("AM", t("user_dashboard.datetime.am", "صباحاً"))
      .replace("PM", t("user_dashboard.datetime.pm", "مساءً"));
  }

  const dayName = now.toLocaleDateString(locale, {
    weekday: "long",
    timeZone: userTimezone,
  });

  const monthName = now.toLocaleDateString(locale, {
    month: "long",
    timeZone: userTimezone,
  });

  const dayNumeric = now.toLocaleDateString("en-US", {
    day: "numeric",
    timeZone: userTimezone,
  });

  let dayAndMonth;

  if (lang === "ar") {
    dayAndMonth = `${dayNumeric} ${monthName} `;
  } else {
    const monthAbbr = now.toLocaleDateString("en-US", {
      month: "short",
      timeZone: userTimezone,
    });
    const dayAbbr = now
      .toLocaleDateString("en-US", {
        weekday: "short",
        timeZone: userTimezone,
      })
      .toUpperCase();
    dayAndMonth = `${dayAbbr}</br> ${monthAbbr} ${dayNumeric}`;
  }

  if (lang === "ar") {
    dateDisplay.innerHTML = `<span>${dayAndMonth}<br/>${dayName}</span>`;
    dateDate.innerHTML = `${timeString}<br/><span>${t("user_dashboard.datetime.tripoli", "طرابلس، ليبيا")}</span>`;
  } else {
    dateDisplay.innerHTML = `<span>${dayAndMonth}</span>`;
    dateDate.innerHTML = `${timeString}<br/><span>${t("user_dashboard.datetime.tripoli_en", "Tripoli, Libya")}</span>`;
  }
}

// 🔥 إضافة مستمع لأحداث تغيير المنطقة الزمنية
window.addEventListener("timezoneChanged", updateLoginDateTime);

updateLoginDateTime();
setInterval(updateLoginDateTime, 60000);
window.addEventListener("languageChanged", updateLoginDateTime);
