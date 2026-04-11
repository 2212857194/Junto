/**
 * Helper Functions
 * Utility functions used across the application
 * Path: client/public/js/modules/helper.js
 *
 * Note: Toast notifications are handled by toast-notifications.js
 */

/**
 * Translation helper - thin wrapper around client language manager
 * Usage: t('namespace.key', 'fallback text')
 */
export function t(key, defaultText) {
  try {
    if (
      window &&
      window.languageManager &&
      typeof window.languageManager.getTranslation === "function"
    ) {
      const v = window.languageManager.getTranslation(key);
      if (v !== undefined) return v;
    }
  } catch (e) {
    // ignore
  }
  return defaultText || key;
}

// ============================================
// Date & Time Formatting
// ============================================

/**
 * Format date to localized string
 * @param {Date|string} date - Date to format
 * @param {string} locale - Locale (ar, en)
 * @param {object} options - Intl.DateTimeFormat options
 */
export function formatDate(date, locale = "ar", options = {}) {
  const dateObj = typeof date === "string" ? new Date(date) : date;
  const userTimezone = localStorage.getItem("userTimezone") || "Africa/Tripoli";

  const defaultOptions = {
    timeZone: userTimezone,
    year: "numeric",
    month: "long",
    day: "numeric",
    ...options,
  };

  const localeStr = locale === "ar" ? "ar-EG" : "en-US";
  return dateObj.toLocaleDateString(localeStr, defaultOptions);
}

/**
 * Format time to localized string
 * @param {Date|string} date - Date to format
 * @param {string} locale - Locale (ar, en)
 */
export function formatTime(date, locale = "ar") {
  const dateObj = typeof date === "string" ? new Date(date) : date;
  const userTimezone = localStorage.getItem("userTimezone") || "Africa/Tripoli";

  const options = {
    timeZone: userTimezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  };

  const localeStr = locale === "ar" ? "ar-EG" : "en-US";
  let timeStr = dateObj.toLocaleTimeString(localeStr, options);

  if (locale === "ar") {
    timeStr = timeStr.replace("AM", "صباحاً").replace("PM", "مساءً");
  }

  return timeStr;
}

/**
 * Format date and time together
 * @param {Date|string} date - Date to format
 * @param {string} locale - Locale (ar, en)
 */
export function formatDateTime(date, locale = "ar") {
  const dateObj = typeof date === "string" ? new Date(date) : date;
  const userTimezone = localStorage.getItem("userTimezone") || "Africa/Tripoli";

  const options = {
    timeZone: userTimezone,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  };

  const localeStr = locale === "ar" ? "ar-EG" : "en-US";
  let dateTimeStr = dateObj.toLocaleString(localeStr, options);

  if (locale === "ar") {
    dateTimeStr = dateTimeStr.replace("AM", "صباحاً").replace("PM", "مساءً");
  }

  return dateTimeStr;
}

/**
 * Get relative time (e.g., "2 hours ago")
 * @param {Date|string} date - Date to compare
 * @param {string} locale - Locale (ar, en)
 */
export function getRelativeTime(date, locale = "ar") {
  const dateObj = typeof date === "string" ? new Date(date) : date;
  const now = new Date();
  const diffMs = now - dateObj;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (locale === "ar") {
    if (diffSec < 60) return "الآن";
    if (diffMin === 1) return "منذ دقيقة";
    if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
    if (diffHour === 1) return "منذ ساعة";
    if (diffHour < 24) return `منذ ${diffHour} ساعة`;
    if (diffDay === 1) return "أمس";
    if (diffDay < 7) return `منذ ${diffDay} يوم`;
    return formatDate(dateObj, locale);
  } else {
    if (diffSec < 60) return "just now";
    if (diffMin === 1) return "1 minute ago";
    if (diffMin < 60) return `${diffMin} minutes ago`;
    if (diffHour === 1) return "1 hour ago";
    if (diffHour < 24) return `${diffHour} hours ago`;
    if (diffDay === 1) return "yesterday";
    if (diffDay < 7) return `${diffDay} days ago`;
    return formatDate(dateObj, locale);
  }
}

// ============================================
// String Utilities
// ============================================

/**
 * Truncate string with ellipsis
 * @param {string} str - String to truncate
 * @param {number} maxLength - Maximum length
 */
