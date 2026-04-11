// Sign Language Manager (main thread)
// - Captures frames at ~10 FPS from a video element
// - Sends ImageBitmap to worker; if worker can't run mediapipe, compute landmarks on main thread and send to server
// - Emits landmarks to server via socket

export default class SignLanguageManager {
  constructor({ videoEl, socket, roomId, userId } = {}) {
    this.video = videoEl;
    this.socket = socket;
    this.roomId = roomId;
    this.userId = userId;
    this.worker = null;
    this.running = false;
    this.frameInterval = 100; // ms ~10fps
    this.lastFrameTime = 0;
  }

  async init() {
    this.worker = new Worker('/js/modules/ai/sign-language-worker.js');

    return new Promise((resolve) => {
      this.worker.onmessage = (evt) => {
        const { task, data } = evt.data;
        if (task === "init:done") {
          console.log("SignLanguage worker ready");
          resolve(true);
        }
        if (task === "init:fail") {
          console.warn("Worker init failed — will compute landmarks on main thread if possible");
          resolve(false);
        }

        if (task === "landmarks") {
          this._handleLandmarks(data.landmarks);
        }

        if (task === "frame:skip") {
          // worker said it cannot process frame - main thread should compute landmarks using mediapipe in main thread (not implemented here)
        }
      };

      this.worker.postMessage({ task: "init" });
    });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._tick();
  }

  stop() {
    this.running = false;
  }

  async _tick() {
    if (!this.running) return;
    const now = Date.now();
    if (now - this.lastFrameTime >= this.frameInterval) {
      this.lastFrameTime = now;
      try {
        const bitmap = await createImageBitmap(this.video, 0, 0, this.video.videoWidth, this.video.videoHeight);
        this.worker.postMessage({ task: "frame", data: { imageBitmap: bitmap } }, [bitmap]);
      } catch (err) {
        console.warn("Failed to capture bitmap:", err);
      }
    }
    requestAnimationFrame(() => this._tick());
  }

  _handleLandmarks(landmarks) {
    // e.g., landmarks = [ [ {x,y}, {x,y}, ... ], ... ]
    // send only XY coordinates and light meta
    const compact = landmarks.map((hand) => hand.map((p) => [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000]));

    // emit to server
    if (this.socket) {
      this.socket.emit("ai:sign:landmarks", {
        roomId: this.roomId,
        userId: this.userId,
        landmarks: compact,
        timestamp: Date.now(),
      });
    }

    // Display textual overlay — other modules will handle this via socket event ai:sign:detected
  }
}
