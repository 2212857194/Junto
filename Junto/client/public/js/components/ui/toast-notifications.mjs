function ensureToastContainer() {
  let container = document.getElementById("toastContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "toastContainer";
    container.style.position = "fixed";
    container.style.right = "16px";
    container.style.bottom = "16px";
    container.style.zIndex = 99999;
    container.style.display = "flex";
    container.style.flexDirection = "column";
    container.style.gap = "8px";
    document.body.appendChild(container);
  }
  return container;
}

function showToast(message, type = "info", timeout = 5000) {
  const container = ensureToastContainer();
  const el = document.createElement("div");

  el.className = `toast ${type}`;
  el.style.minWidth = "220px";
  el.style.padding = "10px 14px";
  el.style.borderRadius = "8px";
  el.style.color = "var(--color-white)";
  el.style.boxShadow = "var(--shadow-lg)";
  el.style.fontSize = "var(--font-size-sm)";
  el.style.opacity = "0";
  el.style.transition = "opacity 200ms ease-out, transform 200ms ease-out";
  el.style.transform = "translateY(8px)";
  el.style.cursor = "pointer";

  if (type === "success") {
    el.style.background = "var(--color-blue-dark)";
    el.style.boxShadow = `0 0 10px 1px var(--color-success), var(--shadow-lg)`;
  } else if (type === "error") {
    el.style.background = "#c2410c";
  } else {
    el.style.background = "var(--color-gray-700)";
  }

  el.textContent = message;

  const hideToast = () => {
    el.style.opacity = "0";
    el.style.transform = "translateY(8px)";
    setTimeout(() => {
      if (container.contains(el)) {
        container.removeChild(el);
      }
    }, 250);
  };

  el.addEventListener("click", hideToast);
  container.appendChild(el);

  requestAnimationFrame(() => {
    el.style.opacity = "1";
    el.style.transform = "translateY(0)";
  });

  if (timeout > 0) {
    setTimeout(hideToast, timeout);
  }
}

function showSuccess(message) {
  showToast(message, "success");
}

function showError(message) {
  showToast(message, "error");
}

function showInfo(message) {
  showToast(message, "info");
}

// Make functions available globally for non-module code
if (typeof window !== "undefined") {
  window.toastNotification = window.toastNotification || {};
  Object.assign(window.toastNotification, {
    showToast,
    showSuccess,
    showError,
    showInfo,
  });
  window.showSuccess = showSuccess;
  window.showError = showError;
  window.showInfo = showInfo;
}

// Export named functions for ES module consumers
export { showToast, showSuccess, showError, showInfo };