export function truncate(str, maxLength = 50) {
  if (!str) return "";
  if (str.length <= maxLength) return str;
  return str.substring(0, maxLength - 3) + "...";
}

/**
 * Capitalize first letter
 * @param {string} str - String to capitalize
 */
export function capitalize(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Generate random string
 * @param {number} length - Length of string
 */
export function randomString(length = 8) {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// ============================================
// Validation
// ============================================

/**
 * Validate email format
 * @param {string} email - Email to validate
 */
export function isValidEmail(email) {
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
}

/**
 * Validate URL format
 * @param {string} url - URL to validate
 */
export function isValidURL(url) {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate phone number (basic)
 * @param {string} phone - Phone number to validate
 */
export function isValidPhone(phone) {
  const regex = /^[\d\s\+\-\(\)]+$/;
  return regex.test(phone) && phone.replace(/\D/g, "").length >= 8;
}

// ============================================
// DOM Utilities
// ============================================

/**
 * Get element by ID safely
 * @param {string} id - Element ID
 */
export function getElement(id) {
  return document.getElementById(id);
}

/**
 * Get elements by selector
 * @param {string} selector - CSS selector
 */
export function getElements(selector) {
  return document.querySelectorAll(selector);
}

/**
 * Show element
 * @param {HTMLElement|string} element - Element or ID
 */
export function show(element) {
  const el = typeof element === "string" ? getElement(element) : element;
  if (el) el.classList.remove("hidden");
}

/**
 * Hide element
 * @param {HTMLElement|string} element - Element or ID
 */
export function hide(element) {
  const el = typeof element === "string" ? getElement(element) : element;
  if (el) el.classList.add("hidden");
}

/**
 * Toggle element visibility
 * @param {HTMLElement|string} element - Element or ID
 */
export function toggle(element) {
  const el = typeof element === "string" ? getElement(element) : element;
  if (el) el.classList.toggle("hidden");
}

/**
 * Add class to element
 * @param {HTMLElement|string} element - Element or ID
 * @param {string} className - Class name
 */
export function addClass(element, className) {
  const el = typeof element === "string" ? getElement(element) : element;
  if (el) el.classList.add(className);
}

/**
 * Remove class from element
 * @param {HTMLElement|string} element - Element or ID
 * @param {string} className - Class name
 */
export function removeClass(element, className) {
  const el = typeof element === "string" ? getElement(element) : element;
  if (el) el.classList.remove(className);
}

// ============================================
// Storage Utilities
// ============================================

/**
 * Save to localStorage
 * @param {string} key - Storage key
 * @param {any} value - Value to store
 */
export function saveToStorage(key, value) {
  try {
    const serialized = JSON.stringify(value);
    localStorage.setItem(key, serialized);
    return true;
  } catch (error) {
    console.error("Error saving to storage:", error);
    return false;
  }
}

/**
 * Get from localStorage
 * @param {string} key - Storage key
 * @param {any} defaultValue - Default value if not found
 */
export function getFromStorage(key, defaultValue = null) {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (error) {
    console.error("Error getting from storage:", error);
    return defaultValue;
  }
}

/**
 * Remove from localStorage
 * @param {string} key - Storage key
 */
export function removeFromStorage(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch (error) {
    console.error("Error removing from storage:", error);
    return false;
  }
}

/**
 * Clear all localStorage
 */
export function clearStorage() {
  try {
    localStorage.clear();
    return true;
  } catch (error) {
    console.error("Error clearing storage:", error);
    return false;
  }
}

// ============================================
// URL & Query Parameters
// ============================================

/**
 * Get query parameter from URL
 * @param {string} param - Parameter name
 */
export function getQueryParam(param) {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get(param);
}

/**
 * Get all query parameters
 */
export function getAllQueryParams() {
  const urlParams = new URLSearchParams(window.location.search);
  const params = {};
  for (const [key, value] of urlParams) {
    params[key] = value;
  }
  return params;
}

/**
 * Add or update query parameter
 * @param {string} param - Parameter name
 * @param {string} value - Parameter value
 */
export function setQueryParam(param, value) {
  const url = new URL(window.location);
  url.searchParams.set(param, value);
  window.history.pushState({}, "", url);
}

/**
 * Remove query parameter
 * @param {string} param - Parameter name
 */
export function removeQueryParam(param) {
  const url = new URL(window.location);
  url.searchParams.delete(param);
  window.history.pushState({}, "", url);
}

// ============================================
// Copy to Clipboard
// ============================================

/**
 * Copy text to clipboard
 * @param {string} text - Text to copy
 * @param {boolean} showNotification - Show toast notification (default: true)
 */
export async function copyToClipboard(text, showNotification = true) {
  try {
    await navigator.clipboard.writeText(text);
    if (showNotification && typeof showSuccess === "function") {
      showSuccess(t("helpers.copy_success", "تم النسخ إلى الحافظة"));
    }
    return true;
  } catch (error) {
    console.error("Error copying to clipboard:", error);

    // Fallback method
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-999999px";
    document.body.appendChild(textArea);
    textArea.select();

    try {
      document.execCommand("copy");
      if (showNotification && typeof showSuccess === "function") {
        showSuccess(t("helpers.copy_success", "تم النسخ إلى الحافظة"));
      }
      return true;
    } catch (err) {
      if (showNotification && typeof showError === "function") {
        showError(t("helpers.copy_failure", "فشل النسخ إلى الحافظة"));
      }
      return false;
    } finally {
      document.body.removeChild(textArea);
    }
  }
}

// ============================================
// Debounce & Throttle
// ============================================

/**
 * Throttle function execution
 * @param {Function} func - Function to throttle
 * @param {number} limit - Limit time in ms
 */
export function throttle(func, limit = 300) {
  let inThrottle;
  return function executedFunction(...args) {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}

// ============================================
// File Size Formatting
// ============================================

/**
 * Format bytes to human readable size
 * @param {number} bytes - Size in bytes
 * @param {number} decimals - Number of decimals
 */
export function formatFileSize(bytes, decimals = 2) {
  if (bytes === 0) return "0 Bytes";

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
}

// ============================================
// Number Formatting
// ============================================

/**
 * Format number with separators
 * @param {number} num - Number to format
 * @param {string} locale - Locale (ar, en)
 */
export function formatNumber(num, locale = "ar") {
  const localeStr = locale === "ar" ? "ar-EG" : "en-US";
  return num.toLocaleString(localeStr);
}

/**
 * Format as currency
 * @param {number} amount - Amount to format
 * @param {string} currency - Currency code (e.g., 'LYD', 'USD')
 * @param {string} locale - Locale (ar, en)
 */
export function formatCurrency(amount, currency = "LYD", locale = "ar") {
  const localeStr = locale === "ar" ? "ar-EG" : "en-US";
  return new Intl.NumberFormat(localeStr, {
    style: "currency",
    currency: currency,
  }).format(amount);
}

// ============================================
// Loading Indicators
// ============================================

/**
 * Show loading overlay
 * @param {string} message - Loading message
 */
export function showLoading(message = "جارٍ التحميل...") {
  let overlay = document.getElementById("global-loading-overlay");

  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "global-loading-overlay";
    overlay.className = "loading-overlay";
    overlay.innerHTML = `
        <div class="loading-spinner">
          <div class="spinner"></div>
          <p>${t("helpers.loading", message)}</p>
        </div>
      `;
    document.body.appendChild(overlay);
  } else {
    overlay.querySelector("p").textContent = t("helpers.loading", message);
    overlay.classList.remove("hidden");
  }
}

/**
 * Hide loading overlay
 */
export function hideLoading() {
  const overlay = document.getElementById("global-loading-overlay");
  if (overlay) {
    overlay.classList.add("hidden");
  }
}

// ============================================
// Device Detection
// ============================================

/**
 * Check if mobile device
 */
export function isMobile() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent,
  );
}

/**
 * Check if tablet device
 */
export function isTablet() {
  return /iPad|Android/i.test(navigator.userAgent) && window.innerWidth >= 768;
}

/**
 * Check if iOS device
 */
export function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

/**
 * Check if Android device
 */
export function isAndroid() {
  return /Android/.test(navigator.userAgent);
}

/**
 * @param {function} func - الدالة المراد تأخيرها.
 * @param {number} wait - مدة التأخير بالمللي ثانية.
 * @returns {function} النسخة المؤجلة من الدالة.
 */
export function debounce(func, wait) {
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
