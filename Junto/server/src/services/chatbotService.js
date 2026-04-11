import embeddingService from "./ai/EmbeddingService.js";
import googleAIService from "./ai/GoogleAIService.js";
import ChatbotVKnowledgeRepository from "../infra/drizzle/repositories/ChatbotVKnowledgeRepository.js";
import ChatbotKnowledgeRepository from "../infra/drizzle/repositories/ChatbotKnowledgeRepository.js";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
class ChatbotService {
  constructor() {
    console.log("=== Chatbot Service Initializing ===");

    /*
      USER-FACING QUICK GUIDE (EN / AR)

      This block provides concise user-oriented guidance to be used by
      support staff or the assistant when answering end-user questions.

      ENGLISH (user help):
      - Opening chat: click the floating chat button (usually bottom-right).
      - Sending messages: type in the input box and press Enter or click Send.
      - New line: Shift+Enter inserts a new line without sending.
      - Status: "Online" means assistant is ready; "Offline" means AI generation may be unavailable and fallback answers may be used.
      - Common questions to ask the assistant:
        * "How do I create a meeting?"
        * "Who are the participants?"
        * "How do I clear my chat history?"
      - If an action fails: refresh the page, ensure you are logged in, retry the action, and contact your workspace admin if the issue persists.

      العربية (مساعدة سريعة):
      - لفتح الدردشة: اضغط زر الدردشة العائم (أسفل يمين الشاشة عادةً).
      - إرسال الرسائل: اكتب واضغط Enter أو اضغط زر الإرسال.
      - سطر جديد: Shift+Enter لسطر جديد دون الإرسال.
      - الحالة: "متصل" تعني أن المساعد جاهز؛ "غير متصل" تعني الاعتماد على ردود احتياطية.
      - أسئلة شائعة:
        * "كيف أنشئ اجتماعًا؟"
        * "من الحاضرين؟"
        * "كيف أمسح سجلي؟"
      - عند فشل الإجراء: حدّث الصفحة، تأكد من تسجيل الدخول، حاول مرة أخرى، واتصل بمسؤول المساحة إن استمرّ.

      This note intentionally excludes technical details, secrets, or user data.
    */
    // Import ready-made user templates where bot logic can access them.
    // Attempt to load templates asynchronously (non-blocking)
    import("../utils/chatbotKnowledge.js")
      .then((tpl) => {
        this.userTemplates = tpl.USER_RESPONSE_TEMPLATES || null;
      })
      .catch(() => {
        this.userTemplates = null;
      });

    console.log(
      "Hugging Face API Key present:",
      !!process.env.HUGGING_FACE_API_KEY,
    );

    // Initialize Hugging Face client asynchronously if API key exists.
    // If FORCE_GOOGLE_AI is set, skip initializing Hugging Face entirely.
    this.hf = null;
    if (process.env.FORCE_GOOGLE_AI === "true") {
      console.log(
        "FORCE_GOOGLE_AI is enabled: skipping Hugging Face initialization",
      );
    } else if (process.env.HUGGING_FACE_API_KEY) {
      this.initHfClient();
    } else {
      console.warn("Hugging Face API Key not found, AI features disabled");
    }

    this.contextSize = 5;
    this.conversationHistory = new Map();
    console.log("Chatbot service initialized");
  }

  // Attempt to initialize Hugging Face SDK client if available.
  async initHfClient() {
    try {
      const mod = await import("@huggingface/inference");
      const HfInference = mod?.HfInference || mod?.default || mod;
      if (typeof HfInference === "function") {
        try {
          // The constructor takes an options object in newer SDKs
          this.hf = new HfInference({
            apiKey: process.env.HUGGING_FACE_API_KEY,
          });
          console.log(
            "Hugging Face SDK initialized via @huggingface/inference",
          );
          return;
        } catch (e) {
          console.warn(
            "Hugging Face SDK import succeeded but initialization failed:",
            e.message || e,
          );
        }
      }
    } catch (err) {
      // Module not installed or failed to load
      console.warn(
        "Hugging Face SDK not installed or failed to import:",
        err.message || err,
      );
    }

    // Fallback: check for hosted/global client
    if (typeof globalThis?.HfInference === "function") {
      try {
        this.hf = new globalThis.HfInference(process.env.HUGGING_FACE_API_KEY);
        console.log("Hugging Face SDK initialized from globalThis.HfInference");
        return;
      } catch (err) {
        console.warn("Failed to init global HfInference:", err.message || err);
      }
    }

    // No SDK available — will use fallbacks (simple replies or HTTP endpoints elsewhere)
    console.warn(
      "Hugging Face client not available in runtime, AI features disabled",
    );
    this.hf = null;
  }

