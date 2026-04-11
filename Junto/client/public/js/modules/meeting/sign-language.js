// Minimal sign language capture using MediaPipe Hands
// Sends landmarks to server via Socket.IO. No console statements per project rules.

// Sign language capture controller
let _camera = null;
let _hands = null;
let _video = null;
let _stream = null;
let _socket = null;
let _lastSent = 0;
const THROTTLE_MS = 250;

async function startSignCapture() {
  try {
    if (window.__signCaptureActive) return;
    const roomId = document.body?.dataset?.roomId || null;
    if (!roomId) return;
    if (typeof io === "undefined") return;

    _socket = io();

    _video = document.createElement("video");
    _video.autoplay = true;
    _video.playsInline = true;
    _video.style.display = "none";
    document.body.appendChild(_video);

    _stream = await navigator.mediaDevices.getUserMedia({ video: true });
    _video.srcObject = _stream;

    const HandsModule = await import(
      "https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js"
    );
    const CameraModule = await import(
      "https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js"
    );
    const Hands = HandsModule.Hands;
    const Camera = CameraModule.Camera;

    _hands = new Hands({
      locateFile: (file) =>
        `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
    });

    _hands.setOptions({
      maxNumHands: 2,
      modelComplexity: 0,
      minDetectionConfidence: 0.6,
      minTrackingConfidence: 0.5,
    });

    _hands.onResults((results) => {
      try {
        const now = Date.now();
        if (now - _lastSent < THROTTLE_MS) return;
        _lastSent = now;

        if (!results.multiHandLandmarks || !results.multiHandLandmarks.length)
          return;

        const lm = results.multiHandLandmarks[0] || [];
        const landmarks = lm.map((p) => ({ x: p.x, y: p.y, z: p.z }));

        _socket.emit("sign:landmarks", { roomId, landmarks });
      } catch (e) {
        // swallow
      }
    });

    _camera = new Camera(_video, {
      onFrame: async () => {
        if (_hands && _video) await _hands.send({ image: _video });
      },
      width: 640,
      height: 480,
    });

    await _camera.start();
    window.__signCaptureActive = true;
  } catch (e) {
    // swallow
  }
}

async function stopSignCapture() {
  try {
    if (!window.__signCaptureActive) return;
    window.__signCaptureActive = false;
    try {
      if (_camera && _camera.stop) await _camera.stop();
    } catch (e) {}
    try {
      if (_stream) {
        _stream.getTracks().forEach((t) => t.stop());
      }
    } catch (e) {}
    try {
      if (_video && _video.parentNode) _video.parentNode.removeChild(_video);
    } catch (e) {}
    _camera = null;
    _hands = null;
    _video = null;
    _stream = null;
    try {
      if (_socket && _socket.disconnect) _socket.disconnect();
    } catch (e) {}
    _socket = null;
  } catch (e) {
    // swallow
  }
}

// Listen for toggle events
window.addEventListener("sign:toggle", (ev) => {
  try {
    const enabled = ev && ev.detail && ev.detail.enabled;
    if (enabled) startSignCapture();
    else stopSignCapture();
  } catch (e) {}
});

// Expose controller
window.SignLanguage = window.SignLanguage || {};
window.SignLanguage.start = startSignCapture;
window.SignLanguage.stop = stopSignCapture;
