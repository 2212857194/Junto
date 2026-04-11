// AI Control Hub - central UI and single-bubble caption handling
const socket = window.io ? window.io() : null;

const interimMap = new Map(); // speakerId -> interim text

function createHub() {
  if (document.getElementById("ai-control-hub")) return;
  const hub = document.createElement("div");
  hub.id = "ai-control-hub";
  hub.style.position = "fixed";
  hub.style.right = "12px";
  hub.style.top = "80px";
  hub.style.width = "260px";
  hub.style.zIndex = 10000;
  hub.style.background = "rgba(24,24,24,0.95)";
  hub.style.color = "#fff";
  hub.style.borderRadius = "8px";
  hub.style.padding = "10px";
  hub.style.fontSize = "14px";
  hub.style.boxShadow = "0 8px 30px rgba(0,0,0,0.5)";
  hub.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <strong>AI Control Hub</strong>
      <label style="font-size:12px;margin-left:8px">
        <input id="ai-enable-toggle" type="checkbox" />
      </label>
    </div>
    <div id="ai-settings" style="display:none">
      <div style="margin-bottom:8px">
        <label style="display:block;font-size:12px;opacity:0.9">I am speaking (source)</label>
        <select id="ai-source-lang" style="width:100%">
          <option value="auto">Auto-detect</option>
          <option value="ar">Arabic</option>
          <option value="en">English</option>
        </select>
      </div>
      <div style="margin-bottom:8px">
        <label style="display:block;font-size:12px;opacity:0.9">Translate to (target)</label>
        <select id="ai-target-lang" style="width:100%">
          <option value="">(no translation)</option>
          <option value="en">English</option>
          <option value="ar">Arabic</option>
        </select>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <label style="font-size:12px">Text-to-Speech</label>
        <input id="ai-tts-toggle" type="checkbox" />
      </div>
    </div>
    <div style="margin-top:10px;font-size:12px;opacity:0.9">Live captions appear at speaker video bottom.</div>
  `;
  document.body.appendChild(hub);

  // Add a one-time 'Enable Intelligent Summary' button at the TOP of the hub
  // Summary is enabled by default (no button). Emit enable event once hub is created.

  const toggle = document.getElementById("ai-enable-toggle");
  const settings = document.getElementById("ai-settings");
  const tts = document.getElementById("ai-tts-toggle");
  const source = document.getElementById("ai-source-lang");
  const target = document.getElementById("ai-target-lang");

  toggle.addEventListener("change", () => {
    settings.style.display = toggle.checked ? "block" : "none";
    localStorage.setItem("aiHubEnabled", toggle.checked ? "1" : "0");
  });

  // Notify server about translation/tts preferences so server can target per-socket translations
  function emitParticipantPreferences() {
    try {
      const roomId = document?.body?.dataset?.roomId || null;
      const prefs = {
        roomId,
        translationEnabled: !!toggle.checked,
        outputLang: target.value || null,
        ttsEnabled: !!tts.checked,
      };
      // Dispatch a window-level event so the main meeting socket (room-logic)
      // can emit the preferences on the correct socket connection.
      try {
        window.dispatchEvent(
          new CustomEvent("ai:participant-preferences", { detail: prefs }),
        );
      } catch (e) {
        // fallback: if no bridge is present, try direct socket emit
        if (socket && socket.connected) {
          socket.emit("participant:preferences", prefs);
        }
      }
    } catch (e) {}
  }

  // emit when toggled
  toggle.addEventListener("change", () => {
    try {
      emitParticipantPreferences();
    } catch (e) {}
  });

  // emit when target language changes
  target.addEventListener("change", () => {
    try {
      emitParticipantPreferences();
    } catch (e) {}
  });

  // emit when tts toggled
  tts.addEventListener("change", () => {
    try {
      emitParticipantPreferences();
    } catch (e) {}
  });

  // restore
  if (localStorage.getItem("aiHubEnabled") === "1") {
    toggle.checked = true;
    settings.style.display = "block";
    // notify server of current preference on load
    try {
      emitParticipantPreferences();
    } catch (e) {}
  }

  // Enable summary by default (no UI button). Notify server once hub is created.
  try {
    const roomId = document?.body?.dataset?.roomId || null;
    try {
      if (socket && socket.connected) {
        socket.emit("summary:enabled", { roomId });
      } else {
        // fallback: dispatch window event for room-level bridge
        window.dispatchEvent(
          new CustomEvent("ai:summary:enabled", { detail: { roomId } }),
        );
      }
    } catch (e) {}
    // suppressed toast: avoid showing toasts in meeting room UI
    console.debug("Intelligent summary enabled for this meeting");
  } catch (e) {}

  // expose a small API for other modules to read settings
  window.AI_HUB = {
    isEnabled: () => !!toggle.checked,
    getSourceLang: () => source.value,
    getTargetLang: () => target.value || null,
    isTtsEnabled: () => !!tts.checked,
    sendTranscribeRequest: sendTranscribeRequest,
  };

  // Listen for ack from the meeting socket (forwarded via room-logic)
  try {
    window.addEventListener("ai:participant-preferences:ack", (ev) => {
      try {
        const s = (ev && ev.detail) || {};
        // update UI to reflect server-accepted state
        try {
          if (typeof s.translationEnabled !== "undefined")
            toggle.checked = !!s.translationEnabled;
          if (s.outputLang && target) target.value = s.outputLang;
        } catch (e) {}
      } catch (e) {}
    });
  } catch (e) {}
}

function ensureCaptionElement(speakerId, speakerName) {
  const id = `ai-caption-${speakerId || "local"}`;
  let el = document.getElementById(id);
  if (el) return el;
  el = document.createElement("div");
  el.id = id;
  el.style.position = "fixed";
  el.style.left = "50%";
  el.style.transform = "translateX(-50%)";
  el.style.bottom = "10%";
  el.style.maxWidth = "70%";
  el.style.background = "rgba(0,0,0,0.6)";
  el.style.color = "#fff";
  el.style.padding = "8px 12px";
  el.style.borderRadius = "6px";
  el.style.fontSize = "16px";
  el.style.textAlign = "center";
  el.style.zIndex = 99999;
  el.style.display = "none";
  el.setAttribute("data-speaker-name", speakerName || "");
  document.body.appendChild(el);
  return el;
}

function showInterimCaption(speakerId, text, speakerName) {
  const el = ensureCaptionElement(speakerId, speakerName);
  el.innerText = text || "";
  el.style.display = text && text.trim() ? "block" : "none";
}

function commitFinalCaption(speakerId, text, speakerName) {
  // hide interim
  const el = ensureCaptionElement(speakerId, speakerName);
  el.style.display = "none";

  // append to transcript sidebar if exists
  const transcriptContainer = document.querySelector(".transcript-entries");
  if (transcriptContainer) {
    const node = document.createElement("div");
    node.style.padding = "6px 8px";
    node.style.borderBottom = "1px solid rgba(255,255,255,0.06)";
    node.innerHTML = `<strong style="display:block">${speakerName || "Speaker"}</strong><div>${escapeHtml(
      text,
    )}</div>`;
    transcriptContainer.appendChild(node);
  }
}

function escapeHtml(unsafe) {
  return unsafe
    ? unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;")
    : "";
}

function showToast(msg, ttl = 4000) {
  try {
    const id = "ai-hub-toast";
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("div");
      el.id = id;
      el.style.position = "fixed";
      el.style.right = "20px";
      el.style.bottom = "20px";
      el.style.background = "rgba(0,0,0,0.85)";
      el.style.color = "#fff";
      el.style.padding = "10px 14px";
      el.style.borderRadius = "8px";
      el.style.zIndex = 20000;
      el.style.boxShadow = "0 6px 20px rgba(0,0,0,0.4)";
      document.body.appendChild(el);
    }
    el.textContent = msg || "";
    el.style.display = "block";
    setTimeout(() => {
      try {
        el.style.display = "none";
      } catch (e) {}
    }, ttl);
  } catch (e) {}
}

async function sendTranscribeRequest({
  text,
  isFinal = true,
  lang = "ar",
  outputLang = null,
  roomId = null,
  speaker = null,
  userId = null,
}) {
  try {
    const socketId = (socket && socket.id) || null;
    const body = {
      text,
      lang,
      outputLang,
      roomId,
      speaker,
      userId,
      isFinal,
      socketId,
      private: true, // always request private transcription when sent from AI Hub
    };

    const resp = await fetch("/api/transcribe-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await resp.json().catch(() => null);
    return j;
  } catch (err) {
    console.warn("sendTranscribeRequest error", err);
    return null;
  }
}

// Listen to socket events addressed to this client
function attachSocketListeners() {
  if (!socket) return;
  socket.on("transcript:final", (payload) => {
    try {
      if (!payload) return;
      const speaker = payload.speaker_name || payload.user_id || "Speaker";
      // If payload marked private, only show to origin socket
      const isPrivate =
        payload.is_private === true || payload.isPrivate === true;
      if (
        isPrivate &&
        socket &&
        payload.origin_socket &&
        socket.id !== payload.origin_socket
      ) {
        return;
      }

      const targetLang =
        window.AI_HUB && window.AI_HUB.getTargetLang
          ? window.AI_HUB.getTargetLang()
          : null;
      const hasTranslated =
        payload.translated_text && String(payload.translated_text).trim();

      if (targetLang && hasTranslated) {
        // show translated
        commitFinalCaption(
          payload.user_id || "local",
          payload.translated_text,
          speaker + " (translated)",
        );
        // optionally synthesize TTS for translated text
        if (
          window.AI_HUB &&
          window.AI_HUB.isTtsEnabled &&
          window.AI_HUB.isTtsEnabled()
        ) {
          try {
            const utter = new SpeechSynthesisUtterance(payload.translated_text);
            utter.lang = payload.target_language || targetLang || "en-US";
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utter);
          } catch (e) {}
        }
      } else {
        // show original
        commitFinalCaption(
          payload.user_id || "local",
          payload.text || "",
          speaker,
        );
        if (
          window.AI_HUB &&
          window.AI_HUB.isTtsEnabled &&
          window.AI_HUB.isTtsEnabled()
        ) {
          try {
            const utter = new SpeechSynthesisUtterance(payload.text || "");
            utter.lang = payload.language || "ar" || "ar";
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utter);
          } catch (e) {}
        }
      }
    } catch (e) {}
  });
  // Per-listener translated payloads (server emits only to sockets that requested translation)
  socket.on("transcript:translated", (payload) => {
    try {
      if (!payload) return;
      const speaker = payload.speaker_name || payload.user_id || "Speaker";
      const translated =
        payload.translated_text ||
        payload.translatedText ||
        payload.translated ||
        null;
      const original = payload.original_text || payload.text || null;
      if (!translated && !original) return;

      // show translated caption
      commitFinalCaption(
        payload.user_id || "local",
        translated || original,
        speaker + (translated ? " (translated)" : ""),
      );

      // optionally synthesize TTS if enabled in AI hub
      if (
        window.AI_HUB &&
        window.AI_HUB.isTtsEnabled &&
        window.AI_HUB.isTtsEnabled()
      ) {
        try {
          const utter = new SpeechSynthesisUtterance(
            translated || original || "",
          );
          utter.lang =
            payload.target_language ||
            (window.AI_HUB.getTargetLang && window.AI_HUB.getTargetLang()) ||
            "en-US";
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utter);
        } catch (e) {}
      }
    } catch (e) {}
  });
}

// Init on DOM ready
if (
  document.readyState === "complete" ||
  document.readyState === "interactive"
) {
  createHub();
  attachSocketListeners();
} else {
  window.addEventListener("DOMContentLoaded", () => {
    createHub();
    attachSocketListeners();
  });
}

export default {
  createHub,
  sendTranscribeRequest,
};
