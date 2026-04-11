import "dotenv/config";

class GoogleAIService {
  constructor() {
    this.apiKey = process.env.GOOGLE_AI_API_KEY || null;
    // Force the model to gemini-1.5-flash to avoid quota restrictions on newer flash models
    // Prefer model from env, otherwise default to a broadly supported model
    // (text-bison-001 is a stable text model; Geminis may not be available on all accounts/APIs)
    // Prefer gemini-3-flash-preview for accounts that support it to avoid iterable/stream issues
    this.modelName = process.env.GOOGLE_AI_MODEL || "gemini-3-flash-preview";
    this.embeddingModelName =
      process.env.GOOGLE_AI_EMBEDDING_MODEL || "embed-text-embedding-3-large";
    // canGenerate indicates whether we have credentials to attempt generation
    this.ready = true;
    this.canGenerate = !!(
      this.apiKey || process.env.GOOGLE_APPLICATION_CREDENTIALS
    );
  }

  async _getADCBearer() {
    if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) return null;
    try {
      const { GoogleAuth } = await import("google-auth-library");
      const auth = new GoogleAuth({
        scopes: ["https://www.googleapis.com/auth/cloud-platform"],
      });
      const client = await auth.getClient();
      const res = await client.getAccessToken();
      return res?.token || res?.access_token || null;
    } catch (err) {
      console.warn(
        "GoogleAIService: failed to obtain ADC access token",
        err?.message || err,
      );
      return null;
    }
  }

  // Try SDK first, then fall back to REST endpoints across a few versions
  async generateText(prompt) {
    if (!prompt) return null;

    // SDK attempt
    try {
      const sdk = await import("@google/generative-ai");
      const GoogleGenerativeAI = sdk.GoogleGenerativeAI || sdk.default || sdk;
      // Helper to extract text from various response shapes/functions
      function extractText(node) {
        if (!node) return null;
        if (typeof node === "string") return node;
        if (typeof node === "function") {
          try {
            const v = node();
            return typeof v === "string" ? v : null;
          } catch (e) {
            return null;
          }
        }
        if (Array.isArray(node))
          return node.map(extractText).filter(Boolean).join(" ");
        if (typeof node === "object") {
          if (typeof node.text === "function") {
            try {
              const v = node.text();
              if (typeof v === "string") return v;
            } catch (e) {}
          }
          if (typeof node.text === "string") return node.text;
          if (node.content) return extractText(node.content);
        }
        return null;
      }

      // Try constructing the SDK client using the most compatible signatures.
      let client = null;
      try {
        client = this.apiKey
          ? new GoogleGenerativeAI(this.apiKey)
          : new GoogleGenerativeAI();
      } catch (cErr) {
        try {
          client = this.apiKey
            ? new GoogleGenerativeAI({ apiKey: this.apiKey })
            : new GoogleGenerativeAI();
        } catch (cErr2) {
          client = new GoogleGenerativeAI();
        }
      }
      const model = client.getGenerativeModel({ model: this.modelName });

      let gen = null;
      // Try several possible SDK call signatures until one works.
      const attempts = [
        {
          name: "generateContent(prompt)",
          fn: async () => model.generateContent(prompt),
        },
        {
          name: "generateContent({prompt:{text}})",
          fn: async () =>
            model.generateContent({
              prompt: { text: prompt },
              temperature: 0.2,
              maxOutputTokens: 1000,
            }),
        },
        {
          name: "generate({prompt:{text}})",
          fn: async () =>
            model.generate({
              prompt: { text: prompt },
              temperature: 0.2,
              maxOutputTokens: 1000,
            }),
        },
        {
          name: "generate({input})",
          fn: async () => model.generate({ input: prompt }),
        },
        {
          name: "generate(prompt)",
          fn: async () =>
            typeof model.generate === "function"
              ? model.generate(prompt)
              : null,
        },
      ];

      for (const att of attempts) {
        try {
          const r = await att.fn();
          // If SDK returns an async iterable (streaming), collect chunks
          if (
            r &&
            (typeof r[Symbol.asyncIterator] === "function" ||
              typeof r[Symbol.iterator] === "function")
          ) {
            try {
              const parts = [];
              for await (const chunk of r) {
                const t = extractText(chunk);
                if (t) parts.push(String(t).trim());
              }
              if (parts.length) {
                gen = parts.join(" ");
                break;
              }
              // otherwise continue to next attempt
              continue;
            } catch (iterErr) {
              console.warn(
                `GoogleAIService: SDK attempt ${att.name} streaming collect failed:`,
                iterErr && (iterErr.message || iterErr),
              );
              continue;
            }
          }

          if (r) {
            gen = r;
            break;
          }
        } catch (errAttempt) {
          console.warn(
            `GoogleAIService: SDK attempt ${att.name} failed:`,
            errAttempt && (errAttempt.message || errAttempt),
          );
          continue;
        }
      }

      const resp = gen?.response || gen;

      const tryCandidates = [
        resp,
        resp?.response,
        resp?.response?.text,
        resp?.output,
        resp?.candidates,
        resp?.candidates?.[0],
      ];
      for (const cand of tryCandidates) {
        const t = extractText(cand);
        if (t && String(t).trim()) return String(t).trim();
      }
    } catch (sdkErr) {
      // SDK failed or not available; fall back to REST
      console.warn(
        "GoogleAIService: SDK generateText failed:",
        sdkErr && (sdkErr.message || sdkErr),
      );
    }

    // REST fallback
    try {
      const fetch = (await import("node-fetch")).default;

      const apiKey = this.apiKey;
      const tryModels = [this.modelName];
      // Prefer Gemini flash then fall back to text-bison. Allow override via env.
      const fallbackEnv =
        process.env.GOOGLE_AI_FALLBACK_MODELS ||
        "gemini-1.5-flash,text-bison-001";
      const fallbacks = fallbackEnv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const f of fallbacks) if (!tryModels.includes(f)) tryModels.push(f);

      let j = null;
      let bearer = null;
      if (!apiKey) bearer = await this._getADCBearer();

      const versions = ["v1", "v1beta2", "v1beta"];
      for (const version of versions) {
        for (const model of tryModels) {
          const endpoint =
            `https://generativelanguage.googleapis.com/${version}/${model}:generate` +
            (apiKey ? `?key=${encodeURIComponent(apiKey)}` : "");
          const body = {
            prompt: { text: prompt },
            temperature: 0.2,
            maxOutputTokens: 1000,
          };
          try {
            const headers = { "Content-Type": "application/json" };
            if (!apiKey && bearer)
              headers["Authorization"] = `Bearer ${bearer}`;
            const resp = await fetch(endpoint, {
              method: "POST",
              headers,
              body: JSON.stringify(body),
            });
            if (!resp.ok) {
              continue;
            }
            j = await resp.json();
            break;
          } catch (err) {
            continue;
          }
        }
        if (j) break;
      }

      if (!j) return null;

      const candidate =
        (j?.candidates &&
          j.candidates[0] &&
          (j.candidates[0].output ||
            j.candidates[0].content ||
            j.candidates[0].text)) ||
        (j?.output &&
          j.output[0] &&
          (j.output[0].content || j.output[0].text)) ||
        j?.candidates?.[0]?.message?.content?.[0]?.text ||
        null;

      if (candidate && typeof candidate === "string") return candidate.trim();
      if (j?.items && Array.isArray(j.items) && j.items.length) {
        const txt = j.items.map((it) => it.text || it.content || "").join("");
        if (txt.trim()) return txt.trim();
      }

      return null;
    } catch (err) {
      console.error(
        "GoogleAIService: REST generateText failed:",
        err && (err.message || err),
      );
      return null;
    }
  }

  async embedText(text) {
    if (!text) return null;
    try {
      const sdk = await import("@google/generative-ai");
      const GoogleGenerativeAI = sdk.GoogleGenerativeAI || sdk.default || sdk;
      const client = this.apiKey
        ? new GoogleGenerativeAI({ apiKey: this.apiKey })
        : new GoogleGenerativeAI();
      const model = client.getGenerativeModel({
        model: this.embeddingModelName,
      });
      if (model && typeof model.embedText === "function") {
        const res = await model.embedText({
          text: Array.isArray(text) ? text[0] : text,
        });
        return res?.embedding?.values || null;
      }
    } catch (e) {
      // fall through to REST
      console.warn(
        "GoogleAIService: SDK embedText failed:",
        e && (e.message || e),
      );
    }

    try {
      const fetch = (await import("node-fetch")).default;
      const apiKey = this.apiKey;
      if (!apiKey && !process.env.GOOGLE_APPLICATION_CREDENTIALS) return null;
      const bearer = !apiKey ? await this._getADCBearer() : null;
      const endpoint =
        `https://generativelanguage.googleapis.com/v1/${this.embeddingModelName}:embedText` +
        (apiKey ? `?key=${encodeURIComponent(apiKey)}` : "");
      const headers = { "Content-Type": "application/json" };
      if (!apiKey && bearer) headers["Authorization"] = `Bearer ${bearer}`;
      const resp = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ text: Array.isArray(text) ? text[0] : text }),
      });
      if (!resp.ok) return null;
      const j = await resp.json();
      return (
        j?.embedding?.values ||
        j?.data?.[0]?.embedding ||
        j?.embeddings?.[0]?.values ||
        null
      );
    } catch (err) {
      console.error(
        "GoogleAIService: REST embedText failed:",
        err && (err.message || err),
      );
      return null;
    }
  }
}

export default new GoogleAIService();