  // Ensure HF client exists on-demand (used when Google cannot generate and ALLOW_HF_FALLBACK=true)
  async _ensureHfClient() {
    if (this.hf) return;
    if (!process.env.HUGGING_FACE_API_KEY) {
      console.warn(
        "No HUGGING_FACE_API_KEY configured; cannot use HF fallback",
      );
      return;
    }

    try {
      const mod = await import("@huggingface/inference");
      const HfInference = mod?.HfInference || mod?.default || mod;
      if (typeof HfInference === "function") {
        try {
          this.hf = new HfInference({
            apiKey: process.env.HUGGING_FACE_API_KEY,
          });
          console.log(
            "Hugging Face SDK initialized on-demand via @huggingface/inference",
          );
          return;
        } catch (e) {
          console.warn("On-demand Hugging Face init failed:", e?.message || e);
        }
      }
    } catch (err) {
      console.warn("On-demand HF import failed:", err?.message || err);
    }

    if (typeof globalThis?.HfInference === "function") {
      try {
        this.hf = new globalThis.HfInference(process.env.HUGGING_FACE_API_KEY);
        console.log(
          "Hugging Face SDK initialized from globalThis.HfInference (on-demand)",
        );
      } catch (err) {
        console.warn(
          "Failed to init global HfInference on-demand:",
          err?.message || err,
        );
      }
    }
  }

  // دالة مساعدة لاكتشاف اللغة
  detectLanguage(text) {
    const arabicRegex = /[\u0600-\u06FF]/;
    const englishRegex = /^[a-zA-Z\s]+$/;

    if (arabicRegex.test(text)) {
      return "ar";
    } else if (englishRegex.test(text) || text.length === 0) {
      return "en";
    }
    return "ar"; // افتراضي
  }

  // Normalize Arabic/English text for more robust matching
  normalizeText(t) {
    if (!t) return t;
    let s = String(t).toLowerCase().trim();
    s = s.normalize("NFKC");
    // remove tatweel and diacritics
    s = s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "");
    s = s.replace(/\u0640/g, "");
    // normalize alef variants
    s = s.replace(/[\u0622\u0623\u0625]/g, "ا");
    // normalize teh marbuta to heh
    s = s.replace(/\u0629/g, "ه");
    // normalize ya variants
    s = s.replace(/[\u0649\u064A]/g, "ي");
    // collapse repeated chars
    s = s.replace(/(.)\1{2,}/g, "$1$1");
    // remove punctuation
    s = s.replace(/[.,!?;:()"'«»\[\]{}<>\/\\]/g, " ");
    s = s.replace(/\s+/g, " ").trim();
    return s;
  }

  // Generate useful query variants (rewrites / synonyms) to improve matching
  generateQueryVariants(query, language = "ar") {
    if (!query) return [query];
    const base = this.normalizeText(query);
    const variants = new Set([query, base]);

    // simple Arabic synonym groups
    const synonymGroups = [
      ["انشاء", "انشاؤ", "إنشاء", "عمل", "تكوين", "إنشاؤ"],
      ["غرفة", "قاعة", "روم", "room"],
      ["سريعة", "فورية", "مباشرة", "quick"],
    ];

    for (const grp of synonymGroups) {
      for (const w of grp) {
        if (base.includes(w)) {
          for (const rep of grp) {
            variants.add(base.replace(w, rep));
          }
        }
      }
    }

    // also split words and add each token as possible keyword
    const tokens = base.split(/\s+/).filter(Boolean);
    for (const t of tokens) variants.add(t);

    // simple Arabic stemming for common plural forms to improve matches
    const arabicStems = (tok) => {
      if (!tok) return tok;
      // remove common plural suffixes
      const suffixes = ["ات", "ون", "ين", "ان", "اتِ", "اتُ"];
      for (const s of suffixes) {
        if (tok.endsWith(s) && tok.length - s.length >= 2) {
          return tok.slice(0, -s.length);
        }
      }
      return tok;
    };

    if (language === "ar") {
      for (const t of tokens) {
        const stem = arabicStems(t);
        if (stem && stem !== t) variants.add(stem);
      }
    }

    return Array.from(variants);
  }

  // Extract a simple intent/action from Arabic or English text
  extractIntent(text) {
    if (!text || typeof text !== "string") return null;
    const t = this.normalizeText(text);

    const intents = {
      create: ["انشاء", "إنشاء", "انش", "عمل", "تكوين", "create", "create"],
      join: ["انضم", "دخول", "ادخل", "join", "join"],
      delete: ["حذف", "امسح", "cancel", "delete"],
      modify: ["تعديل", "تغير", "تعديل"],
      greeting: ["مرحبا", "اهلا", "hello", "hi"],
      help: ["مساعد", "مساعدة", "help"],
    };

    for (const [intent, keys] of Object.entries(intents)) {
      for (const k of keys) {
        if (t.includes(this.normalizeText(k))) return intent;
      }
    }

    return null;
  }

  // Format an answer into numbered steps (Arabic/English aware)
  formatAnswerAsSteps(answer, language = "ar") {
    if (!answer || typeof answer !== "string") return answer;
    // try splitting into sentences by punctuation
    const parts = answer
      .split(/[\n\.\?\!]+/) // split on common sentence enders
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length <= 1) return answer;
    // build numbered steps
    const lines = parts.map((p, i) => `${i + 1}. ${p}`);
    return lines.join("\n");
  }

