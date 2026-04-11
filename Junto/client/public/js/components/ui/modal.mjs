// client/public/js/components/ui/modal.mjs
// Lightweight reusable modal component
// Inject default modal styles (personal-room look) once when module loads
const __INJECTED_MODAL_STYLES_ID = "modal-component-styles";
const __INJECTED_MODAL_STYLES = `
/* Modal component default styles (inlined to guarantee consistent UI) */
.modal {
  display: none;
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0,0,0,0.45);
  z-index: 10000;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.modal-content {
  position: relative;
  background: var(--container-bg, #ffffff);
  margin: 0 auto;
  padding: 0;
  width: 100%;
  max-width: 540px;
  border-radius: var(--radius-2xl, 16px);
  box-shadow: 0 20px 40px rgba(0,0,0,0.2);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255,255,255,0.06);
  animation: modalFadeIn 0.28s ease;
}

.modal-content.large-modal { max-width: 900px; }

.modal-header { padding: 20px; border-bottom: 1px solid rgba(0,0,0,0.05); }
.modal-title { font-size: 1.125rem; font-weight: 700; }
.modal-body { padding: 20px; }
.modal-footer { padding: 16px 20px; border-top: 1px solid rgba(0,0,0,0.05); display:flex; justify-content:flex-end; gap:8px; }
.close-btn { position: absolute; top: 12px; right: 12px; font-size: 20px; cursor: pointer; width:36px; height:36px; display:flex; align-items:center; justify-content:center; border-radius:50%; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.04); }

@media (max-width: 420px) {
  .modal-content { max-width: 95%; }
}

@keyframes modalFadeIn { from { transform: translateY(6px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
`;

if (
  typeof document !== "undefined" &&
  !document.getElementById(__INJECTED_MODAL_STYLES_ID)
) {
  try {
    const style = document.createElement("style");
    style.id = __INJECTED_MODAL_STYLES_ID;
    style.textContent = __INJECTED_MODAL_STYLES;
    document.head.appendChild(style);
  } catch (e) {
    // ignore
  }
}

export function createModal({
  title = "",
  content = "",
  size = "default",
  buttons = [],
  className = "",
  onClose = null,
} = {}) {
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");

  const contentDiv = document.createElement("div");
  // Support size variants: small, default, large, auto
  contentDiv.className = `modal-content ${
    size === "small" ? "small-modal" : ""
  } ${size === "large" ? "large-modal" : ""} ${className}`.trim();

  const closeBtn = document.createElement("span");
  closeBtn.className = "close-btn";
  closeBtn.setAttribute("role", "button");
  closeBtn.setAttribute("aria-label", "Close");
  closeBtn.innerHTML = "&times;";

  const header = document.createElement("div");
  header.className = "modal-header";
  const h3 = document.createElement("h3");
  h3.className = "modal-title";
  h3.textContent = title;
  header.appendChild(h3);

  const body = document.createElement("div");
  body.className = "modal-body";
  if (typeof content === "string") {
    // Allow markup but ensure it's wrapped in a scrollable box if large
    body.innerHTML = content;
  } else if (content instanceof Node) {
    body.appendChild(content);
  }

  const footer = document.createElement("div");
  footer.className = "modal-footer";

  // Utility: create a button element from descriptor
  buttons.forEach((btn) => {
    const b = document.createElement("button");
    const cls = btn.class || "";
    b.className = `btn ${cls}`.trim();
    b.type = btn.type || "button";
    b.textContent = btn.label || "Button";
    b.addEventListener("click", (ev) => {
      try {
        if (typeof btn.onClick === "function") btn.onClick(modalInstance, ev);
      } catch (err) {
        console.error("Modal button handler error:", err);
      }
      if (btn.dismiss !== false) modalInstance.close();
    });
    footer.appendChild(b);
  });

  contentDiv.appendChild(closeBtn);
  contentDiv.appendChild(header);
  contentDiv.appendChild(body);
  contentDiv.appendChild(footer);
  modal.appendChild(contentDiv);

  function handleBackdropClick(e) {
    if (e.target === modal) modalInstance.close();
  }

  function show() {
    // Append and animate
    document.body.appendChild(modal);
    // lock background scroll while modal open
    try {
      modal.style.display = "flex";
      modal.style.zIndex = "10000";
      document.body.style.overflow = "hidden";
    } catch (e) {}
    // small accessibility: focus first focusable element in footer or close button
    setTimeout(() => {
      const focusable = footer.querySelector("button") || closeBtn;
      if (focusable && typeof focusable.focus === "function") focusable.focus();
    }, 10);

    modal.addEventListener("click", handleBackdropClick);
    closeBtn.addEventListener("click", modalInstance.close);
    document.addEventListener("keydown", modalInstance._handleEscape);

    // Adaptive sizing for 'auto' size: set a width based on content
    if (size === "auto") {
      try {
        const padding = 40; // buffer for padding and borders
        const maxW = Math.min(900, Math.floor(window.innerWidth * 0.9));
        // Use body's scrollWidth to estimate needed width
        const needed = Math.min(
          maxW,
          Math.max(480, body.scrollWidth + padding)
        );
        contentDiv.style.maxWidth = needed + "px";
        contentDiv.style.width = "auto";
      } catch (e) {
        // ignore sizing errors
      }
    }
  }

  function close() {
    try {
      modal.removeEventListener("click", handleBackdropClick);
      closeBtn.removeEventListener("click", modalInstance.close);
      document.removeEventListener("keydown", modalInstance._handleEscape);
      if (modal.parentNode) modal.parentNode.removeChild(modal);
      // restore background scroll
      try {
        document.body.style.overflow = "";
      } catch (e) {}
      if (typeof onClose === "function") onClose();
    } catch (err) {
      // ignore
    }
  }

  const modalInstance = {
    modal,
    contentDiv,
    show,
    close,
    destroy: close,
    getBody: () => body,
    setBody: (c) => {
      body.innerHTML = "";
      if (typeof c === "string") body.innerHTML = c;
      else if (c instanceof Node) body.appendChild(c);
    },
    _handleEscape: (e) => {
      if (e.key === "Escape") modalInstance.close();
    },
  };

  return modalInstance;
}

export function openModal(opts) {
  const m = createModal(opts);
  m.show();
  return m;
}
