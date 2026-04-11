import axios from "axios";
import "dotenv/config";
import googleAIService from "./GoogleAIService.js";

class EmbeddingService {
  constructor() {
    this.apiKey = process.env.HUGGING_FACE_API_KEY;
    // Prefer the models endpoint; EMBEDDING_MODEL can be "sentence-transformers/all-MiniLM-L6-v2"
    this.model =
      process.env.EMBEDDING_MODEL || "sentence-transformers/all-MiniLM-L6-v2";
    // If a full URL is provided in EMBEDDING_MODEL_URL, use it; otherwise build the models endpoint
    this.modelUrl =
      process.env.EMBEDDING_MODEL_URL ||
      `https://api-inference.huggingface.co/models/${this.model}`;
    // Updated router endpoint to the HF inference router path which is current for many models.
    // Note: older endpoints used `/models/<name>`, newer routers require `/hf-inference/models/<name>`.
    this.routerBase =
      process.env.EMBEDDING_ROUTER_BASE ||
      `https://router.huggingface.co/hf-inference/models/${this.model}`; // fallback when API returns 410
  }

  // Helper to parse different response shapes into a numeric vector
  parseEmbedding(data) {
    if (!data) return null;

    // Common: { embeddings: [ ... ] }
    if (
      data.embeddings &&
      Array.isArray(data.embeddings) &&
      data.embeddings.length > 0
    ) {
      const vec = Array.isArray(data.embeddings[0])
        ? data.embeddings[0]
        : data.embeddings;
      return vec.map((x) => parseFloat(x));
    }

    // Some endpoints return [[...]]
    if (
      Array.isArray(data) &&
      Array.isArray(data[0]) &&
      typeof data[0][0] === "number"
    ) {
      return data[0].map((x) => parseFloat(x));
    }

    // Some endpoints return [...]
    if (Array.isArray(data) && typeof data[0] === "number") {
      return data.map((x) => parseFloat(x));
    }

    // Unexpected shape
    return null;
  }