  // تحسين دالة searchKnowledgeBase (RAG / vector search)
  async searchKnowledgeBase(query, language = "ar") {
    console.log("=== Searching Knowledge Base (RAG) ===");
    console.log("Query:", query);
    console.log("Language:", language);

    // Quick check for greetings (fast path)
    const greetings = {
      ar: ["مرحبا", "اهلا", "السلام", "اهلين", "هاي"],
      en: ["hello", "hi", "hey", "greetings"],
    };

    const queryLower = query.toLowerCase().trim();
    if (greetings[language]?.some((g) => queryLower.includes(g))) {
      console.log("Greeting detected, returning welcome message");
      const welcomeMessages = {
        ar: {
          question: "مرحبًا",
          answer:
            "مرحبًا بك! أنا المساعد الذكي لـ Junto. كيف يمكنني مساعدتك اليوم؟",
          topic: "ترحيب",
        },
        en: {
          question: "Hello",
          answer:
            "Hello! I'm the Junto AI assistant. How can I help you today?",
          topic: "Greeting",
        },
      };
      return welcomeMessages[language];
    }

    // Attempt to obtain an embedding, but do not fail the whole flow if embeddings are unavailable.
    let queryEmbedding = null;
    try {
      queryEmbedding = await embeddingService.generate(query);
      if (!queryEmbedding) {
        console.warn(
          "EmbeddingService returned no embedding — will skip vector search and use full-text fallback",
        );
      }
    } catch (embedErr) {
      console.error(
        "Embedding generation threw:",
        embedErr?.message || embedErr,
      );
      queryEmbedding = null;
    }

    // 2. Call the Postgres RPC function `match_knowledge` (via repository) if we have an embedding
    let matches = null;
    if (queryEmbedding && Array.isArray(queryEmbedding)) {
      try {
        matches = await ChatbotVKnowledgeRepository.matchKnowledge(
          queryEmbedding,
          0.45,
          3,
        );
      } catch (rpcErr) {
        console.error("Vector search RPC exception:", rpcErr);
        matches = null;
      }
    } else {
      console.log("Skipping vector search due to missing embedding");
    }

    if (matches && matches.length > 0) {
      console.log("RAG matches found:", matches.length);
      // Prefer highest similarity
      const best = matches[0];
      return {
        question: best.content?.slice(0, 200),
        answer: best.content,
        topic: (best.metadata && best.metadata.topic) || null,
        similarity: best.similarity || null,
      };
    }

    console.log("No vector matches found, falling back to legacy search");

    // Try keywords array search first (more precise for manually added entries)
    try {
      const keywordMatch = await ChatbotKnowledgeRepository.findByKeyword(
        query,
        language,
      );

      if (keywordMatch) {
        return {
          question: keywordMatch.question,
          answer: keywordMatch.answer,
          topic: keywordMatch.category,
        };
      }
    } catch (kErr) {
      console.error("Keyword search exception:", kErr);
      // Fallback to local JSON KB if DB is unavailable
      try {
        const __filename = fileURLToPath(import.meta.url);
        const __dirname = path.dirname(__filename);
        const fallbackPath = path.join(
          __dirname,
          "..",
          "infra",
          "chatbot_kb_fallback.json",
        );
        if (fs.existsSync(fallbackPath)) {
          const raw = fs.readFileSync(fallbackPath, "utf8");
          const local = JSON.parse(raw);
          const qLower = query.toLowerCase();
          for (const item of local) {
            if (
              item.language === language &&
              item.question &&
              item.question.toLowerCase().includes(qLower)
            ) {
              return {
                question: item.question,
                answer: item.answer,
                topic: item.category,
              };
            }
            // keywords match
            if (item.language === language && Array.isArray(item.keywords)) {
              for (const k of item.keywords) {
                if (k && qLower.includes(k.toLowerCase())) {
                  return {
                    question: item.question,
                    answer: item.answer,
                    topic: item.category,
                  };
                }
              }
            }
          }
        }
      } catch (lfErr) {
        console.warn("Local KB fallback failed:", lfErr?.message || lfErr);
      }
    }

    // Query rewriting / variant search: generate normalized and synonym variants
    try {
      const variants = this.generateQueryVariants(query, language);
      for (const v of variants) {
        if (!v || v.length < 2) continue;
        // try keyword lookup first
        try {
          const km = await ChatbotKnowledgeRepository.findByKeyword(
            v,
            language,
          );
          if (km) {
            return {
              question: km.question,
              answer: km.answer,
              topic: km.category,
            };
          }
        } catch (e) {}

        try {
          const ft = await ChatbotKnowledgeRepository.searchByQuestion(v, 3);
          if (ft && ft.length > 0) {
            // If multiple FT results, prefer one whose intent matches the user
            const userIntent = this.extractIntent(query);
            let chosen = null;
            for (const cand of ft) {
              const kbIntent = this.extractIntent(cand.question || cand.answer);
              if (!userIntent || !kbIntent || kbIntent === userIntent) {
                chosen = cand;
                break;
              }
            }
            if (!chosen) {
              // fallback to first if none matched intent
              chosen = ft[0];
            }

            if (chosen) {
              return {
                question: chosen.question,
                answer: chosen.answer,
                topic: chosen.category,
              };
            }
          }
        } catch (e) {}
      }
    } catch (variantErr) {
      console.warn("Variant search failed:", variantErr?.message || variantErr);
    }

    // Fallback: simple full-text search in chatbot_knowledge table
    try {
      const ftResults = await ChatbotKnowledgeRepository.searchByQuestion(
        query,
        3,
      );

      if (ftResults && ftResults.length > 0) {
        const userIntent = this.extractIntent(query);
        let chosen = null;
        for (const cand of ftResults) {
          const kbIntent = this.extractIntent(cand.question || cand.answer);
          if (!userIntent || !kbIntent || kbIntent === userIntent) {
            chosen = cand;
            break;
          }
        }
        if (!chosen) chosen = ftResults[0];
        if (chosen) {
          return {
            question: chosen.question,
            answer: chosen.answer,
            topic: chosen.category,
          };
        }
      }
    } catch (ftErr) {
      console.error("FT search error:", ftErr);
    }

    // Try normalized query variants (Arabic normalization, remove diacritics, collapse repeats)
    try {
      const normalizeArabic = (t) => {
        if (!t) return t;
        let s = String(t).toLowerCase().trim();
        // Unicode normalize
        s = s.normalize("NFKC");
        // remove tatweel and diacritics
        s = s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "");
        s = s.replace(/\u0640/g, "");
        // normalize alef variants
        s = s.replace(/[\u0622\u0623\u0625]/g, "ا");
        // normalize teh marbuta to heh
        s = s.replace(/\u0629/g, "ه");
        // normalize ya variants
        s = s.replace(/[\u0649\u064A]/g, "ي");
        // collapse repeated chars (more than 2 -> 2)
        s = s.replace(/(.)\1{2,}/g, "$1$1");
        // remove punctuation
        s = s.replace(/[\u0600-\u06FF\w\s]|[^\w\s]/g, (m) => m);
        s = s.replace(/[.,!?;:()"'«»\[\]{}<>\/\\]/g, " ");
        s = s.replace(/\s+/g, " ").trim();
        return s;
      };

      const normalized = normalizeArabic(query);
      if (normalized && normalized !== query) {
        const normResults = await ChatbotKnowledgeRepository.searchByQuestion(
          normalized,
          3,
        );
        if (normResults && normResults.length > 0) {
          const first = normResults[0];
          return {
            question: first.question,
            answer: first.answer,
            topic: first.category,
          };
        }
      }
    } catch (normErr) {
      console.error("Normalized FT search error:", normErr);
    }

    return null;
  }

  // تحسين دالة generateAIResponse
  async generateAIResponse(prompt, context = [], language = "ar") {
    console.log("=== Generating AI Response ===");
    console.log("Prompt length:", prompt.length);
    console.log("Language:", language);

    // Force Gemini when available. You can opt into HF fallback by setting ALLOW_HF_FALLBACK=true
    const allowHf = process.env.ALLOW_HF_FALLBACK === "true";

    if (googleAIService?.ready) {
      console.log("GoogleAIService available — generating via Gemini Flash...");

      // If the Google service can generate, use it. Otherwise consider HF fallback.
      if (googleAIService.canGenerate) {
        try {
          const gResp = await googleAIService.generateText(prompt, {
            model:
              process.env.CHATBOT_GOOGLE_MODEL ||
              process.env.AI_MODEL ||
              "gemini-1.5-flash",
            config: {
              maxOutputTokens: parseInt(process.env.CHATBOT_MAX_TOKENS) || 500,
              temperature: parseFloat(process.env.CHATBOT_TEMPERATURE) || 0.7,
            },
          });

          if (gResp) {
            console.log("GoogleAIService response length:", gResp.length);
            return gResp;
          }

          console.error("GoogleAIService returned empty response; aborting.");
          return language === "ar"
            ? "عذرًا، واجهت صعوبة في معالجة سؤالك بواسطة خدمة الذكاء الاصطناعي، يرجى إعادة المحاولة لاحقًا."
            : "Sorry, I’m currently having trouble processing your request. Please try again later.";
        } catch (e) {
          console.error("GoogleAIService generation failed:", e?.message || e);
          return language === "ar"
            ? "عذرًا، واجهت صعوبة في معالجة سؤالك بواسطة خدمة الذكاء الاصطناعي، يرجى إعادة المحاولة لاحقًا."
            : "Sorry, I’m currently having trouble processing your request. Please try again later.";
        }
      }

      // If here, Google is available but cannot generate text
      console.warn(
        "GoogleAIService is available but cannot generate text (missing client methods)",
      );

      if (!allowHf) {
        console.warn(
          "HF fallback is disabled (ALLOW_HF_FALLBACK=false) — returning informative message",
        );
        return language === "ar"
          ? "عذرًا، نظام الذكاء الاصطناعي الخاص بـ Google غير قادر على إنشاء استجابة نصية في الوقت الحالي. يمكنك تمكين بدائل (Hugging Face) عن طريق ضبط ALLOW_HF_FALLBACK=true في بيئة التشغيل أو تحديث حزمة @google/genai للحصول على دعم التوليد."
          : "Sorry, Google AI service cannot generate text right now. You can enable a fallback provider (Hugging Face) by setting ALLOW_HF_FALLBACK=true in the environment or upgrade @google/genai for generation support.";
      }

      // Try to ensure HF client on-demand and use it if available
      await this._ensureHfClient();
      if (this.hf) {
        console.log("Using Hugging Face as generation fallback (on-demand)");
        const candidates = [
          process.env.CHATBOT_MODEL,
          // Prefer the new GPT-5 Mini if available on the inference provider
          "gpt-5-mini",
          "gpt2",
          "distilgpt2",
          "google/flan-t5-large",
        ]
          .filter(Boolean)
          .map((m) => m.toString());

        const simplifiedPrompt = `You are a helpful assistant for Junto meeting system.\nUser asks: ${prompt}\nLanguage: ${language}\nProvide a helpful response in ${language}:`;

        const attemptErrors = [];
        for (const candidate of candidates) {
          try {
            console.log("Hugging Face: trying model", candidate);
            const hfResp = await this.hf.textGeneration({
              model: candidate,
              inputs: simplifiedPrompt,
              parameters: {
                max_new_tokens: parseInt(process.env.CHATBOT_MAX_TOKENS) || 200,
              },
            });

            const out =
              hfResp &&
              (hfResp[0]?.generated_text || hfResp?.generated_text || null);
            if (out) {
              console.log(
                "Hugging Face generation succeeded with model",
                candidate,
              );
              return out;
            }

            console.warn("Hugging Face returned no text for model", candidate);
            attemptErrors.push({ model: candidate, error: "no_output" });
          } catch (hfErr) {
            const msg = hfErr?.message || hfErr;
            console.warn("Hugging Face model failed:", candidate, msg);
            attemptErrors.push({ model: candidate, error: msg });
            // try next candidate
          }
        }

        // If we reach here, all HF candidates failed
        console.error(
          "Hugging Face fallback failed for all tried models:",
          attemptErrors,
        );

        // If many failures relate to "No Inference Provider" or auth, give actionable guidance
        const providerIssues = attemptErrors.filter((a) =>
          /No Inference Provider|provider|permissions|authentication|insufficient permissions/i.test(
            a.error,
          ),
        );
        if (providerIssues.length) {
          return language === "ar"
            ? "عذرًا، لم يتمكن مزوّد الاستدلال (Inference Provider) لحساب Hugging Face من تشغيل النماذج المطلوبة. يرجى التحقق من إعدادات مزوّد الاستدلال في حسابك (https://huggingface.co/settings/inference-providers) أو استخدام نموذج عام مثل gpt2 عبر تعيين CHATBOT_MODEL=gpt2 في .env."
            : "Sorry, your Hugging Face account does not have an available Inference Provider for the requested models. Please check https://huggingface.co/settings/inference-providers or set CHATBOT_MODEL=gpt2 in your .env to use a public model.";
        }

        return language === "ar"
          ? "عذرًا، فشل توليد الرد باستخدام موفّر بديل. يرجى المحاولة لاحقًا."
          : "Sorry, fallback generation failed. Please try again later.";
      }

      // If we reach here, no provider could generate
      return language === "ar"
        ? "عذرًا، غير قادر على إنشاء استجابة في الوقت الحالي. يرجى المحاولة لاحقًا."
        : "Sorry, I cannot create a response right now. Please try again later.";
    }

    // إذا لم يكن Hugging Face متاحًا، استخدم ردود ذكية مسبقة
    if (!this.hf || !allowHf) {
      console.log(
        "Using fallback responses (no AI available or HF fallback disabled)",
      );
      const fallbackResponses = {
        ar: {
          greetings: "مرحبًا! كيف يمكنني مساعدتك في نظام Junto اليوم؟",
          general:
            "أنا مساعد Junto الذكي. يمكنني مساعدتك في:\n1. إنشاء غرف الاجتماعات\n2. إدارة مساحات العمل\n3. حل مشاكل الصوت والفيديو\n4. شرح ميزات النظام\n\nما الذي تحتاج مساعدة فيه؟",
          error:
            "عذرًا، حاليًا لا أستطيع الوصول إلى نظام الذكاء الاصطناعي. يمكنني مساعدتك من خلال قاعدة المعرفة المتوفرة.",
        },
        en: {
          greetings: "Hello! How can I help you with Junto system today?",
          general:
            "I'm the Junto AI assistant. I can help you with:\n1. Creating meeting rooms\n2. Managing workspaces\n3. Troubleshooting audio/video issues\n4. Explaining system features\n\nWhat do you need help with?",
          error:
            "Sorry, I cannot access the AI system at the moment. I can help you through the available knowledge base.",
        },
      };

      // اختيار الرد المناسب بناءً على المحتوى
      const promptLower = prompt.toLowerCase();
      if (
        promptLower.includes("hello") ||
        promptLower.includes("hi") ||
        promptLower.includes("مرحبا") ||
        promptLower.includes("اهلا")
      ) {
        return fallbackResponses[language].greetings;
      } else if (
        promptLower.includes("help") ||
        promptLower.includes("مساعده")
      ) {
        return fallbackResponses[language].general;
      } else {
        return fallbackResponses[language].error;
      }
    }

    try {
      // استخدام نموذج أكثر موثوقية
      // Use GPT-5 Mini by default for all clients when available
      const model = process.env.CHATBOT_MODEL || "gpt-5-mini"; // fallback to gpt-5-mini
      console.log("Using model:", model);

      // تبسيط الـ prompt
      const simplifiedPrompt = `You are a helpful assistant for Junto meeting system.
      User asks: ${prompt}
      Language: ${language}
      Provide a helpful response in ${language}:`;

      console.log("Calling Hugging Face API with simplified prompt...");

      const response = await this.hf.textGeneration({
        model: model,
        inputs: simplifiedPrompt,
        parameters: {
          max_new_tokens: parseInt(process.env.CHATBOT_MAX_TOKENS) || 200, // تقليل عدد الكلمات
          temperature: parseFloat(process.env.CHATBOT_TEMPERATURE) || 0.7,
          do_sample: true,
          return_full_text: false,
        },
      });

      console.log("AI response received");

      let generatedText = response.generated_text || "";

      // تنظيف النص إذا كان طويلاً جداً
      if (generatedText.length > 1000) {
        generatedText = generatedText.substring(0, 1000) + "...";
      }

      const sanitizedResponse = this.sanitizeText(generatedText);
      return sanitizedResponse || this.getFallbackResponse(language);
    } catch (error) {
      console.error("AI Generation Error:", error.message);

      // ردود بديلة حسب نوع الخطأ
      const fallbackResponses = {
        ar: "عذرًا، واجهت صعوبة في معالجة سؤالك. هل يمكنك إعادة صياغته أو تجربة سؤال آخر حول نظام Junto؟",
        en: "Sorry, I had trouble processing your question. Could you rephrase it or try another question about the Junto system?",
      };

      return fallbackResponses[language] || fallbackResponses.ar;
    }
  }

  getFallbackResponse(language) {
    const responses = {
      ar: "مرحبًا! أنا مساعد Junto. يمكنني الإجابة على أسئلتك حول إنشاء الاجتماعات، إدارة المساحات، وحل المشاكل التقنية.",
      en: "Hello! I'm the Junto assistant. I can answer questions about creating meetings, managing workspaces, and technical troubleshooting.",
    };
    return responses[language] || responses.ar;
  }

  // Return a user-facing template response if any template matches the message.
  getTemplateResponse(userMessage, language = "ar") {
    try {
      if (!this.userTemplates) return null;
      const lang = language && this.userTemplates[language] ? language : "en";
      const templates =
        this.userTemplates[lang] || this.userTemplates["en"] || {};
      const msg = (userMessage || "").toLowerCase();

      // Greeting quick match
      if (templates.greeting && Array.isArray(templates.greeting.variants)) {
        for (const v of templates.greeting.variants) {
          if (v && msg.includes(v.toLowerCase()))
            return templates.greeting.response;
        }
      }

      // Direct question match
      for (const [key, tpl] of Object.entries(templates)) {
        if (!tpl) continue;
        if (typeof tpl.question === "string" && tpl.question.length > 2) {
          const q = tpl.question.toLowerCase();
          if (msg.includes(q)) return tpl.response || null;
        }
      }

      // Use keywords defined in templates if present
      for (const [tplKey, tpl] of Object.entries(templates)) {
        if (!tpl) continue;
        const keys = tpl.keywords || [];
        for (const k of keys) {
          if (k && msg.includes(k.toLowerCase())) {
            // If template contains placeholders, attempt to render them
            if (
              typeof tpl.response === "string" &&
              tpl.response.includes("{{")
            ) {
              const vars = {};
              // Try to extract common variables from the user message (e.g., meetingName)
              if (tpl.response.includes("{{meetingName}}")) {
                vars.meetingName =
                  this.extractMeetingNameFromText(userMessage) || "";
              }
              return this.renderTemplate(tpl.response, vars) || null;
            }
            return tpl.response || null;
          }
        }
      }

      return null;
    } catch (err) {
      console.warn("getTemplateResponse error:", err?.message || err);
      return null;
    }
  }

  // Render template placeholders like {{meetingName}} using provided vars
  renderTemplate(templateString, vars = {}) {
    if (!templateString || typeof templateString !== "string")
      return templateString;
    return templateString.replace(/{{\s*([a-zA-Z0-9_]+)\s*}}/g, (m, key) => {
      const v = vars[key];
      return v == null ? "" : String(v);
    });
  }

  // Very small heuristic to extract a meeting name from a user message
  extractMeetingNameFromText(text) {
    if (!text || typeof text !== "string") return null;
    // 1) quoted phrase
    const quoteMatch = text.match(/["'“”](.{2,100})["'“”]/);
    if (quoteMatch && quoteMatch[1]) return quoteMatch[1].trim();

    // 2) phrases like 'Who is attending Sprint Planning' or 'participants for Sprint Planning'
    const afterKeywords = text.match(
      /(?:for|about|of|عن|لـ|لطبيق)?\s*([^?\n]{2,80})$/i,
    );
    if (afterKeywords && afterKeywords[1]) {
      const candidate = afterKeywords[1].trim();
      // avoid returning very short words like 'me' or 'it'
      if (candidate.length > 2 && candidate.split(" ").length <= 8)
        return candidate.replace(/[?.!]+$/g, "").trim();
    }

    // 3) fallback: no extraction
    return null;
  }

  // تحسين دالة processMessage
  async processMessage(userMessage, userId, language = "ar") {
    console.log("=== Processing Message ===");
    console.log("User message:", userMessage);
    console.log("Detected language:", language);

    // اكتشاف اللغة من الرسالة إذا لم تكن محددة جيدًا
    if (!language || language === "auto") {
      const detectedLang = this.detectLanguage(userMessage);
      if (detectedLang !== language) {
        language = detectedLang;
        console.log("Language corrected to:", language);
      }
    }

    // 1. البحث في قاعدة المعرفة أولاً
    // 0. Try user-facing templates first (fast path)
    try {
      const tplResp = this.getTemplateResponse
        ? this.getTemplateResponse(userMessage, language)
        : null;
      if (tplResp) {
        console.log("Using template response");
        return {
          response: tplResp,
          source: "template",
          timestamp: new Date().toISOString(),
        };
      }
    } catch (tplErr) {
      console.warn("Template matching failed:", tplErr?.message || tplErr);
    }

    console.log("Searching knowledge base...");
    const knowledgeMatch = await this.searchKnowledgeBase(
      userMessage,
      language,
    );

    if (knowledgeMatch) {
      console.log("Using knowledge base answer");

      // Enforce strict intent matching per policy: extract intent from user and from KB entry
      const userIntent = this.extractIntent(userMessage || "");
      const kbIntent = this.extractIntent(
        knowledgeMatch.question || knowledgeMatch.answer || "",
      );

      // If KB has no clear intent, we allow returning the KB answer.
      // Strict refusal only applies when there is no KB match at all
      // or when intents explicitly conflict without token overlap.

      // If intents differ, attempt a lightweight token-overlap check before refusing.
      if (userIntent && kbIntent !== userIntent) {
        try {
          const normUser = this.normalizeText(userMessage || "");
          const normKb = this.normalizeText(
            knowledgeMatch.question || knowledgeMatch.answer || "",
          );
          const userTokens = new Set(
            (normUser || "").split(/\s+/).filter(Boolean),
          );
          const kbTokens = new Set((normKb || "").split(/\s+/).filter(Boolean));
          let overlap = 0;
          for (const t of userTokens) if (kbTokens.has(t)) overlap++;

          // also check keywords if provided
          const kbKeywords = (knowledgeMatch.keywords || []).map((k) =>
            this.normalizeText(k || ""),
          );
          for (const k of kbKeywords) if (userTokens.has(k)) overlap++;

          if (overlap > 0) {
            console.log(
              "Intent mismatch but token overlap found — accepting KB answer",
              { userIntent, kbIntent, overlap },
            );
            // allow
          } else {
            console.log(
              "Intent mismatch and no token overlap - refusing to answer",
              { userIntent, kbIntent },
            );
            return {
              response:
                "عذرًا، هذه المعلومة غير متوفرة في قاعدة البيانات حاليًا.",
              source: "knowledge_base",
              topic: knowledgeMatch.topic || knowledgeMatch.question,
            };
          }
        } catch (e) {
          console.warn(
            "Intent mismatch check failed, refusing:",
            e?.message || e,
          );
          return {
            response:
              "عذرًا، هذه المعلومة غير متوفرة في قاعدة البيانات حاليًا.",
            source: "knowledge_base",
            topic: knowledgeMatch.topic || knowledgeMatch.question,
          };
        }
      }

      // Format KB answer as numbered steps when possible
      const formatted = this.formatAnswerAsSteps(
        knowledgeMatch.answer,
        language,
      );

      return {
        response: formatted || knowledgeMatch.answer,
        source: knowledgeMatch.similarity ? "vector_db" : "knowledge_base",
        topic: knowledgeMatch.topic || knowledgeMatch.question,
      };
    }

    // If we reach here there was no KB match. Enforce strict KB-only policy
    // by default: do NOT generate answers from general knowledge. Instead
    // refuse with the strict system prompt text. You can override by setting
    // CHATBOT_ALLOW_AI_FALLBACK=true in the environment (not recommended
    // if you want to strictly limit answers to Junto KB).

    const allowAIFallback = process.env.CHATBOT_ALLOW_AI_FALLBACK === "true";

    if (!allowAIFallback) {
      // If KB is completely empty, or simply no match was found, return the
      // exact refusal phrase required by the system prompt (Arabic) when
      // language is Arabic, otherwise an English equivalent.
      const arMsg =
        "عذراً، هذه المعلومة غير متوفرة في دليل استخدام Junto حالياً. هذا المساعد يقتصر على معلومات موثقة داخل دليل Junto ولا يولّد إجابات عامة من نماذج خارجية (مثل Gemini) إلا إذا تم تمكين ذلك صراحةً بواسطة المسؤول.";
      const enMsg =
        "Sorry, this information is not available in the Junto user guide currently. This assistant is limited to documented Junto knowledge and will not generate general answers using external models (e.g. Gemini) unless AI fallback is explicitly enabled by an administrator.";

      // Additionally check quickly whether KB has any entries at all to log
      // and help debugging (non-blocking if the repository method fails)
      try {
        const hasEntries = await ChatbotKnowledgeRepository.hasActiveEntries();
        if (!hasEntries) {
          console.log(
            "Knowledge base is empty — refusing to answer from general knowledge per strict policy.",
          );
        } else {
          console.log(
            "Knowledge base has entries but no match was found — refusing to answer from general knowledge per strict policy.",
          );
        }
      } catch (e) {
        console.warn("Failed to check KB entries existence:", e?.message || e);
      }

      return {
        response: language === "ar" ? arMsg : enMsg,
        source: "knowledge_base",
        timestamp: new Date().toISOString(),
      };
    }

    // If an operator explicitly enabled AI fallback via env, continue to
    // generate a response as before.

    console.log(
      "AI fallback enabled via CHATBOT_ALLOW_AI_FALLBACK — generating AI response...",
    );

    // 2. إعداد سياق بسيط
    const context = this.conversationHistory.get(userId) || [];

    // 3. إنشاء prompt بسيط
    const prompt = `User message: ${userMessage}\nLanguage: ${language}`;

    // 4. توليد الرد
    const aiResponse = await this.generateAIResponse(prompt, context, language);

    // 5. تحديث التاريخ
    context.push(
      { role: "user", content: userMessage },
      { role: "assistant", content: aiResponse },
    );

    // الاحتفاظ بعدد محدود من الرسائل
    if (context.length > this.contextSize * 2) {
      context.splice(0, context.length - this.contextSize * 2);
    }

    this.conversationHistory.set(userId, context);

    return {
      response: aiResponse,
      source: "ai_model",
      timestamp: new Date().toISOString(),
    };
  }
}

export default new ChatbotService();
