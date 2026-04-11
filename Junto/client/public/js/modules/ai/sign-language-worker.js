// Sign Language Worker
// Receives ImageBitmap frames from main thread, runs Mediapipe Hands if available, emits landmarks back

let hands = null;
let initialized = false;

self.onmessage = async (evt) => {
  const { task, data } = evt.data;

  if (task === "init") {
    try {
      // attempt to import mediapipe/hands inside worker (best-effort)
      // This may not be supported in all environments; main thread can fallback
      importScripts("https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js");

      // @mediapipe/hands exports Hands in global scope
      const { Hands } = self;

      hands = new Hands({ locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}` });
      hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 0,
        minDetectionConfidence: 0.6,
        minTrackingConfidence: 0.5,
      });

      hands.onResults((results) => {
        // convert landmarks to compact X,Y array
        const output = (results.multiHandLandmarks || []).map((lm, idx) =>
          lm.map((p) => ({ x: p.x, y: p.y }))
        );

        self.postMessage({ task: "landmarks", data: { landmarks: output } });
      });

      initialized = true;
      self.postMessage({ task: "init:done" });
    } catch (err) {
      console.warn("Worker: mediapipe unavailable in worker, falling back to main thread landmarks", err);
      initialized = false;
      self.postMessage({ task: "init:fail" });
    }
  }

  if (task === "frame") {
    if (!initialized || !hands) {
      // indicate worker cannot process frame; main thread should instead compute landmarks
      self.postMessage({ task: "frame:skip" });
      return;
    }

    const imageBitmap = data.imageBitmap;
    try {
      await hands.send({ image: imageBitmap });
    } catch (err) {
      console.error("Worker hands error:", err);
      self.postMessage({ task: "frame:error", data: { error: err.message } });
    }
  }
};
