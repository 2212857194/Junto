import AiSignsRepository from "../../infra/drizzle/repositories/AiSignsRepository.js";
import { pipeline } from "@xenova/transformers";

class SignClassifierService {
  constructor() {
    this.model = null;
    this.ready = false;
    this.knnThreshold = 0.5; // tuned at runtime
    this.loadedFrom = null;
    this._init();
    // try to load centroid file if present
    try {
      const centroidsPath =
        process.env.SIGN_CENTROIDS_FILE ||
        `${process.cwd()}/server/data/sign_centroids.json`;
      // lazy require to avoid blocking server when not present
      if (require("fs").existsSync(centroidsPath)) {
        this.centroids = JSON.parse(
          require("fs").readFileSync(centroidsPath, "utf8")
        );
        console.log(
          "SignClassifierService: loaded centroids from",
          centroidsPath
        );
      } else {
        this.centroids = null;
      }
    } catch (e) {
      this.centroids = null;
    }
  }

  async _init() {
    try {
      const modelPath = process.env.SIGN_CLASSIFIER_MODEL || null;
      if (modelPath) {
        // Attempt to load a user-supplied transformers model that understands
        // a textual encoding of landmarks. The project owner can place a
        // compatible model locally and set SIGN_CLASSIFIER_MODEL to the path.
        try {
          this.model = await pipeline("text-classification", modelPath);
          this.loadedFrom = modelPath;
          this.ready = true;
          console.log(
            "✅ SignClassifierService: loaded transformers model from",
            modelPath
          );
        } catch (merr) {
          console.warn(
            "⚠️ SignClassifierService: failed to load model, falling back to KNN",
            merr?.message || merr
          );
          this.model = null;
        }
      }
    } catch (e) {
      console.error("SignClassifierService init error:", e?.message || e);
    }
  }

  // Flatten landmarks to a vector
  static _flatten(landmarks = []) {
    return landmarks.flatMap((p) => [
      Number(p.x || 0),
      Number(p.y || 0),
      Number(p.z || 0),
    ]);
  }

  // Normalize landmarks: translate so wrist at origin and scale by palm size
  static _normalize(landmarks = []) {
    if (!landmarks || landmarks.length === 0) return [];
    const wrist = landmarks[0] || { x: 0, y: 0, z: 0 };
    // translate
    const translated = landmarks.map((p) => ({
      x: p.x - wrist.x,
      y: p.y - wrist.y,
      z: (p.z || 0) - (wrist.z || 0),
    }));
    // compute scale: max distance from wrist to any landmark (avoid divide by 0)
    let maxd = 1e-6;
    for (const p of translated) {
      const d = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
      if (d > maxd) maxd = d;
    }
    const scale = maxd || 1e-6;
    const normalized = translated.map((p) => ({
      x: p.x / scale,
      y: p.y / scale,
      z: p.z / scale,
    }));
    return SignClassifierService._flatten(normalized);
  }

  static _distance(a = [], b = []) {
    // ensure same length
    const len = Math.max(a.length, b.length);
    let sum = 0;
    for (let i = 0; i < len; i++) {
      const ai = Number.isFinite(a[i]) ? a[i] : 0;
      const bi = Number.isFinite(b[i]) ? b[i] : 0;
      const d = ai - bi;
      sum += d * d;
    }
    return Math.sqrt(sum);
  }

  // Use loaded transformers model (if available) or a simple KNN over persisted examples
  async classify(landmarks = [], { roomId = null, userId = null } = {}) {
    try {
      if (!landmarks || !landmarks.length) return { word: null, confidence: 0 };

      // normalize landmarks to provide scale/translation invariance
      const flattened = SignClassifierService._normalize(landmarks);

      // If a transformers model is available, call it. We serialize landmarks
      // into a compact string (e.g. comma separated) — model must be trained
      // accordingly by the operator.
      if (this.model) {
        try {
          const textInput = flattened.join(",");
          const out = await this.model(textInput, { top_k: 5 });
          // `out` shape depends on the model; normalize into {label,score}
          const first = Array.isArray(out) ? out[0] : out;
          return {
            word: first?.label || null,
            confidence: Number(first?.score || 0),
            meta: { backend: "transformers", model: this.loadedFrom },
          };
        } catch (err) {
          console.warn(
            "SignClassifierService: model inference failed:",
            err?.message || err
          );
        }
      }

      // Fallback: KNN using recent examples from AiSignsRepository
      // First, if centroids exist, try centroid matching (fast)
      if (this.centroids) {
        let bestC = { label: null, dist: Infinity };
        for (const [label, data] of Object.entries(this.centroids)) {
          try {
            const arr = data && data.centroid ? data.centroid : null;
            if (!arr) continue;
            const dist = SignClassifierService._distance(flattened, arr);
            if (dist < bestC.dist) bestC = { label, dist };
          } catch (e) {}
        }
        const maxCentroidDist =
          Number(process.env.SIGN_CENTROID_MAX_DIST) || 0.6;
        if (bestC.label && bestC.dist <= maxCentroidDist) {
          const conf = Math.max(0, 1 - bestC.dist / (bestC.dist + 0.5));
          return {
            word: bestC.label,
            confidence: conf,
            meta: { backend: "centroid" },
          };
        }
      }

      const examples = await AiSignsRepository.findRecentExamples({
        limit: 500,
      });
      if (!examples || examples.length === 0) {
        return { word: null, confidence: 0 };
      }

      let best = { id: null, label: null, dist: Infinity };
      for (const ex of examples) {
        try {
          const stored = ex.landmarks_flattened || ex.landmarks || null;
          if (!stored) continue;
          // stored might be JSON string or array
          const arr = Array.isArray(stored) ? stored : JSON.parse(stored);
          // ensure stored examples are normalized too; stored arrays may already be flattened normalized
          const dist = SignClassifierService._distance(flattened, arr);
          if (dist < best.dist)
            best = {
              id: ex.sign_id || ex.id || null,
              label: ex.sign_label,
              dist,
            };
        } catch (e) {
          continue;
        }
      }

      // matching threshold: if best.dist is large, skip match
      const maxDist = Number(process.env.SIGN_KNN_MAX_DIST) || 0.8;
      if (
        !isFinite(best.dist) ||
        best.dist === Infinity ||
        best.dist > maxDist
      ) {
        // still log the example for dataset growth
        try {
          await AiSignsRepository.create({
            room_id: roomId,
            user_id: userId,
            sign_label: null,
            confidence: 0,
            landmarks_count: landmarks.length,
            landmarks_flattened: JSON.stringify(flattened),
            created_at: new Date().toISOString(),
          });
        } catch (err) {}
        return { word: null, confidence: 0 };
      }

      // Convert distance into confidence (smaller dist -> higher confidence)
      const conf = Math.max(0, 1 - best.dist / (best.dist + 0.5));

      // Log the inference as an example record (so dataset grows)
      try {
        await AiSignsRepository.create({
          room_id: roomId,
          user_id: userId,
          sign_label: best.label || null,
          confidence: conf,
          landmarks_count: landmarks.length,
          landmarks_flattened: JSON.stringify(flattened),
          created_at: new Date().toISOString(),
        });
      } catch (err) {
        // do not block classification on logging errors
        console.warn(
          "SignClassifierService: failed to log example",
          err?.message || err
        );
      }

      return {
        word: best.label || null,
        confidence: conf,
        meta: { backend: "knn" },
      };
    } catch (error) {
      console.error(
        "SignClassifierService.classify error:",
        error?.message || error
      );
      return { word: null, confidence: 0 };
    }
  }
}

export default new SignClassifierService();