  async generate(text) {
    const hfKey = this.apiKey;
    const openaiKey = process.env.OPENAI_API_KEY;

    // Guard against empty text
    if (!text || String(text).trim().length === 0) return null;

    // Prefer Google Gemini embeddings when the service is initialized
    try {
      if (googleAIService?.ready) {
        console.log("EmbeddingService: using Google Gemini for embeddings");
        const g = await googleAIService.embedText(text);

        // Log a short snapshot of the google response for debugging
        try {
          console.debug(
            "EmbeddingService: google embedding snapshot:",
            JSON.stringify(g, (k, v) =>
              typeof v === "string" && v.length > 200
                ? v.slice(0, 200) + "..."
                : v,
            ).slice(0, 1000),
          );
        } catch (dbg) {}

        // Expect a flat numeric array: [...numbers]
        if (Array.isArray(g) && typeof g[0] === "number") {
          console.log(
            "EmbeddingService: Google embedding OK, length",
            g.length,
          );
          return g.map((x) => parseFloat(x));
        }

        // Some SDKs return [[...]] (array of arrays)
        if (
          Array.isArray(g) &&
          Array.isArray(g[0]) &&
          typeof g[0][0] === "number"
        ) {
          console.log(
            "EmbeddingService: Google embedding returned nested array, using first element",
          );
          return g[0].map((x) => parseFloat(x));
        }

        console.warn(
          "EmbeddingService: Google embedding returned unexpected shape",
          g,
        );

        // If user forced Google-only mode, do not fallback to HF/OpenAI
        if (process.env.FORCE_GOOGLE_AI === "true") {
          console.warn(
            "FORCE_GOOGLE_AI is enabled - not falling back to other providers",
          );
          return null;
        }
      }
    } catch (e) {
      console.warn(
        "EmbeddingService: Google embedding failed, falling back to other providers:",
        e?.message || e,
      );
      if (process.env.FORCE_GOOGLE_AI === "true") {
        console.warn(
          "FORCE_GOOGLE_AI is enabled - aborting after Google failure",
        );
        return null;
      }
    }

    // If neither provider is configured, log a warning and return null so callers
    // can fall back to full-text search or other non-vector strategies.
    if (!hfKey && !openaiKey) {
      console.warn(
        "No embedding provider configured (Hugging Face, OpenAI, or Google required). Falling back to non-vector search.",
      );
      return null;
    }

    // Helper to try HF model endpoints
    const tryHuggingFace = async () => {
      if (!hfKey) throw new Error("Hugging Face API key is not configured.");

      const headers = { Authorization: `Bearer ${hfKey}` };
      const body = { inputs: text };

      // Try primary URL, then fallback to router if necessary
      const tryRequest = async (url) => {
        try {
          const response = await axios.post(url, body, {
            headers,
            timeout: 20000,
          });
          return response;
        } catch (err) {
          throw err;
        }
      };

      // Try primary
      try {
        let response;
        try {
          response = await tryRequest(this.modelUrl);
        } catch (err) {
          const status = err?.response?.status;
          const errorMsg = err?.response?.data?.error || err?.message || "";
          console.warn(
            "EmbeddingService: primary embedding request failed:",
            status,
            errorMsg,
          );

          if (
            status === 410 ||
            /router.huggingface.co/.test(errorMsg) ||
            /is no longer supported/.test(errorMsg)
          ) {
            console.warn(
              "EmbeddingService: falling back to router.huggingface.co endpoint",
            );
            response = await tryRequest(this.routerBase);
          } else {
            throw err;
          }
        }

        const vec = this.parseEmbedding(response.data);
        if (!vec) {
          console.error(
            "EmbeddingService: could not parse embedding response",
            response.data,
          );
          throw new Error("Unexpected embedding response format");
        }

        return vec;
      } catch (error) {
        console.error(
          "EmbeddingService (HF) failed:",
          error?.response?.data || error.message || error,
        );
        throw error;
      }
    };

    // Helper to use OpenAI embeddings as fallback
    const tryOpenAI = async () => {
      if (!openaiKey)
        throw new Error("OpenAI API key not configured for fallback.");
      try {
        const model =
          process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";
        const resp = await axios.post(
          "https://api.openai.com/v1/embeddings",
          { model, input: text },
          {
            headers: {
              Authorization: `Bearer ${openaiKey}`,
              "Content-Type": "application/json",
            },
            timeout: 20000,
          },
        );

        const embedding = resp?.data?.data?.[0]?.embedding;
        if (!Array.isArray(embedding)) {
          console.error(
            "OpenAI embedding response not in expected format",
            resp?.data,
          );
          throw new Error("OpenAI embedding response invalid");
        }

        return embedding.map((x) => parseFloat(x));
      } catch (err) {
        console.error(
          "EmbeddingService (OpenAI) error:",
          err?.response?.data || err.message || err,
        );
        throw err;
      }
    };

    // High-level orchestration: try providers but do not throw on transient failures.
    try {
      if (hfKey) {
        try {
          return await tryHuggingFace();
        } catch (hfErr) {
          if (openaiKey) {
            console.warn("Hugging Face failed, attempting OpenAI fallback");
            try {
              return await tryOpenAI();
            } catch (openErr) {
              console.error(
                "Both Hugging Face and OpenAI embedding attempts failed:",
                openErr?.response?.data || openErr?.message || openErr,
              );
              return null;
            }
          }
          console.error(
            "Hugging Face embedding failed and no OpenAI key present:",
            hfErr?.response?.data || hfErr?.message || hfErr,
          );
          return null;
        }
      }

      if (openaiKey) {
        try {
          return await tryOpenAI();
        } catch (openErr) {
          console.error(
            "OpenAI embedding failed:",
            openErr?.response?.data || openErr?.message || openErr,
          );
          return null;
        }
      }

      // Shouldn't reach here because we checked keys earlier, but return null defensively
      return null;
    } catch (err) {
      console.error(
        "EmbeddingService.generate unexpected error:",
        err?.response?.data || err?.message || err,
      );
      return null;
    }
  }
}

export default new EmbeddingService();
