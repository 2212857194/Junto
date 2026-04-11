// Meeting room client logic - Phase 1 (Pre-Join, Join flow, Media controls)
(function () {
  try {
    console.log("[room-logic] loaded");
    window.__roomLogicLoaded = true;
  } catch (e) {}

  // prejoin/init diagnostics removed — restoring original behavior
  // create socket but do not auto-connect until user joins
  const socket = io({ autoConnect: false });
  // expose socket for debugging/testing in browser console: window.__meetingSocket
  try {
    window.__meetingSocket = socket;
  } catch (e) {}

  // Bridge AI participant preference events from AI UI to the meeting socket
  try {
    window.addEventListener("ai:participant-preferences", (ev) => {
      try {
        const prefs = (ev && ev.detail) || {};
        // Ensure roomId present
        if (!prefs.roomId)
          prefs.roomId = document?.body?.dataset?.roomId || null;
        if (socket && socket.connected) {
          socket.emit("participant:preferences", prefs);
        } else {
          // store on window to emit once socket connects
          window.__pendingAiPrefs = prefs;
        }
      } catch (e) {}
    });

    // forward server ack back to AI UI
    socket.on("participant:preferences:ack", (payload) => {
      try {
        window.dispatchEvent(
          new CustomEvent("ai:participant-preferences:ack", {
            detail: payload,
          }),
        );
      } catch (e) {}
    });
    // Emit any pending AI prefs once socket connects
    socket.on("connect", () => {
      try {
        if (window.__pendingAiPrefs) {
          try {
            socket.emit("participant:preferences", window.__pendingAiPrefs);
          } catch (e) {}
          try {
            window.__pendingAiPrefs = null;
          } catch (e) {}
        }
      } catch (e) {}
    });
  } catch (e) {}

  // direct join fallback removed — restoring original behavior

  // Resolve and return a stable identity object (registered or guest).
  // This was moved into a function to avoid early returns from the module scope.
  function syncUserIdentity() {
    try {
      const g = window.__authUser || null;
      if (g && (g.id || g.user_id || g.email || g.name)) {
        __identity = {
          id: g.id || g.user_id || String(g.email || g.name || Math.random()),
          name:
            g.name || g.full_name || g.displayName || g.user_name || "Guest",
          avatar: g.avatar || g.picture || null,
          role: g.role || "participant",
          user_type: g.role
            ? g.role === "guest"
              ? "guest"
              : "registered"
            : "registered",
        };
        // do NOT persist registered user id into the guest session storage
        return __identity;
      }

      // 2) fallback to a persisted session id (guest). Use UUID v4 to match DB uuid column.
      try {
        function uuidv4() {
          try {
            if (typeof crypto !== "undefined" && crypto.getRandomValues) {
              const buf = new Uint8Array(16);
              crypto.getRandomValues(buf);
              buf[6] = (buf[6] & 0x0f) | 0x40;
              buf[8] = (buf[8] & 0x3f) | 0x80;
              const hex = Array.from(buf)
                .map((b) => b.toString(16).padStart(2, "0"))
                .join("");
              return (
                hex.slice(0, 8) +
                "-" +
                hex.slice(8, 12) +
                "-" +
                hex.slice(12, 16) +
                "-" +
                hex.slice(16, 20) +
                "-" +
                hex.slice(20)
              );
            }
          } catch (e) {}
          return (
            "00000000-0000-4000-8000-" +
            Math.random().toString(16).slice(2, 14).padEnd(12, "0")
          );
        }

        let sid = localStorage.getItem("junto_session_id");
        if (!sid) {
          sid = uuidv4();
          localStorage.setItem("junto_session_id", sid);
        }
        __identity = {
          id: sid,
          name: document.getElementById("room-title")?.innerText || "Guest",
          avatar: null,
          role: "guest",
          user_type: "guest",
        };
        return __identity;
      } catch (e) {
        // last-resort generated identity (in-memory only)
        const fallbackId =
          "00000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14);
        __identity = {
          id: fallbackId,
          name: document.getElementById("room-title")?.innerText || "Guest",
          avatar: null,
          role: "guest",
          user_type: "guest",
        };
        return __identity;
      }
    } catch (e) {
      try {
        const fallbackId =
          "00000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14);
        __identity = {
          id: fallbackId,
          name: document.getElementById("room-title")?.innerText || "Guest",
          avatar: null,
          role: "guest",
        };
      } catch (e2) {
        __identity = {
          id: "00000000-0000-4000-8000-000000000000",
          name: document.getElementById("room-title")?.innerText || "Guest",
          avatar: null,
          role: "guest",
        };
      }
      return __identity;
    }
  }

  // initialize identity now so other code can read `__identity` synchronously
  try {
    syncUserIdentity();
  } catch (e) {}

  // Local speech recognition (interim display) state
  let __localRecognition = null;
  let __localRecognizing = false;
  let __localInterimTimeout = null;
  // hand raised local state
  let __handRaised = false;

  function showInterimText(text, speaker = "P") {
    try {
      let el = document.getElementById("interim-box");
      if (!el) {
        el = document.createElement("div");
        el.id = "interim-box";
        el.style.position = "fixed";
        el.style.right = "24px";
        el.style.bottom = "260px";
        el.style.padding = "10px 14px";
        el.style.background = "rgba(0,0,0,0.75)";
        el.style.color = "#fff";
        el.style.borderRadius = "8px";
        el.style.zIndex = 4500;
        el.style.maxWidth = "320px";
        el.style.fontSize = "14px";
        document.body.appendChild(el);
      }
      el.innerText = `${speaker}: ${text}`;
      // clear previous timeout
      if (__localInterimTimeout) clearTimeout(__localInterimTimeout);
      __localInterimTimeout = setTimeout(() => {
        try {
          el.remove();
        } catch (e) {}
      }, 3500);
    } catch (e) {}
  }

  function startLocalRecognition() {
    if (__localRecognizing) return;
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("SpeechRecognition API not supported in this browser");
      return;
    }
    // Do not start local recognition if user has no active microphone track
    try {
      if (
        !localStream ||
        !localStream.getAudioTracks ||
        !localStream.getAudioTracks().length ||
        !localStream.getAudioTracks()[0].enabled
      ) {
        alert(
          "Microphone is not available or muted. Enable your mic to use Transcribe.",
        );
        return;
      }
    } catch (e) {}
    try {
      __localRecognition = new SpeechRecognition();
      __localRecognition.lang = "ar";
      __localRecognition.interimResults = true;
      __localRecognition.continuous = true;

      __localRecognition.onstart = () => {
        __localRecognizing = true;
        console.log("Local recognition started");
      };

      __localRecognition.onerror = (ev) => {
        console.warn("Local recognition error", ev);
      };

      __localRecognition.onresult = (ev) => {
        try {
          let interim = "";
          let final = "";
          for (let i = ev.resultIndex; i < ev.results.length; ++i) {
            const res = ev.results[i];
            if (res.isFinal) final += res[0].transcript;
            else interim += res[0].transcript;
          }
          if (interim && interim.trim()) {
            showInterimText(interim, "P");
          }
          if (final && final.trim()) {
            // emit final transcript to server for persistence/translation
            try {
              const speakerName = (__identity && __identity.name) || "P";
              socket.emit("transcript:final", {
                roomId,
                text: final.trim(),
                language: "ar",
                speaker: speakerName,
              });
            } catch (e) {}
          }
        } catch (e) {
          console.warn("recognition onresult error", e);
        }
      };

      __localRecognition.onend = () => {
        __localRecognizing = false;
        console.log("Local recognition ended");
      };

      __localRecognition.start();
    } catch (e) {
      console.warn("startLocalRecognition failed", e);
    }
  }

  function stopLocalRecognition() {
    try {
      if (__localRecognition) {
        __localRecognition.stop();
        __localRecognition = null;
      }
      __localRecognizing = false;
    } catch (e) {}
  }

  const app = document.getElementById("app");
  const roomId =
    (app && app.dataset && app.dataset.roomId) ||
    new URL(window.location.href).searchParams.get("room") ||
    "";

  const stage = document.getElementById("video-stage");
  const tiles = document.getElementById("tiles");
  const primary = document.getElementById("primary-content");
  const panelContainer = document.getElementById("panel-container");
  // Pre-create chat panel now that panelContainer is available
  try {
    const panel = ensurePanel("chat-panel", "Chat");
    // clear non-header children but preserve panel-header for consistent layout
    try {
      const header = panel.querySelector(".panel-header");
      Array.from(panel.children).forEach((ch) => {
        if (ch !== header) ch.remove();
      });
    } catch (e) {}

    const list = document.createElement("div");
    list.id = "chat-list";
    list.className = "chat-list";
    list.style.padding = "8px";
    list.style.maxHeight = "360px";
    list.style.overflowY = "auto";
    panel.appendChild(list);

    const form = document.createElement("div");
    form.className = "chat-form";
    form.style.display = "flex";
    form.style.gap = "8px";
    form.innerHTML = `<input id="chat-input" placeholder="Type a message" style="flex:1;padding:8px;border:1px solid #444;border-radius:4px;" /><button id="chat-send" class="btn">Send</button>`;
    panel.appendChild(form);

    panel.style.width = "320px";
    panel.style.right = "24px";
    panel.style.bottom = "24px";
    panel.style.position = "fixed";

    // request history
    try {
      socket.emit("room:chat:history", { roomId });
    } catch (e) {}

    panel.querySelector("#chat-send").addEventListener("click", () => {
      const input = panel.querySelector("#chat-input");
      const txt = (input.value || "").trim();
      if (!txt) return;
      socket.emit("room:chat:message", { roomId, message_text: txt });
      input.value = "";
    });
  } catch (e) {
    console.warn("init chat panel failed", e);
  }
  const participantsBtn = document.getElementById("participants-btn");
  const layoutBtn = document.getElementById("layout-btn");
  const layoutMenu = document.getElementById("layout-menu");
  const statsPanel = document.getElementById("stats-panel");

  // Prejoin elements
  const prejoinModal = document.getElementById("prejoin-modal");
  const previewVideo = document.getElementById("preview-video");
  const videoSelect = document.getElementById("video-devices");
  const audioSelect = document.getElementById("audio-devices");
  const outputSelect = document.getElementById("output-devices");
  const pjJoinBtn = document.getElementById("pj-join");
  const pjToggleCam = document.getElementById("pj-toggle-cam");
  const pjToggleMic = document.getElementById("pj-toggle-mic");
  const audioLevelEl = document.getElementById("audio-level");

  let previewStream = null;
  let localStream = window.__prejoinStream || null;
  let audioCtx = null;
  let analyser = null;
  let raf = null;

  // Helpers
  function setPreviewVisible(visible) {
    if (!previewVideo) return;
    previewVideo.style.display = visible ? "block" : "none";
    const ph = document.getElementById("preview-placeholder");
    if (ph) ph.style.display = visible ? "none" : "flex";
  }

  async function enumerateDevices() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videos = devices.filter((d) => d.kind === "videoinput");
      const audios = devices.filter((d) => d.kind === "audioinput");
      const outputs = devices.filter((d) => d.kind === "audiooutput");

      videoSelect.innerHTML = "";
      videos.forEach((d) => {
        const opt = document.createElement("option");
        opt.value = d.deviceId;
        opt.text = d.label || `Camera ${videoSelect.length + 1}`;
        videoSelect.appendChild(opt);
      });

      audioSelect.innerHTML = "";
      audios.forEach((d) => {
        const opt = document.createElement("option");
        opt.value = d.deviceId;
        opt.text = d.label || `Microphone ${audioSelect.length + 1}`;
        audioSelect.appendChild(opt);
      });

      outputSelect.innerHTML = "";
      outputs.forEach((d) => {
        const opt = document.createElement("option");
        opt.value = d.deviceId;
        opt.text = d.label || `Speaker ${outputSelect.length + 1}`;
        outputSelect.appendChild(opt);
      });
    } catch (e) {
      console.warn("enumerateDevices failed:", e);
    }
  }

  async function startPreview(constraints = {}) {
    stopPreview();
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      previewStream = stream;
      previewVideo.srcObject = stream;
      setPreviewVisible(true);
      pjJoinBtn.disabled = false;
      // clear any previous prejoin error
      showPrejoinError(null);
      startAudioMeter(stream);
    } catch (e) {
      console.warn("startPreview failed:", e);
      // If preview failed (permissions denied or no devices), do not block joining.
      // Allow the user to join with audio/video disabled and show a helpful message.
      previewStream = null;
      setPreviewVisible(false);
      pjJoinBtn.disabled = false;
      if (e && e.name === "NotAllowedError") {
        showPrejoinError(
          "Camera/microphone permission denied. You will join without audio/video.",
        );
      } else if (e && e.name === "NotFoundError") {
        showPrejoinError(
          "No camera/microphone found. You will join without audio/video.",
        );
      } else {
        showPrejoinError(
          "Unable to access camera/microphone. You will join without audio/video.",
        );
      }
    }
  }

  function stopPreview() {
    if (previewStream) {
      previewStream.getTracks().forEach((t) => t.stop());
      previewStream = null;
    }
    if (audioCtx) {
      try {
        audioCtx.close();
      } catch (e) {}
      audioCtx = null;
      analyser = null;
    }
    if (raf) cancelAnimationFrame(raf);
  }

  function startAudioMeter(stream) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      function tick() {
        analyser.getByteTimeDomainData(data);
        // compute RMS
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const pct = Math.min(1, rms * 4);
        audioLevelEl.style.width = Math.max(2, pct * 100) + "%";
        raf = requestAnimationFrame(tick);
      }
      tick();
    } catch (e) {
      // ignore
    }
  }

  function applyOutputDeviceToPreview(deviceId) {
    if (typeof previewVideo.setSinkId === "function") {
      previewVideo
        .setSinkId(deviceId)
        .catch((e) => console.warn("setSinkId failed", e));
    }
  }

  // Prejoin UI wiring
  async function initPrejoin() {
    console.log("[room-logic] initPrejoin start");
    await enumerateDevices();

    // choose default constraints
    const videoId = videoSelect.value || undefined;
    const audioId = audioSelect.value || undefined;
    // attempt a preview if localStream not present
    if (!localStream) {
      startPreview({
        video: videoId ? { deviceId: { exact: videoId } } : true,
        audio: audioId ? { deviceId: { exact: audioId } } : true,
      });
    } else {
      // reuse existing stream
      previewStream = localStream;
      previewVideo.srcObject = localStream;
      setPreviewVisible(true);
      pjJoinBtn.disabled = false;
      startAudioMeter(localStream);
    }

    videoSelect.addEventListener("change", () => {
      startPreview({
        video: { deviceId: { exact: videoSelect.value } },
        audio: audioSelect.value
          ? { deviceId: { exact: audioSelect.value } }
          : true,
      });
    });
    audioSelect.addEventListener("change", () => {
      startPreview({
        video: videoSelect.value
          ? { deviceId: { exact: videoSelect.value } }
          : true,
        audio: { deviceId: { exact: audioSelect.value } },
      });
    });
    outputSelect.addEventListener("change", () =>
      applyOutputDeviceToPreview(outputSelect.value),
    );

    pjToggleCam.addEventListener("click", () => {
      if (!previewStream) return;
      const vt = previewStream.getVideoTracks()[0];
      if (vt) {
        vt.enabled = !vt.enabled;
        pjToggleCam.classList.toggle("off", !vt.enabled);
      }
    });
    pjToggleMic.addEventListener("click", () => {
      if (!previewStream) return;
      const at = previewStream.getAudioTracks()[0];
      if (at) {
        at.enabled = !at.enabled;
        pjToggleMic.classList.toggle("off", !at.enabled);
      }
    });

    if (pjJoinBtn) {
      pjJoinBtn.addEventListener("click", async (evt) => {
        try {
          evt && evt.preventDefault && evt.preventDefault();
        } catch (e) {}
        try {
          console.log("PJ Join clicked", { previewStream });
          pjJoinBtn.disabled = true;
        } catch (e) {}
        // persist preview stream as prejoin stream for reuse if available
        if (previewStream) {
          // stop any existing global streams to avoid multiple captures
          if (
            window.__prejoinStream &&
            window.__prejoinStream !== previewStream
          ) {
            try {
              window.__prejoinStream.getTracks().forEach((t) => t.stop());
            } catch (e) {}
          }
          window.__prejoinStream = previewStream;
          localStream = previewStream;
        } else {
          // join without local media (audio/video off)
          window.__prejoinStream = null;
          localStream = null;
        }

        // close prejoin modal
        try {
          prejoinModal.style.display = "none";
        } catch (e) {}

        // attach local tile to UI: stream if available, otherwise placeholder
        const localTile = createTile("local", "You");
        if (localStream) {
          attachStream(localTile, localStream);
        } else {
          const displayName =
            document.getElementById("room-title")?.innerText || "You";
          const initials = getInitials(displayName);
          const color = getColorForName(displayName);
          showPlaceholder(localTile, initials, color);
        }

        // finally connect socket
        try {
          console.log("connecting socket...");
          socket.connect();
        } catch (e) {
          console.warn("socket.connect failed", e);
          try {
            pjJoinBtn.disabled = false;
          } catch (er) {}
        }
      });
    } else {
      // fallback: delegate clicks on document for dynamically-added button
      document.addEventListener("click", (ev) => {
        const target = ev.target || ev.srcElement;
        if (
          target &&
          (target.id === "pj-join" ||
            (target.closest && target.closest("#pj-join")))
        ) {
          ev.preventDefault && ev.preventDefault();
          try {
            console.log("Delegated PJ Join clicked");
          } catch (e) {}
          try {
            socket.connect();
          } catch (e) {
            console.warn(e);
          }
        }
      });
    }
  }

  // If the user already has a prejoin stream (e.g., from prejoin flow), skip modal
  // If the user already has a prejoin stream (e.g., from prejoin flow), skip modal
  document.addEventListener("DOMContentLoaded", async () => {
    // ensure identity resolved once on mount
    try {
      syncUserIdentity();
    } catch (e) {}
    try {
      if (window.__prejoinStream) {
        localStream = window.__prejoinStream;
        // hide prejoin modal
        if (prejoinModal) prejoinModal.style.display = "none";
        const localTile = createTile("local", "You");
        attachStream(localTile, localStream);
        socket.connect();
      } else {
        // show modal and init
        if (prejoinModal) prejoinModal.style.display = "flex";
        await initPrejoin();
      }
    } catch (e) {
      console.warn(e);
    }
    // ensure primary-content visibility reflects current children
    try {
      updatePrimaryVisibility();
      // ensure no side panels are visible on initial load; panels should only open via explicit buttons
      try {
        closeAllSidePanels();
      } catch (e) {}
    } catch (e) {}
  });

  // persistent peerId helper
  function ensurePeerId() {
    let peerId = window.__peerId || null;
    try {
      if (!peerId && typeof crypto !== "undefined" && crypto.randomUUID)
        peerId = crypto.randomUUID();
    } catch (e) {}
    if (!peerId) peerId = "peer-" + Math.random().toString(36).slice(2, 10);
    window.__peerId = peerId;
    return peerId;
  }

  // --- UI helpers for tiles and streams (kept small) ---
  // Adjust tiles grid to adapt to number of visible participants
  function adjustTilesGrid() {
    try {
      const children = Array.from(tiles.children).filter(
        (ch) => ch.id && ch.id.startsWith("tile-"),
      );
      // exclude local placeholder when counting layout if primary is used
      const count = children.length;
      let cols = 1;
      if (count <= 1) cols = 1;
      else if (count <= 4) cols = 2;
      else if (count <= 9) cols = 3;
      else cols = Math.ceil(Math.sqrt(count));
      tiles.style.display = "grid";
      tiles.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
      tiles.style.gridAutoRows = "minmax(120px, 1fr)";
      tiles.style.gap = "8px";
    } catch (e) {}
  }
  function createTile(id, name) {
    let el = document.getElementById("tile-" + id);
    if (el) return el;
    el = document.createElement("div");
    el.className = "tile";
    el.id = "tile-" + id;
    // store canonical id as data attribute for later lookup
    try {
      el.dataset.canonicalId = id;
      el.dataset.peerIds = "";
    } catch (e) {}
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    overlay.innerText = name || "Unknown";
    el.appendChild(overlay);
    // stats overlay
    const statsEl = document.createElement("div");
    statsEl.className = "stats";
    statsEl.innerText = "";
    el.appendChild(statsEl);
    tiles.appendChild(el);
    try {
      adjustTilesGrid();
    } catch (e) {}
    return el;
  }

  // Merge .title content from one tile into another and remove the source tile.
  function mergeTitleContent(srcId, dstId) {
    try {
      const src = document.getElementById("tile-" + srcId);
      const dst = document.getElementById("tile-" + dstId);
      if (!src || !dst) return false;
      // prefer .title child if present
      const srcTitle = src.classList.contains("title")
        ? src
        : src.querySelector(".title") || src;
      const dstTitle = dst.classList.contains("title")
        ? dst
        : dst.querySelector(".title") || dst;

      // move children from srcTitle to dstTitle
      while (srcTitle && srcTitle.firstChild) {
        try {
          dstTitle.appendChild(srcTitle.firstChild);
        } catch (e) {
          // if append fails, break to avoid infinite loop
          break;
        }
      }

      // remove the now-empty source tile
      try {
        src.remove();
      } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  // small helpers for placeholder tile when local media is not available
  function getInitials(name) {
    if (!name) return "U";
    try {
      return name
        .split(" ")
        .map((s) => s[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
    } catch (e) {
      return "U";
    }
  }

  function getColorForName(name) {
    // deterministic HSL color from name
    let h = 210;
    try {
      let hash = 0;
      for (let i = 0; i < (name || "").length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
        hash = hash & hash;
      }
      h = Math.abs(hash) % 360;
    } catch (e) {}
    return `hsl(${h}deg 50% 40%)`;
  }

  function attachStream(tileEl, stream) {
    // Prefer placing video inside any existing .title element that bears the same tile id
    try {
      const video = document.createElement("video");
      video.autoplay = true;
      video.playsInline = true;
      video.muted = stream === localStream;
      try {
        video.srcObject = stream;
      } catch (e) {
        video.src = URL.createObjectURL(stream);
      }
      // mark video with participant id for deduplication
      try {
        const pid = tileEl.id || "";
        video.dataset.participant = pid;
      } catch (e) {}

      // locate preferred container: either an element with class 'title' and matching id,
      // or a .title child inside the tile, otherwise fall back to tileEl itself
      let target = null;
      try {
        // element with class 'title' that has the same id (some templates render the name elsewhere)
        target = document.querySelector(`#${tileEl.id}.title`);
      } catch (e) {}
      if (!target) {
        try {
          target = tileEl.querySelector(".title");
        } catch (e) {}
      }
      if (!target) target = tileEl;

      // clear target and attach video
      try {
        target.innerHTML = "";
        target.appendChild(video);
      } catch (e) {
        // fallback: append to tileEl
        try {
          tileEl.innerHTML = "";
          tileEl.appendChild(video);
        } catch (er) {}
      }

      // remove any other video elements tagged with same participant id that are not the one we just added
      try {
        const all = document.querySelectorAll(
          `video[data-participant="${tileEl.id}"]`,
        );
        all.forEach((v) => {
          if (v === video) return;
          try {
            const parent = v.parentElement;
            if (parent) parent.removeChild(v);
          } catch (e) {}
        });
      } catch (e) {}
      return;
    } catch (e) {
      // if anything fails, fallback to simple attach
      try {
        tileEl.innerHTML = "";
        const video = document.createElement("video");
        video.autoplay = true;
        video.playsInline = true;
        try {
          video.srcObject = stream;
        } catch (er) {
          video.src = URL.createObjectURL(stream);
        }
        tileEl.appendChild(video);
      } catch (er) {}
    }
  }

  function showPlaceholder(tileEl, initials, color) {}

  // --- Peer connection state ---
  const pcs = new Map(); // map remoteSocketId -> RTCPeerConnection
  const remoteStreams = new Map(); // map remoteSocketId -> MediaStream
  // map remote socketId or peerId -> canonical participant id (user_id or guest_session_id)
  const participantIdMap = new Map();
  let justJoined = false;
  let mySocketId = null;
  const statsMap = new Map(); // remoteSocketId -> { prevBytesReceived, prevBytesSent, lastUpdated }
  let statsInterval = null;

  function startStatsPolling() {
    if (statsInterval) return;
    statsInterval = setInterval(pollStats, 2500);
  }

  function stopStatsPolling() {
    if (statsInterval) clearInterval(statsInterval);
    statsInterval = null;
    statsMap.clear();
  }

  async function pollStats() {
    try {
      const overall = [];
      for (const [id, pc] of pcs.entries()) {
        try {
          const stats = await pc.getStats();
          let rtt = null;
          let bytesReceived = 0;
          let bytesSent = 0;
          let packetsLost = 0;
          stats.forEach((report) => {
            if (report.type === "candidate-pair" && report.selected) {
              if (report.currentRoundTripTime)
                rtt = report.currentRoundTripTime;
            }
            if (report.type === "inbound-rtp") {
              if (report.bytesReceived)
                bytesReceived = Number(report.bytesReceived);
              if (report.packetsLost)
                packetsLost = Number(report.packetsLost || 0);
            }
            if (report.type === "outbound-rtp") {
              if (report.bytesSent) bytesSent = Number(report.bytesSent);
            }
          });

          const prev = statsMap.get(id) || {
            prevBytesReceived: 0,
            prevBytesSent: 0,
            ts: Date.now(),
          };
          const now = Date.now();
          const deltaSec = Math.max(0.5, (now - (prev.ts || now)) / 1000);
          const recvBps = Math.max(
            0,
            (bytesReceived - (prev.prevBytesReceived || 0)) / deltaSec,
          );
          const sendBps = Math.max(
            0,
            (bytesSent - (prev.prevBytesSent || 0)) / deltaSec,
          );
          statsMap.set(id, {
            prevBytesReceived: bytesReceived,
            prevBytesSent: bytesSent,
            ts: now,
          });

          // update per-tile stats overlay
          const tile = document.getElementById("tile-" + id);
          if (tile) {
            const s = tile.querySelector(".stats");
            if (s) {
              s.innerText = `RTT: ${rtt ? Math.round(rtt * 1000) + "ms" : "-"} \nRecv: ${formatBps(recvBps)} \nSend: ${formatBps(sendBps)} \nLost: ${packetsLost}`;
            }
          }

          overall.push({ id, rtt, recvBps, sendBps, packetsLost });
        } catch (e) {
          // skip per-pc errors
        }
      }

      // update global stats panel
      const sc = document.getElementById("stats-content");
      if (sc) {
        if (overall.length === 0) sc.innerText = "No active peer connections";
        else {
          sc.innerHTML = overall
            .map(
              (o) =>
                `${o.id}: RTT ${o.rtt ? Math.round(o.rtt * 1000) + "ms" : "-"}, Recv ${formatBps(o.recvBps)}, Send ${formatBps(o.sendBps)}, Lost ${o.packetsLost}`,
            )
            .join("<br>");
        }
      }
    } catch (e) {
      console.warn("pollStats error", e);
    }
  }

  function formatBps(bps) {
    if (!bps) return "0 kb/s";
    if (bps > 1e6) return Math.round(bps / 1e6) + " Mb/s";
    if (bps > 1e3) return Math.round(bps / 1e3) + " kb/s";
    return Math.round(bps) + " b/s";
  }

  function showPrejoinError(msg) {
    const el = document.getElementById("prejoin-error");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function showRoomError(msg) {
    const el = document.getElementById("room-error-banner");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.classList.remove("hidden");
    // auto-hide after 8s
    setTimeout(() => {
      el.classList.add("hidden");
    }, 8000);
  }

  function createPeerConnection(remoteSocketId, initiator = false) {
    if (pcs.has(remoteSocketId)) return pcs.get(remoteSocketId);
    // build ICE servers list, include any TURN servers provided by the host
    let iceServers = [{ urls: "stun:stun.l.google.com:19302" }];
    try {
      const winTurns = window.__TURN_SERVERS || window.__TURN || null;
      if (winTurns) {
        if (typeof winTurns === "string") {
          try {
            iceServers = JSON.parse(winTurns);
          } catch (e) {
            /* ignore */
          }
        } else if (Array.isArray(winTurns)) {
          // winTurns may be an array of {urls, username, credential}
          iceServers = winTurns.concat(iceServers);
        }
      }
    } catch (e) {}
    const cfg = { iceServers };
    const pc = new RTCPeerConnection(cfg);

    // add local tracks
    if (localStream) {
      try {
        localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
      } catch (e) {}
    }

    // remote stream container
    const remoteStream = new MediaStream();
    remoteStreams.set(remoteSocketId, remoteStream);

    pc.addEventListener("track", (ev) => {
      try {
        ev.streams && ev.streams[0]
          ? remoteStreams.set(remoteSocketId, ev.streams[0])
          : null;
        // Attach incoming stream to the canonical participant tile (prefer user/guest id)
        let canonicalId =
          participantIdMap.get(remoteSocketId) ||
          participantIdMap.get(String(remoteSocketId));
        // If mapping not found, try to locate a tile that lists this peer/socket id in its dataset
        if (!canonicalId) {
          try {
            const allTiles = Array.from(
              document.querySelectorAll('[id^="tile-"]'),
            );
            for (const t of allTiles) {
              try {
                const peers = (t.dataset.peerIds || "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (peers.includes(String(remoteSocketId))) {
                  canonicalId =
                    t.dataset.canonicalId || t.id.replace(/^tile-/, "");
                  participantIdMap.set(remoteSocketId, canonicalId);
                  break;
                }
              } catch (e) {}
            }
          } catch (e) {}
        }
        if (!canonicalId) canonicalId = remoteSocketId;
        const tile = createTile(canonicalId, "Participant");
        attachStream(
          tile,
          ev.streams && ev.streams[0] ? ev.streams[0] : remoteStream,
        );
        // If there was an old socket-scoped tile for the remoteSocketId that differs from canonical, remove it
        try {
          if (canonicalId !== remoteSocketId) {
            const old = document.getElementById("tile-" + remoteSocketId);
            if (old && old !== tile) old.remove();
          }
        } catch (e) {}
      } catch (e) {
        console.warn("ontrack error", e);
      }
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("webrtc:signal", {
          roomId,
          to: remoteSocketId,
          type: "ice-candidate",
          candidate: event.candidate,
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        try {
          pc.close();
        } catch (e) {}
        pcs.delete(remoteSocketId);
      }
    };

    pcs.set(remoteSocketId, pc);
    // ensure stats polling runs while we have peer connections
    startStatsPolling();
    return pc;
  }

  // socket event handlers (connect lifecycle)
  socket.on("connect", () => {
    const peerId = ensurePeerId();
    const mediaState = {
      audio: !!(
        localStream &&
        localStream.getAudioTracks().length &&
        localStream.getAudioTracks()[0].enabled
      ),
      video: !!(
        localStream &&
        localStream.getVideoTracks().length &&
        localStream.getVideoTracks()[0].enabled
      ),
    };
    // resolve identity: prefer server-resolved socket identity (session-based)
    let displayName = null;
    const localIdObj = syncUserIdentity() || {
      id: null,
      name: null,
      user_type: null,
    };

    // Ask server for resolved identity (ack callback). Timeout 300ms and fall back to local identity.
    try {
      socket
        .timeout(300)
        .emit("request-user-identity", { roomId }, (err, srvId) => {
          let idObj = null;
          try {
            if (!err && srvId && srvId.id) {
              idObj = {
                id: srvId.id,
                name: srvId.name || localIdObj.name || null,
                user_type: srvId.user_type || "registered",
              };
            } else {
              idObj = localIdObj;
            }
          } catch (e) {
            idObj = localIdObj;
          }

          // emit identity first so server can bind socket to user before join handling
          try {
            socket.emit("participant:identity", { roomId, identity: idObj });
            try {
              console.log(
                `[Identity System]: User ${idObj.name} successfully bound to Room ${roomId} with ID ${idObj.id}.`,
              );
            } catch (e) {}
          } catch (e) {}

          // determine displayName strictly from authenticated identity when available
          try {
            if (idObj && idObj.user_type === "registered" && idObj.name) {
              displayName = idObj.name;
            } else if (idObj && idObj.user_type === "guest" && idObj.id) {
              const short = String(idObj.id).slice(-6);
              displayName = `Guest_${short}`;
            }
          } catch (e) {
            displayName = null;
          }

          socket.emit("join-room", {
            roomId,
            peerId,
            displayName: displayName || undefined,
            media: mediaState,
          });
          // request snapshot once connected
          socket.emit("request-participants");
        });
    } catch (e) {
      // If request fails, fall back to local identity immediately
      const idObj = localIdObj;
      try {
        socket.emit("participant:identity", { roomId, identity: idObj });
      } catch (er) {}
      try {
        if (idObj && idObj.user_type === "registered" && idObj.name) {
          displayName = idObj.name;
        } else if (idObj && idObj.user_type === "guest" && idObj.id) {
          const short = String(idObj.id).slice(-6);
          displayName = `Guest_${short}`;
        }
      } catch (er) {
        displayName = null;
      }
      socket.emit("join-room", {
        roomId,
        peerId,
        displayName: displayName || undefined,
        media: mediaState,
      });
      socket.emit("request-participants");
    }
  });

  // mark that we just joined so we can initiate offers to existing participants
  socket.on("connect", () => {
    mySocketId = socket.id;
    justJoined = true;
    showPrejoinError(null);
    showRoomError(null);
  });

  socket.on("meeting:error", (err) => {
    const msg = err && err.message ? err.message : JSON.stringify(err);
    // show inline in prejoin if still visible otherwise banner
    if (prejoinModal && prejoinModal.style.display !== "none") {
      showPrejoinError(msg);
    } else {
      showRoomError(msg);
    }
    try {
      socket.disconnect();
    } catch (e) {}
    if (prejoinModal) prejoinModal.style.display = "flex";
  });

  socket.on("participants-updated", (participants) => {
    // reconcile tiles
    const ids = new Set(
      (participants || []).map((p) => p.peerId || p.socketId || p.id),
    );
    Array.from(tiles.children).forEach((ch) => {
      if (ch.id === "tile-local") return; // keep local
      const tid = ch.id.replace("tile-", "");
      if (!ids.has(tid)) ch.remove();
    });
    (participants || []).forEach((p) => {
      const pid =
        p.peerId ||
        p.socketId ||
        p.id ||
        (p.user && p.user.id) ||
        p.userId ||
        p.peer;
      if (!pid) return;
      const display =
        p.displayName ||
        p.display_name ||
        (p.user &&
          (p.user.displayName || p.user.display_name || p.user.full_name)) ||
        p.userName ||
        p.name ||
        "Guest";
      const tile = createTile(pid, display);
      // populate participantIdMap and annotate tile with associated peer/socket ids
      try {
        const peerIds = new Set();
        if (p.peerId) peerIds.add(String(p.peerId));
        if (p.socketId) peerIds.add(String(p.socketId));
        if (p.userId) peerIds.add(String(p.userId));
        if (p.id) peerIds.add(String(p.id));
        // map each peer/socket id to canonical pid
        peerIds.forEach((x) => {
          if (!x) return;
          participantIdMap.set(x, pid);
        });
        // store list on tile for reverse lookup
        tile.dataset.peerIds = Array.from(peerIds).join(",");
        tile.dataset.canonicalId = pid;
      } catch (e) {}
      // ensure we don't create duplicate tiles for same logical participant
      // If there is an existing tile for a different socket id mapped to same participant, remove it
      try {
        participantIdMap.forEach((canonical, socketKey) => {
          if (canonical === pid && socketKey !== pid) {
            const dup = document.getElementById("tile-" + socketKey);
            if (dup) dup.remove();
          }
        });
      } catch (e) {}
      // show hand raised indicator on tile overlay
      try {
        const overlay = tile.querySelector(".overlay");
        if (overlay) {
          if (p.is_hand_raised || p.isHandRaised || p.handRaised) {
            overlay.innerText = `${display} ✋`;
          } else {
            overlay.innerText = display;
          }
        }
      } catch (e) {}
      // If this participant matches our resolved identity, mark as You
      try {
        if (
          __identity &&
          __identity.id &&
          (String(__identity.id) === String(pid) ||
            pid === window.__peerId ||
            pid === mySocketId)
        ) {
          const overlay = tile.querySelector(".overlay");
          if (overlay) overlay.innerText = `${display} (You)`;
        }
      } catch (e) {}
      if (p.audioEnabled === false || p.videoEnabled === false) {
        const initials =
          (display || "Guest")
            .split(" ")
            .map((s) => s[0])
            .slice(0, 2)
            .join("") || "U";
        showPlaceholder(tile, initials, null);
      }
    });
    try {
      renderParticipantsPanel(participants);
    } catch (e) {}
    // If there is a local title tile and a canonical tile for the authenticated user,
    // merge the title content into the canonical tile to avoid duplicate name-only tiles.
    try {
      mergeTitleContent("local", "a4f4b7dd-bf2a-43f0-9e2e-853dbd81cc92");
    } catch (e) {}
    try {
      adjustTilesGrid();
    } catch (e) {}
  });

  socket.on("room-participants-update", (payload) => {
    // detailed socket list - used by participants panel and for WebRTC signaling
    try {
      const list = payload || [];
      // populate participantIdMap so we can attach streams to canonical tiles
      try {
        participantIdMap.clear();
        (list || []).forEach((p) => {
          const sid = p.socketId || p.socket_id || p.id || p.peer;
          let canonical = null;
          try {
            canonical = p.userId || p.id || p.peerId || p.socketId || p.id;
          } catch (e) {
            canonical = p.peerId || p.socketId || p.id;
          }
          if (sid && canonical) participantIdMap.set(sid, String(canonical));
        });
        // If there are existing socket-scoped tiles with video, migrate them to canonical tiles
        try {
          participantIdMap.forEach((canonical, socketKey) => {
            try {
              if (!canonical) return;
              const oldTile = document.getElementById("tile-" + socketKey);
              const canonicalTile = document.getElementById(
                "tile-" + canonical,
              );
              if (oldTile && canonicalTile && oldTile !== canonicalTile) {
                // move video element if present
                const vid = oldTile.querySelector("video");
                if (vid) {
                  try {
                    // attach to canonical tile (clear first)
                    canonicalTile.innerHTML = "";
                    canonicalTile.appendChild(vid);
                    // ensure overlay/stats exist on canonical tile
                    const overlay = document.createElement("div");
                    overlay.className = "overlay";
                    overlay.innerText =
                      canonicalTile.dataset.canonicalId || "Participant";
                    canonicalTile.prepend(overlay);
                    const statsEl = document.createElement("div");
                    statsEl.className = "stats";
                    canonicalTile.appendChild(statsEl);
                  } catch (e) {}
                }
                // remove old tile
                try {
                  oldTile.remove();
                } catch (e) {}
              }
            } catch (e) {}
          });
        } catch (e) {}
      } catch (e) {}
      // if we just joined, initiate offers to existing participants
      if (justJoined && mySocketId) {
        for (const p of list) {
          const sid = p.socketId || p.socket_id || p.id;
          if (!sid || sid === mySocketId) continue;
          if (pcs.has(sid)) continue;
          try {
            const pc = createPeerConnection(sid, true);
            // create offer
            (async () => {
              try {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                socket.emit("webrtc:signal", {
                  roomId,
                  to: sid,
                  type: "offer",
                  sdp: pc.localDescription,
                });
              } catch (e) {
                console.warn("createOffer failed", e);
              }
            })();
          } catch (e) {
            console.warn("offer init failed", e);
          }
        }
        justJoined = false;
      }
      // update participants panel if visible
      try {
        renderParticipantsPanel(list);
      } catch (e) {}
      // Merge local title into canonical tile if both exist (fix duplicate name-only tile)
      try {
        mergeTitleContent("local", "a4f4b7dd-bf2a-43f0-9e2e-853dbd81cc92");
      } catch (e) {}
      try {
        adjustTilesGrid();
      } catch (e) {}
    } catch (e) {
      console.warn("room-participants-update handler error", e);
    }
  });

  // WebRTC signaling from server
  socket.on("webrtc:signal", async (data) => {
    try {
      const from = data.from || data.fromSocketId || data.fromId;
      if (!from) return;
      const type = data.type || null;
      const pc = createPeerConnection(from, false);

      if (type === "offer" && data.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        // ensure local tracks added
        if (localStream)
          localStream.getTracks().forEach((t) => {
            try {
              pc.addTrack(t, localStream);
            } catch (e) {}
          });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("webrtc:signal", {
          roomId,
          to: from,
          type: "answer",
          sdp: pc.localDescription,
        });
      } else if (type === "answer" && data.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      } else if (type === "ice-candidate" && data.candidate) {
        try {
          await pc.addIceCandidate(data.candidate);
        } catch (e) {
          /* ignore */
        }
      }
    } catch (e) {
      console.warn("webrtc signal handler error", e);
    }
  });

  // Participants panel renderer and UI wiring
  function renderParticipantsPanel(list) {
    try {
      if (!panelContainer) return;
      // ensure panel exists
      let panel = document.getElementById("participants-panel");
      if (!panel) {
        panel = document.createElement("div");
        panel.id = "participants-panel";
        panel.className = "panel participants-panel";
        panel.innerHTML = `
          <div class="panel-header"><h4>Participants</h4>
            <div class="panel-actions"><button class="btn close">✖</button><button id="export-participants" class="btn">Export CSV</button></div>
          </div>
          <div id="participants-list" class="participants-list"></div>
        `;
        // add close handler for exclusive behavior
        panelContainer.appendChild(panel);
        const closeBtn = panel.querySelector(".close");
        if (closeBtn)
          closeBtn.addEventListener("click", () => closeAllSidePanels());
        // export handler
        panel
          .querySelector("#export-participants")
          .addEventListener("click", () => {
            const rows = (list || [])
              .map((p) => {
                const display =
                  p.displayName ||
                  p.display_name ||
                  (p.user &&
                    (p.user.displayName ||
                      p.user.display_name ||
                      p.user.full_name ||
                      p.user.name)) ||
                  p.userName ||
                  p.name ||
                  "Guest";
                return [
                  display,
                  p.peerId || p.socketId || p.id,
                  p.media ? JSON.stringify(p.media) : "",
                ];
              })
              .map((r) => r.join(","));
            const csv = ["Name,Id,Media"].concat(rows).join("\n");
            const blob = new Blob([csv], { type: "text/csv" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "participants.csv";
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
          });
      }

      const listEl = document.getElementById("participants-list");
      if (!listEl) return;
      listEl.innerHTML = "";
      (list || []).forEach((p) => {
        const id = p.peerId || p.socketId || p.id || p.userId || p.peer || "";
        const display =
          p.displayName ||
          p.display_name ||
          (p.user &&
            (p.user.displayName ||
              p.user.display_name ||
              p.user.full_name ||
              p.user.name)) ||
          p.userName ||
          p.name ||
          "Guest";

        const isMe =
          __identity &&
          __identity.id &&
          (String(__identity.id) === String(id) ||
            id === window.__peerId ||
            id === mySocketId);
        const displayLabel = isMe ? display + " (You)" : display;

        const row = document.createElement("div");
        row.className = "participant-row";
        row.id = "participant-row-" + id;
        const mic =
          p.media &&
          (p.media.audio || (p.last_media_state && p.last_media_state.audio))
            ? '<span class="mic on">🎤</span>'
            : '<span class="mic off">🔈</span>';
        const cam =
          p.media &&
          (p.media.video || (p.last_media_state && p.last_media_state.video))
            ? '<span class="cam on">📷</span>'
            : '<span class="cam off">📷</span>';
        const hand =
          p.is_hand_raised || p.isHandRaised || p.handRaised
            ? '<span class="hand">✋</span>'
            : "";
        row.innerHTML = `
          <div class="avatar">${(display || "U")
            .split(" ")
            .map((s) => s[0])
            .slice(0, 2)
            .join("")}</div>
          <div class="meta"><div class="name">${displayLabel}</div><div class="status">${hand}</div></div>
          <div class="p-controls">${mic} ${cam}</div>
        `;
        listEl.appendChild(row);
      });
    } catch (e) {
      console.warn("renderParticipantsPanel error", e);
    }
  }

  if (participantsBtn) {
    participantsBtn.addEventListener("click", () => {
      toggleExclusivePanel(
        "participants-panel",
        () => {
          // request fresh snapshot and show
          try {
            socket.emit("request-participants");
          } catch (e) {}
          // panel will be rendered by room-participants-update
        },
        participantsBtn,
      );
    });
  }

  socket.on("participant:joined", (data) => {
    // show brief highlight
    const tile = createTile(
      data.peerId || data.socketId,
      data.userName || "Guest",
    );
  });

  socket.on("participant:left", (data) => {
    const id = data.peerId || data.socketId;
    const el = document.getElementById("tile-" + id);
    if (el) el.remove();
    // close peer connection if exists
    try {
      const pc = pcs.get(id);
      if (pc) {
        pc.close();
        pcs.delete(id);
      }
      remoteStreams.delete(id);
    } catch (e) {}
    // stop stats polling if no more pcs
    try {
      if (pcs.size === 0) stopStatsPolling();
    } catch (e) {}
  });

  // participant hand updates (show raised hand in participants panel and tile)
  socket.on("participant:hand", (data) => {
    try {
      const id = data.peerId || data.socketId || data.userId;
      const raised = !!data.raised;
      const tile = document.getElementById("tile-" + id);
      if (tile) {
        const overlay = tile.querySelector(".overlay");
        if (overlay) {
          const base = overlay.innerText.replace(/ ✋$/, "");
          overlay.innerText = raised ? base + " ✋" : base;
        }
      }
      const row = document.getElementById("participant-row-" + id);
      if (row) {
        let s = row.querySelector(".status");
        if (!s) {
          s = document.createElement("div");
          s.className = "status";
          row.appendChild(s);
        }
        if (raised) s.innerText = "✋ Raised";
        else s.innerText = "";
      }
    } catch (e) {}
  });

  // basic control wiring (these require localStream from prejoin)
  document.getElementById("leave-btn").addEventListener("click", () => {
    if (localStream) localStream.getTracks().forEach((t) => t.stop());
    try {
      socket.emit("leave-room", { roomId });
    } catch (e) {}
    try {
      socket.disconnect();
    } catch (e) {}
    try {
      // cleanup pcs
      pcs.forEach((pc) => {
        try {
          pc.close();
        } catch (e) {}
      });
      pcs.clear();
      stopStatsPolling();
    } catch (e) {}
    window.location.href = "/";
  });

  document
    .getElementById("mic-btn")
    .addEventListener("click", () => toggleTrack("audio"));
  document
    .getElementById("cam-btn")
    .addEventListener("click", () => toggleTrack("video"));
  document
    .getElementById("share-btn")
    .addEventListener("click", startScreenShare);
  document.getElementById("hand-btn").addEventListener("click", () => {
    try {
      __handRaised = !__handRaised;
      const btn = document.getElementById("hand-btn");
      if (btn) btn.classList.toggle("active", __handRaised);
      socket.emit("raise-hand", { roomId, raised: __handRaised });
    } catch (e) {
      try {
        socket.emit("raise-hand", { roomId });
      } catch (er) {}
    }
  });

  function toggleTrack(kind) {
    if (!localStream) return alert("Local media not available");
    const tracks =
      kind === "audio"
        ? localStream.getAudioTracks()
        : localStream.getVideoTracks();
    if (!tracks || tracks.length === 0)
      return alert(kind + " track not available");
    const t = tracks[0];
    t.enabled = !t.enabled;
    const btn = document.querySelector(`[data-media="${kind}"]`);
    if (!t.enabled) btn.classList.add("off");
    else btn.classList.remove("off");
    // update material icon inside button if present
    try {
      const icon = btn.querySelector(".material-icons");
      if (icon) {
        if (kind === "audio") icon.textContent = t.enabled ? "mic" : "mic_off";
        if (kind === "video")
          icon.textContent = t.enabled ? "videocam" : "videocam_off";
      }
    } catch (e) {}
    socket.emit("participant:preferences", {
      roomId,
      media: { [kind]: t.enabled },
    });
  }

  async function startScreenShare() {
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
      // show locally
      primary.innerHTML = "";
      const vid = document.createElement("video");
      vid.autoplay = true;
      vid.playsInline = true;
      vid.srcObject = s;
      primary.appendChild(vid);

      // share to peers by replacing outgoing video sender track
      const screenTrack = s.getVideoTracks()[0];
      if (screenTrack) {
        // store original tracks to restore later
        const originalVideoTrack =
          localStream && localStream.getVideoTracks()[0];
        pcs.forEach((pc) => {
          try {
            const sender = pc
              .getSenders()
              .find((sd) => sd.track && sd.track.kind === "video");
            if (sender && typeof sender.replaceTrack === "function") {
              sender.replaceTrack(screenTrack);
            }
          } catch (e) {
            console.warn("replaceTrack failed for pc", e);
          }
        });

        socket.emit("layout:change", { roomId, layout: "screen-share" });

        screenTrack.addEventListener("ended", () => {
          // restore original video track to peers
          pcs.forEach((pc) => {
            try {
              const sender = pc
                .getSenders()
                .find((sd) => sd.track && sd.track.kind === "video");
              if (sender && typeof sender.replaceTrack === "function") {
                try {
                  sender.replaceTrack(originalVideoTrack || null);
                } catch (e) {}
              }
            } catch (e) {}
          });
          primary.innerHTML = "";
          primary.appendChild(document.createTextNode("Screen share ended"));
          socket.emit("layout:change", { roomId, layout: "default" });
        });
      }
    } catch (e) {
      console.warn("Screen share cancelled", e);
    }
  }

  // show shared screen in primary for everyone when layout:change indicates screen-share
  socket.on("layout:change", (data) => {
    try {
      if (!data) return;
      const layout = data.layout || data.type || null;
      if (layout === "screen-share") {
        // data.sharer may be provided (peerId/socketId); try to move that tile/video into primary
        const sharer =
          data.sharerId || data.sharer || data.peerId || data.socketId || null;
        // prefer moving video element of tile if found
        let moved = false;
        if (sharer) {
          try {
            const tile = document.getElementById("tile-" + sharer);
            if (tile) {
              const vid = tile.querySelector("video");
              primary.innerHTML = "";
              if (vid) {
                // detach video and append to primary
                try {
                  primary.appendChild(vid);
                  moved = true;
                } catch (e) {
                  // fallback: clone video
                  try {
                    const clone = vid.cloneNode(true);
                    primary.appendChild(clone);
                    moved = true;
                  } catch (er) {}
                }
              } else {
                // if no video element yet, attempt to move entire tile
                try {
                  primary.appendChild(tile);
                  moved = true;
                } catch (e) {}
              }
            }
          } catch (e) {}
        }
        // if nothing moved, show a placeholder message
        if (!moved) {
          primary.innerHTML =
            "<div class='primary-placeholder'>Screen is being shared</div>";
        }
        // ensure primary visible
        updatePrimaryVisibility();
      } else {
        // restore primary to default (clear screen-share)
        try {
          const panel = document.getElementById("whiteboard-panel");
          // if we moved a tile into primary, put it back by re-rendering participants
          primary.innerHTML = "";
          updatePrimaryVisibility();
        } catch (e) {}
      }
    } catch (e) {}
  });

  // request participant snapshot on manual request from panels
  socket.on("connect_error", (err) =>
    console.warn("socket connect error", err),
  );

  // layout menu wiring
  if (layoutBtn && layoutMenu) {
    layoutBtn.addEventListener("click", () => {
      layoutMenu.classList.toggle("hidden");
    });
    layoutMenu.querySelectorAll("button[data-layout]").forEach((b) => {
      b.addEventListener("click", () => {
        const layout = b.dataset.layout;
        // apply class to app
        try {
          stage.classList.remove(
            "layout-grid",
            "layout-speaker",
            "layout-focus",
          );
          stage.classList.add("layout-" + layout);
        } catch (e) {}
        socket.emit("layout:change", { roomId, layout });
        layoutMenu.classList.add("hidden");
      });
    });
  }

  // --- Additional collaborative features: Chat, Notes, Whiteboard, AI (transcript/translate/tts), Reactions ---
  const chatBtn = document.getElementById("chat-btn");
  const notesBtn = document.getElementById("notes-btn");
  const aiBtn = document.getElementById("ai-btn");
  const aiPopup = document.getElementById("ai-popup");
  const transcribeBtn = document.getElementById("transcribe-btn");
  const translateBtn = document.getElementById("translate-btn");
  const summaryBtn = document.getElementById("summary-btn");

  // small utility
  function ensurePanel(id, title) {
    let panel = document.getElementById(id);
    if (!panel) {
      panel = document.createElement("div");
      panel.id = id;
      panel.className = "panel";
      const h = document.createElement("div");
      h.className = "panel-header";
      h.innerHTML = `<h4>${title}</h4><div class="panel-actions"><button class="btn close">✖</button></div>`;
      panel.appendChild(h);
      const closeBtn = h.querySelector(".close");
      closeBtn.addEventListener("click", () => {
        // use exclusive close helper so active states are cleared
        try {
          closeAllSidePanels();
        } catch (e) {
          panel.remove();
        }
      });
      panelContainer.appendChild(panel);
    }
    return panel;
  }

  // show a small transient username label near whiteboard coords (x,y are canvas coords)
  function showWbCursor(x, y, name) {
    try {
      const primaryEl = document.getElementById("primary-content");
      if (!primaryEl) return;
      const rect = primaryEl.getBoundingClientRect();
      const el = document.createElement("div");
      el.className = "wb-cursor-label";
      el.innerText = name || (__identity && __identity.name) || "Anon";
      el.style.position = "absolute";
      el.style.background = "rgba(0,0,0,0.6)";
      el.style.color = "#fff";
      el.style.padding = "2px 6px";
      el.style.fontSize = "12px";
      el.style.borderRadius = "4px";
      el.style.zIndex = 5000;
      // compute absolute position
      el.style.left = rect.left + x + "px";
      el.style.top = rect.top + y + "px";
      document.body.appendChild(el);
      setTimeout(() => {
        try {
          el.remove();
        } catch (e) {}
      }, 1400);
    } catch (e) {}
  }

  // AI panel and helpers
  function showAiPanel(opts = {}) {
    try {
      // close other panels to be exclusive
      closeAllSidePanels();
      let panel = document.getElementById("ai-panel");
      if (panel) panel.remove();
      panel = document.createElement("div");
      panel.id = "ai-panel";
      panel.className = "panel ai-panel";
      panel.style.width = "360px";
      panel.style.right = "24px";
      panel.style.bottom = "24px";
      panel.style.position = "fixed";
      panel.style.direction = "rtl";

      const h = document.createElement("div");
      h.className = "panel-header";
      h.innerHTML = `<h4>المساعد الذكي</h4><div class=\"panel-actions\"><button class=\"btn close\">✖</button><button id=\"ai-send-summary\" class=\"btn\" disabled>إرسال الملخص للمشاركين</button></div>`;
      panel.appendChild(h);
      h.querySelector(".close").addEventListener("click", () => panel.remove());

      const transcripts = document.createElement("div");
      transcripts.id = "ai-transcripts";
      transcripts.style.maxHeight = "320px";
      transcripts.style.overflowY = "auto";
      transcripts.style.padding = "8px";
      transcripts.style.background = "var(--panel)";

      const summaryArea = document.createElement("div");
      summaryArea.id = "ai-summary-area";
      summaryArea.style.padding = "8px";
      summaryArea.innerHTML = `<h5>مسودة الملخص</h5><textarea id=\"ai-summary-editor\" style=\"width:100%;min-height:120px;direction:rtl;\"></textarea>`;

      panel.appendChild(transcripts);
      panel.appendChild(summaryArea);
      panelContainer.appendChild(panel);

      // wire send summary button
      const sendBtn = document.getElementById("ai-send-summary");
      if (sendBtn)
        sendBtn.addEventListener("click", async () => {
          try {
            const content =
              document.getElementById("ai-summary-editor").value || "";
            if (!content) return alert("لا يوجد ملخص لإرساله");
            // best-effort send via API (use copilot summary endpoint)
            await fetch(`/api/v1/ai/copilot/summary`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ roomId, summary: content }),
            });
            alert("تم إرسال الملخص (محاولة أفضل) ");
          } catch (e) {
            console.warn(e);
            alert("فشل إرسال الملخص");
          }
        });

      // if transcribe enabled, ensure local recognition
      try {
        if (opts.transcribe) {
          try {
            startLocalRecognition();
          } catch (e) {}
        } else {
          try {
            stopLocalRecognition();
          } catch (e) {}
        }
      } catch (e) {}

      // persist options
      window.__aiOptions = opts || {};
    } catch (e) {
      console.warn("showAiPanel error", e);
    }
  }

  async function appendAiTranscript(t, opts = {}) {
    try {
      const container = document.getElementById("ai-transcripts");
      if (!container) return;
      const row = document.createElement("div");
      row.className = "ai-transcript-row";
      row.style.padding = "6px 4px";
      row.style.borderBottom = "1px solid rgba(0,0,0,0.06)";
      row.style.direction = "rtl";
      const speaker = t.speaker || t.user || "متحدث";
      const txt = t.text || "";
      row.innerHTML = `<div style=\"font-weight:600\">${speaker}</div><div class=\"ai-text\" style=\"margin-top:6px;white-space:pre-wrap;\">${txt}</div>`;
      const actions = document.createElement("div");
      actions.style.marginTop = "6px";
      const playBtn = document.createElement("button");
      playBtn.className = "btn";
      playBtn.innerText = "🔊";
      playBtn.title = "استمع";
      playBtn.addEventListener("click", () => playTTS(txt, t.language || "ar"));
      actions.appendChild(playBtn);

      if (opts.translate) {
        const trWrap = document.createElement("div");
        trWrap.style.marginTop = "6px";
        trWrap.innerText = "جاري الترجمة...";
        row.appendChild(actions);
        row.appendChild(trWrap);
        container.prepend(row);
        try {
          const res = await fetch("/api/v1/ai/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: txt,
              sourceLang: "auto",
              targetLang: opts.targetLang || "en",
              roomId,
            }),
          });
          const j = await res.json();
          trWrap.innerText =
            j && j.translatedText ? j.translatedText : "(ترجمة غير متوفرة)";
        } catch (e) {
          trWrap.innerText = "(فشل الترجمة)";
        }
      } else {
        row.appendChild(actions);
        container.prepend(row);
      }
      // enable summary send button when there is content
      try {
        const sb = document.getElementById("ai-send-summary");
        if (sb) sb.disabled = false;
      } catch (e) {}
    } catch (e) {
      console.warn("appendAiTranscript error", e);
    }
  }

  async function playTTS(text, lang = "ar") {
    try {
      // try server-side endpoint first
      const res = await fetch(`/api/v1/ai/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang }),
      });
      const j = await res.json();
      if (j && j.url) {
        const a = document.createElement("audio");
        a.src = j.url;
        a.autoplay = true;
        a.controls = true;
        document.body.appendChild(a);
        // remove after play
        a.addEventListener("ended", () => setTimeout(() => a.remove(), 1000));
        return;
      }
    } catch (e) {
      // fallback to browser TTS
    }
    try {
      const ut = text || "";
      const utter = new SpeechSynthesisUtterance(ut);
      utter.lang = lang || "ar";
      window.speechSynthesis.speak(utter);
    } catch (e) {}
  }

  // --- Panel management: exclusive toggle system ---
  function updatePrimaryVisibility() {
    const pc = document.getElementById("primary-content");
    if (!pc) return;
    const hasContent = Array.from(pc.children).some(
      (ch) => !ch.classList.contains("primary-placeholder"),
    );
    pc.style.display = hasContent ? "" : "none";
  }

  function closeAllSidePanels() {
    // remove panels in panelContainer
    try {
      Array.from(panelContainer.querySelectorAll(".panel")).forEach((p) =>
        p.remove(),
      );
    } catch (e) {}
    // remove active marks from control buttons
    [
      chatBtn,
      notesBtn,
      participantsBtn,
      aiBtn,
      document.getElementById("whiteboard-btn"),
    ].forEach((b) => b && b.classList.remove("active"));
    // remove whiteboard from primary-content if present
    const wb = document.getElementById("whiteboard-panel");
    if (wb) wb.remove();
    updatePrimaryVisibility();
  }

  function toggleExclusivePanel(panelId, showFn, btnEl) {
    const existing = document.getElementById(panelId);
    if (existing) {
      existing.remove();
      if (btnEl) btnEl.classList.remove("active");
      updatePrimaryVisibility();
      return;
    }
    // close others then show
    closeAllSidePanels();
    try {
      showFn();
    } catch (e) {}
    if (btnEl) btnEl.classList.add("active");
  }

  // CHAT panel
  function showChatPanel() {
    const panel = ensurePanel("chat-panel", "Chat");
    panel.innerHTML = "";
    const h = document.createElement("div");
    h.className = "panel-header";
    h.innerHTML = `<h4>Chat</h4><div class="panel-actions"><button class="btn close">✖</button></div>`;
    panel.appendChild(h);
    h.querySelector(".close").addEventListener("click", () =>
      closeAllSidePanels(),
    );

    const list = document.createElement("div");
    list.id = "chat-list";
    list.className = "chat-list";
    panel.appendChild(list);

    const form = document.createElement("div");
    form.className = "chat-form";
    form.innerHTML = `<input id="chat-input" placeholder="Type a message" /><button id="chat-send" class="btn">Send</button>`;
    panel.appendChild(form);

    panel.style.width = "320px";
    panel.style.right = "24px";
    panel.style.bottom = "24px";
    panel.style.position = "fixed";

    // request history
    try {
      socket.emit("room:chat:history", { roomId });
    } catch (e) {}

    panel.querySelector("#chat-send").addEventListener("click", () => {
      const input = panel.querySelector("#chat-input");
      const txt = (input.value || "").trim();
      if (!txt) return;
      socket.emit("room:chat:message", { roomId, message_text: txt });
      input.value = "";
    });
  }

  // NOTES panel (shared)
  function showNotesPanel() {
    const panel = ensurePanel("notes-panel", "Notes (Shared)");
    try {
      const header = panel.querySelector(".panel-header");
      Array.from(panel.children).forEach((ch) => {
        if (ch !== header) ch.remove();
      });
    } catch (e) {}

    const editor = document.createElement("div");
    editor.id = "shared-notes-editor";
    editor.contentEditable = true;
    editor.className = "notes-editor";
    editor.style.minHeight = "200px";
    editor.style.padding = "8px";
    editor.style.background = "var(--panel)";
    editor.style.overflowY = "auto";
    panel.appendChild(editor);
    panel.style.width = "320px";
    panel.style.right = "24px";
    panel.style.bottom = "24px";
    panel.style.position = "fixed";

    // fetch existing notes
    try {
      socket.emit("room:notes:list", { roomId });
    } catch (e) {}

    // ensure save button exists in header
    try {
      const saveBtn = panel.querySelector("#notes-save");
      if (saveBtn) {
        saveBtn.removeEventListener &&
          saveBtn.removeEventListener("click", () => {});
      }
    } catch (e) {}
    // add save action
    const headerSave = panel.querySelector("#notes-save");
    if (headerSave) {
      headerSave.addEventListener("click", async () => {
        const content = editor.innerText || "";
        try {
          socket.emit("room:note:create", { roomId, content, isShared: true });
        } catch (e) {}
        // local download as fallback
        const a = document.createElement("a");
        const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
        a.href = URL.createObjectURL(blob);
        a.download = `notes-${roomId || "session"}.txt`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      });
    }
  }

  // WHITEBOARD panel
  function showWhiteboardPanel() {
    // place the whiteboard inside the primary-content area (exclusive)
    closeAllSidePanels();
    const pc = document.getElementById("primary-content");
    if (!pc) return;
    // remove placeholder
    const ph = pc.querySelector(".primary-placeholder");
    if (ph) ph.style.display = "none";
    // create container
    let panel = document.getElementById("whiteboard-panel");
    if (panel) panel.remove();
    panel = document.createElement("div");
    panel.id = "whiteboard-panel";
    panel.className = "whiteboard-panel panel";
    panel.style.width = "100%";
    panel.style.height = "100%";
    panel.style.padding = "12px";
    const h = document.createElement("div");
    h.className = "panel-header";
    h.innerHTML = `<h4>Whiteboard</h4><div class="panel-actions"><button class="btn close">✖</button><button id="wb-save" class="btn">Save Image</button><button id="wb-clear" class="btn">Clear</button></div>`;
    panel.appendChild(h);
    h.querySelector(".close").addEventListener("click", () => {
      panel.remove();
      // restore placeholder visibility if empty
      if (ph) ph.style.display = "";
      // unset active on whiteboard button
      const wbBtn = document.getElementById("whiteboard-btn");
      if (wbBtn) wbBtn.classList.remove("active");
      updatePrimaryVisibility();
    });

    const canvas = document.createElement("canvas");
    canvas.id = "whiteboard-canvas";
    // size to container
    canvas.width = Math.max(640, pc.clientWidth - 40);
    canvas.height = Math.max(360, pc.clientHeight - 80);
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.style.border = "1px solid #444";
    panel.appendChild(canvas);
    // toolbar: pen, colors, eraser, clear
    const toolbar = document.createElement("div");
    toolbar.className = "wb-toolbar";
    toolbar.style.display = "flex";
    toolbar.style.gap = "8px";
    toolbar.style.padding = "8px";
    toolbar.style.alignItems = "center";
    const penBtn = document.createElement("button");
    penBtn.id = "wb-pen";
    penBtn.className = "btn";
    penBtn.innerText = "✏️";
    const eraserBtn = document.createElement("button");
    eraserBtn.id = "wb-eraser";
    eraserBtn.className = "btn";
    eraserBtn.innerText = "🧽";
    const colorPicker = document.createElement("input");
    colorPicker.type = "color";
    colorPicker.id = "wb-color";
    colorPicker.value = "#ffeb3b";
    const sizeSelect = document.createElement("select");
    [2, 4, 6, 8, 12].forEach((s) => {
      const o = document.createElement("option");
      o.value = s;
      o.innerText = s;
      o.selected = s === 2;
      sizeSelect.appendChild(o);
    });
    const clearBtn = document.createElement("button");
    clearBtn.className = "btn";
    clearBtn.innerText = "Clear";
    toolbar.appendChild(penBtn);
    toolbar.appendChild(eraserBtn);
    toolbar.appendChild(colorPicker);
    toolbar.appendChild(sizeSelect);
    toolbar.appendChild(clearBtn);
    panel.insertBefore(toolbar, canvas);
    pc.appendChild(panel);
    updatePrimaryVisibility();
    const wbBtnEl = document.getElementById("whiteboard-btn");
    if (wbBtnEl) wbBtnEl.classList.add("active");

    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffeb3b";
    let wbMode = "pen"; // 'pen' or 'eraser'
    let wbColor = "#ffeb3b";
    let wbSize = 2;
    function setPen() {
      wbMode = "pen";
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = wbColor;
      ctx.lineWidth = wbSize;
    }
    function setEraser() {
      wbMode = "eraser";
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = wbSize;
    }
    penBtn.addEventListener("click", () => {
      setPen();
      penBtn.classList.add("active");
      eraserBtn.classList.remove("active");
    });
    eraserBtn.addEventListener("click", () => {
      setEraser();
      eraserBtn.classList.add("active");
      penBtn.classList.remove("active");
    });
    colorPicker.addEventListener("change", (ev) => {
      wbColor = ev.target.value;
      setPen();
    });
    sizeSelect.addEventListener("change", (ev) => {
      wbSize = Number(ev.target.value);
      ctx.lineWidth = wbSize;
    });
    clearBtn.addEventListener("click", () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      try {
        socket.emit("whiteboard:toggle", { roomId, enabled: false });
        socket.emit("whiteboard:toggle", { roomId, enabled: true });
      } catch (e) {}
    });

    let drawing = false;
    let last = null;

    function toCanvasPos(e) {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX || e.touches?.[0]?.clientX) - r.left,
        y: (e.clientY || e.touches?.[0]?.clientY) - r.top,
      };
    }

    canvas.addEventListener("mousedown", (ev) => {
      drawing = true;
      last = toCanvasPos(ev);
      // show small user label near cursor
      try {
        showWbCursor(last.x, last.y);
      } catch (e) {}
    });
    canvas.addEventListener("mousemove", (ev) => {
      if (!drawing) return;
      const p = toCanvasPos(ev);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      // emit draw op
      try {
        socket.emit("whiteboard:draw", {
          roomId,
          op: {
            from: last,
            to: p,
            color: wbMode === "pen" ? wbColor : null,
            width: wbSize,
            mode: wbMode,
            userName: (__identity && __identity.name) || "Anon",
          },
        });
      } catch (e) {}
      last = p;
    });
    canvas.addEventListener("mouseup", () => (drawing = false));
    canvas.addEventListener("mouseleave", () => (drawing = false));
    canvas.addEventListener("touchstart", (e) => {
      drawing = true;
      last = toCanvasPos(e);
      e.preventDefault();
    });
    canvas.addEventListener("touchmove", (e) => {
      if (!drawing) return;
      const p = toCanvasPos(e);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      try {
        socket.emit("whiteboard:draw", {
          roomId,
          op: {
            from: last,
            to: p,
            color: ctx.strokeStyle,
            width: ctx.lineWidth,
          },
        });
      } catch (e) {}
      last = p;
      e.preventDefault();
    });

    panel.querySelector("#wb-clear").addEventListener("click", () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      try {
        socket.emit("whiteboard:toggle", { roomId, enabled: false });
        socket.emit("whiteboard:toggle", { roomId, enabled: true });
      } catch (e) {}
    });

    panel.querySelector("#wb-save").addEventListener("click", () => {
      const data = canvas.toDataURL("image/png");
      // download locally
      const a = document.createElement("a");
      a.href = data;
      a.download = `whiteboard-${roomId || "session"}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // also emit save request to server (best-effort)
      try {
        socket.emit("whiteboard:save", { roomId, dataUrl: data });
      } catch (e) {}
    });
  }

  // AI popup wiring
  if (aiBtn && aiPopup) {
    // Build AI popup content: checkboxes for features + activation
    try {
      aiPopup.innerHTML = "";
      aiPopup.classList.remove("hidden");
      aiPopup.classList.add("hidden");
      aiPopup.style.padding = "12px";
      aiPopup.style.direction = "rtl"; // default to RTL for Arabic

      const form = document.createElement("div");
      form.id = "ai-popup-form";
      form.style.display = "flex";
      form.style.flexDirection = "column";
      form.style.gap = "8px";

      const cbTranscribe = document.createElement("label");
      cbTranscribe.style.display = "flex";
      cbTranscribe.style.alignItems = "center";
      cbTranscribe.innerHTML = `<input type=\"checkbox\" id=\"ai-transcribe\" checked /> <span style=\"margin-inline-start:8px\">التفريغ النصي المباشر (العربية)</span>`;

      const cbTranslate = document.createElement("label");
      cbTranslate.style.display = "flex";
      cbTranslate.style.alignItems = "center";
      cbTranslate.innerHTML = `<input type=\"checkbox\" id=\"ai-translate\" /> <span style=\"margin-inline-start:8px\">الترجمة الفورية</span>`;

      const langSelect = document.createElement("select");
      langSelect.id = "ai-translate-target";
      langSelect.style.marginInlineStart = "8px";
      [
        ["en", "الإنجليزية - en"],
        ["fr", "الفرنسية - fr"],
        ["es", "الإسبانية - es"],
        ["ar", "العربية - ar"],
      ].forEach(([code, label]) => {
        const o = document.createElement("option");
        o.value = code;
        o.innerText = label;
        langSelect.appendChild(o);
      });
      langSelect.value = "en";
      const translateRow = document.createElement("div");
      translateRow.style.display = "flex";
      translateRow.style.alignItems = "center";
      translateRow.appendChild(cbTranslate);
      translateRow.appendChild(langSelect);

      const cbSummary = document.createElement("label");
      cbSummary.style.display = "flex";
      cbSummary.style.alignItems = "center";
      cbSummary.innerHTML = `<input type=\"checkbox\" id=\"ai-summary\" /> <span style=\"margin-inline-start:8px\">التلخيص الذكي الآلي</span>`;

      const activateBtn = document.createElement("button");
      activateBtn.className = "btn";
      activateBtn.id = "ai-activate-btn";
      activateBtn.innerText = "تفعيل الوظائف المختارة";

      form.appendChild(cbTranscribe);
      form.appendChild(translateRow);
      form.appendChild(cbSummary);
      form.appendChild(activateBtn);

      aiPopup.appendChild(form);
    } catch (e) {
      console.warn("aiPopup build failed", e);
    }

    // toggle popup visibility
    aiBtn.addEventListener("click", () => aiPopup.classList.toggle("hidden"));
    if (transcribeBtn)
      transcribeBtn.addEventListener("click", () => {
        const SpeechRecognition =
          window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
          // toggle local recognition
          if (!__localRecognizing) {
            startLocalRecognition();
            transcribeBtn.classList.add("active");
            aiPopup.classList.add("hidden");
            alert(
              "Local speech recognition started (interim shown locally). Click Transcribe again to stop.",
            );
          } else {
            stopLocalRecognition();
            transcribeBtn.classList.remove("active");
            alert("Local speech recognition stopped.");
          }
        } else {
          // fallback: toggle server-side transcription for room
          socket.emit("meeting:enable-transcription", { roomId, enable: true });
          aiPopup.classList.add("hidden");
        }
      });
    // activation button handler from popup
    try {
      const act = document.getElementById("ai-activate-btn");
      if (act)
        act.addEventListener("click", () => {
          try {
            const trans = document.getElementById("ai-transcribe")?.checked;
            const translate = document.getElementById("ai-translate")?.checked;
            const target =
              document.getElementById("ai-translate-target")?.value || "en";
            const summary = document.getElementById("ai-summary")?.checked;
            // store options
            window.__aiOptions = {
              transcribe: !!trans,
              translate: !!translate,
              targetLang: target,
              summary: !!summary,
            };
            aiPopup.classList.add("hidden");
            // open AI side panel
            try {
              showAiPanel(window.__aiOptions);
            } catch (e) {}
          } catch (e) {}
        });
    } catch (e) {}
    if (translateBtn)
      translateBtn.addEventListener("click", async () => {
        // open translation settings UI (simple prompt)
        const lang = prompt(
          "Translate transcripts to (language code), e.g. ar, en",
          "ar",
        );
        if (!lang) return;
        // save preference for this client (ask server to persist)
        try {
          await fetch(`/api/v1/ai/translation/settings`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roomId,
              userId: null,
              settings: { targetLang: lang },
            }),
          });
          // also inform socket about per-socket preference so realtime translations are pushed
          try {
            socket.emit("participant:preferences", {
              roomId,
              translationEnabled: true,
              outputLang: lang,
            });
          } catch (e) {}
        } catch (e) {}
        aiPopup.classList.add("hidden");
        alert("Translation preference saved (best-effort)");
      });
    if (summaryBtn)
      summaryBtn.addEventListener("click", async () => {
        aiPopup.classList.add("hidden");
        try {
          const res = await fetch(`/api/v1/ai/copilot/summary`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roomId,
              userId: null,
              detailLevel: "normal",
            }),
          });
          const j = await res.json();
          if (j && j.success) alert("Summary generated and saved.");
          else alert("Summary request failed");
        } catch (e) {
          console.warn(e);
          alert("Summary request error");
        }
      });
  }

  // socket listeners for collaborative features
  socket.on("room:chat:history", (msgs) => {
    const panel = document.getElementById("chat-panel");
    if (!panel) return;
    const list = panel.querySelector("#chat-list");
    if (!list) return;
    list.innerHTML = "";
    (msgs || []).forEach((m) => {
      const el = document.createElement("div");
      el.className = "chat-msg";
      el.innerText = `${m.user_name || m.sender_id || "Anon"}: ${m.message_text || m.text || ""}`;
      list.appendChild(el);
    });
  });

  socket.on("room:chat:message", (msg) => {
    // append message if chat panel open
    const list = document.querySelector("#chat-list");
    if (!list) return;
    const el = document.createElement("div");
    el.className = "chat-msg";
    el.innerText = `${msg.user_name || msg.sender_id || "Anon"}: ${msg.message_text || msg.text || ""}`;
    list.appendChild(el);
    list.scrollTop = list.scrollHeight;
  });

  socket.on("room:notes:list:result", (notes) => {
    const panel = document.getElementById("notes-panel");
    if (!panel) return;
    const editor = panel.querySelector("#shared-notes-editor");
    if (!editor) return;
    editor.innerText = (notes || [])
      .map((n) => `${n.user_name || ""}: ${n.note_text || ""}`)
      .join("\n\n");
  });

  socket.on("room:notes:created", (note) => {
    // append to notes editor if open
    const editor = document.querySelector("#shared-notes-editor");
    if (!editor) return;
    editor.innerText =
      (editor.innerText || "") +
      "\n\n" +
      (note.user_name || "") +
      ": " +
      (note.note_text || "");
  });

  // whiteboard draw events
  socket.on("whiteboard:draw", (payload) => {
    try {
      const p = payload && payload.op;
      if (!p) return;
      const canvas = document.getElementById("whiteboard-canvas");
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      ctx.strokeStyle = p.color || "#ffeb3b";
      ctx.lineWidth = p.width || 2;
      ctx.beginPath();
      ctx.moveTo(p.from.x, p.from.y);
      ctx.lineTo(p.to.x, p.to.y);
      ctx.stroke();
      // show transient username label near the draw location
      try {
        if (p.userName) showWbCursor(p.to.x, p.to.y, p.userName);
      } catch (e) {}
    } catch (e) {}
  });

  // transcripts and translation
  socket.on("transcript:created", (t) => {
    // show brief toast; append to transcripts panel only if already open
    console.log("transcript:created", t);
    let panel = document.getElementById("transcripts-panel");
    if (!panel) {
      // show unobtrusive toast only (do not auto-open sidebar/panel)
      try {
        // toast removed: UI toasts are disabled for the meeting room (no-op)
      } catch (e) {}
    }
    // If AI panel is open, append there (real-time). Otherwise fallback to transcripts-panel rendering below if present.
    const aiPanel = document.getElementById("ai-panel");
    if (aiPanel) {
      try {
        appendAiTranscript(t, window.__aiOptions || {});
      } catch (e) {}
      return;
    }
    const list = document.getElementById("transcript-list");
    if (!list) return;
    const row = document.createElement("div");
    row.className = "transcript-row";
    row.innerHTML = `<div class="t-speaker">${t.speaker || t.user || "Speaker"}</div><div class="t-text">${t.text || ""}</div><div class="t-actions"><button class="btn t-translate">Translate</button><button class="btn t-read">Read</button></div>`;
    list.appendChild(row);
    // If AI Hub translation requested for this client, request server-side translation on-demand
    try {
      if (
        window.AI_HUB &&
        typeof window.AI_HUB.isEnabled === "function" &&
        window.AI_HUB.isEnabled() &&
        typeof window.AI_HUB.getTargetLang === "function"
      ) {
        const tgt = window.AI_HUB.getTargetLang();
        if (tgt) {
          try {
            socket.emit("request:translate", {
              roomId,
              transcriptId: t.transcript_id,
              targetLang: tgt,
            });
          } catch (e) {}
        }
      }
    } catch (e) {}
    const btnTranslate = row.querySelector(".t-translate");
    const btnRead = row.querySelector(".t-read");
    btnTranslate.addEventListener("click", async () => {
      const target = prompt("Translate to (language code)", "ar");
      if (!target) return;
      try {
        const res = await fetch("/api/v1/ai/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: t.text,
            sourceLang: "auto",
            targetLang: target,
            roomId,
          }),
        });
        const j = await res.json();
        if (j && j.translatedText) {
          const tr = document.createElement("div");
          tr.className = "transcript-translation";
          tr.innerText = j.translatedText;
          row.appendChild(tr);
        }
      } catch (e) {
        console.warn(e);
      }
    });
    btnRead.addEventListener("click", () => {
      try {
        const ut = t.text || "";
        const utter = new SpeechSynthesisUtterance(ut);
        utter.lang = t.language || "ar";
        window.speechSynthesis.speak(utter);
      } catch (e) {}
    });

    // accept server pushed translations for this transcript
    socket.on("transcript:translated", (payload) => {
      try {
        if (!payload || payload.transcriptId !== t.transcript_id) return;
        const tr = document.createElement("div");
        tr.className = "transcript-translation";
        // normalize translatedText which may be an object
        const translated =
          payload && payload.translatedText
            ? typeof payload.translatedText === "string"
              ? payload.translatedText
              : JSON.stringify(payload.translatedText)
            : "";
        tr.innerText = `[${payload.targetLang}] ${translated}`;
        row.appendChild(tr);
      } catch (e) {}
    });

    // accept server pushed TTS URL and play it (or show play button)
    socket.on("transcript:tts", (payload) => {
      try {
        if (!payload || payload.transcriptId !== t.transcript_id) return;
        const url = payload.url;
        if (!url) return;
        // create audio element and play
        const audio = document.createElement("audio");
        audio.src = url;
        audio.autoplay = true;
        audio.controls = true;
        row.appendChild(audio);
      } catch (e) {}
    });
  });

  // server ack for processed transcripts
  socket.on("transcript:processed", (payload) => {
    try {
      console.log("transcript:processed", payload);
      // brief visual toast
      // toast removed: suppress visual toasts in the room UI
    } catch (e) {}
  });

  // reactions (show over tile briefly)
  socket.on("reaction", (data) => {
    try {
      const id = data.peerId || data.socketId;
      const tile = document.getElementById("tile-" + id);
      if (!tile) return;
      const em = document.createElement("div");
      em.className = "reaction-bubble";
      em.innerText = data.reaction || "👍";
      em.style.position = "absolute";
      em.style.top = "8px";
      em.style.right = "8px";
      em.style.fontSize = "24px";
      tile.appendChild(em);
      setTimeout(() => em.remove(), 3000);
    } catch (e) {}
  });

  // UI triggers
  if (chatBtn)
    chatBtn.addEventListener("click", () => {
      toggleExclusivePanel("chat-panel", showChatPanel, chatBtn);
    });
  if (notesBtn)
    notesBtn.addEventListener("click", () => {
      toggleExclusivePanel("notes-panel", showNotesPanel, notesBtn);
    });

  // Participants panel - only open on user click
  function showParticipantsPanel() {
    const panel = ensurePanel("participants-panel", "Participants");
    panel.innerHTML = "";
    const h = document.createElement("div");
    h.className = "panel-header";
    h.innerHTML = `<h4>Participants</h4><div class="panel-actions"><button class="btn close">✖</button></div>`;
    panel.appendChild(h);
    h.querySelector(".close").addEventListener("click", () =>
      closeAllSidePanels(),
    );

    const list = document.createElement("div");
    list.id = "participants-list";
    list.className = "participants-list";
    panel.appendChild(list);

    panel.style.width = "320px";
    panel.style.right = "24px";
    panel.style.bottom = "24px";
    panel.style.position = "fixed";

    // request snapshot
    try {
      socket.emit("request-participants");
    } catch (e) {}
  }

  if (participantsBtn)
    participantsBtn.addEventListener("click", () => {
      toggleExclusivePanel(
        "participants-panel",
        showParticipantsPanel,
        participantsBtn,
      );
    });

  // inject emoji picker into controls-right (no HTML change required)
  (function installEmojiPicker() {
    try {
      const container = document.querySelector(".controls-right");
      if (!container) return;
      let emojiBtn = document.getElementById("emoji-btn");
      // add whiteboard toggle button
      let wbBtn = document.getElementById("whiteboard-btn");
      if (!wbBtn) {
        wbBtn = document.createElement("button");
        wbBtn.id = "whiteboard-btn";
        wbBtn.className = "btn";
        wbBtn.title = "Whiteboard";
        wbBtn.innerText = "🖊️";
        container.insertBefore(wbBtn, container.firstChild);
        wbBtn.addEventListener("click", () => {
          try {
            toggleExclusivePanel(
              "whiteboard-panel",
              showWhiteboardPanel,
              wbBtn,
            );
            // emit state to server (best-effort) reflecting current visible state
            const opened = !!document.getElementById("whiteboard-panel");
            socket.emit("whiteboard:toggle", { roomId, enabled: opened });
          } catch (e) {}
        });
      }
      if (!emojiBtn) {
        emojiBtn = document.createElement("button");
        emojiBtn.id = "emoji-btn";
        emojiBtn.className = "btn";
        emojiBtn.title = "Reactions";
        emojiBtn.innerText = "😊";
        container.insertBefore(emojiBtn, container.firstChild);
      }

      const picker = document.createElement("div");
      picker.id = "emoji-picker";
      picker.className = "ai-popup hidden";
      picker.style.position = "fixed";
      picker.style.right = "24px";
      picker.style.bottom = "140px";
      picker.style.display = "flex";
      picker.style.gap = "8px";
      picker.style.padding = "8px";
      picker.style.zIndex = 3000;
      picker.style.flexWrap = "wrap";

      const emojis = ["👍", "❤️", "😂", "🎉", "👏", "✋", "😮"];
      emojis.forEach((e) => {
        const b = document.createElement("button");
        b.className = "btn";
        b.style.fontSize = "20px";
        b.innerText = e;
        b.addEventListener("click", () => {
          try {
            socket.emit("reaction", { roomId, reaction: e });
          } catch (err) {}
          picker.classList.add("hidden");
        });
        picker.appendChild(b);
      });
      document.body.appendChild(picker);
      emojiBtn.addEventListener("click", () =>
        picker.classList.toggle("hidden"),
      );
    } catch (e) {
      console.warn("emoji picker install failed", e);
    }
  })();

  // listen for whiteboard toggle/state messages from server
  socket.on("whiteboard:toggle", (payload) => {
    try {
      const enabled = !!(payload && payload.enabled);
      if (enabled) {
        // Do not auto-open the whiteboard panel; only open on user click.
        // Optionally, show a small toast to notify available whiteboard.
        try {
          // const toast = document.createElement("div");
          // toast.className = "wb-toast";
          // toast.innerText = `Whiteboard available`;
          // toast.style.position = "fixed";
          // toast.style.right = "24px";
          // toast.style.bottom = "200px";
          // toast.style.padding = "8px 12px";
          // toast.style.background = "rgba(0,0,0,0.7)";
          // toast.style.color = "#fff";
          // toast.style.borderRadius = "6px";
          // toast.style.zIndex = 4000;
          // document.body.appendChild(toast);
          setTimeout(() => toast.remove(), 2500);
        } catch (e) {}
      } else {
        const panel = document.getElementById("whiteboard-panel");
        if (panel) panel.remove();
      }
    } catch (e) {}
  });

  socket.on("whiteboard:state", (payload) => {
    try {
      if (!payload) return;
      // Do not auto-open whiteboard on state push; rely on user action.
      // draw existing ops if any
      const ops = payload.ops || [];
      if (!ops.length) return;
      // ensure canvas exists
      setTimeout(() => {
        const canvas = document.getElementById("whiteboard-canvas");
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        ops.forEach((op) => {
          const p = op.op || op;
          if (!p || !p.from || !p.to) return;
          ctx.strokeStyle = p.color || "#ffeb3b";
          ctx.lineWidth = p.width || 2;
          ctx.beginPath();
          ctx.moveTo(p.from.x, p.from.y);
          ctx.lineTo(p.to.x, p.to.y);
          ctx.stroke();
        });
      }, 200);
    } catch (e) {}
  });

  // initialize devicechange listener to refresh devices
  navigator.mediaDevices &&
    navigator.mediaDevices.addEventListener &&
    navigator.mediaDevices.addEventListener("devicechange", () =>
      enumerateDevices(),
    );
})();
