import axios from "axios";
import RoomAiSettingsRepository from "../../infra/drizzle/repositories/RoomAiSettingsRepository.js";
import AiTranslationsRepository from "../../infra/drizzle/repositories/AiTranslationsRepository.js";

export class TranslationService {
  constructor() {
    this.cache = new Map();
    this.cacheTTL = 3600000; // 1 hour cache
    this.providers = ["python", "libretranslate"];
  }

  async initialize(roomId) {
    console.log(`🌐 Initializing translation service for room ${roomId}`);
    this.roomId = roomId;

    // Load room translation settings using repository
    const settings = await RoomAiSettingsRepository.findByRoom(roomId);

    if (settings) {
      this.settings = settings;
    } else {
      // Default settings
      this.settings = {
        default_source_lang: "auto",
        default_target_lang: "en",
        auto_translate: true,
        realtime_translation_enabled: true,
      };
    }

    return true;
  }

  async cleanup(roomId) {
    console.log(`🧹 Cleaning up translation service for room ${roomId}`);
    this.cache.clear();
  }

  async translate(text, sourceLang, targetLang, options = {}) {
    if (!text || !text.trim()) {
      return { translatedText: text, confidence: 1 };
    }

    // Check cache first
    const cacheKey = `${text}-${sourceLang}-${targetLang}`;
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      return cached;
    }

    try {
      let translation;

      // Try providers in order
      for (const provider of this.providers) {
        try {
          switch (provider) {
            case "libretranslate":
              translation = await this.translateWithLibreTranslate(
                text,
                sourceLang,
                targetLang,
              );
              break;
            case "python":
              translation = await this.translateWithPython(
                text,
                sourceLang,
                targetLang,
              );
              break;
          }

          if (translation && translation.translatedText) {
            this.saveToCache(cacheKey, translation);
            break;
          }
        } catch (error) {
          console.warn(
            `⚠️ Translation failed with ${provider}:`,
            error.message,
          );
          continue;
        }
      }

      if (!translation || !translation.translatedText) {
        throw new Error("All translation providers failed");
      }

      // Save to database for analytics
      await this.saveTranslationToDB(
        text,
        translation.translatedText,
        sourceLang,
        targetLang,
      );

      return translation;
    } catch (error) {
      console.error("❌ Translation error:", error);
      // Fallback: return original text
      return {
        translatedText: text,
        confidence: 0,
        error: error.message,
      };
    }
  }

  async translateWithLibreTranslate(text, sourceLang, targetLang) {
    try {
      const response = await axios.post(
        "https://libretranslate.com/translate",
        {
          q: text,
          source: sourceLang === "auto" ? "auto" : sourceLang,
          target: targetLang,
          format: "text",
        },
        {
          headers: {
            "Content-Type": "application/json",
          },
          timeout: 5000,
        },
      );

      if (response.data && response.data.translatedText) {
        return {
          translatedText: response.data.translatedText,
          confidence: 0.8,
          provider: "libretranslate",
        };
      }
      throw new Error("Unexpected response from LibreTranslate");
    } catch (error) {
      throw new Error(`LibreTranslate: ${error.message}`);
    }
  }

  async translateWithPython(text, sourceLang, targetLang) {
    try {
      // Dynamically import the local python bridge to avoid top-level circular deps
      const mod = await import("./translate.js");
      const translateText = mod && mod.default ? mod.default : mod;
      if (typeof translateText !== "function") {
        throw new Error("Local translator unavailable");
      }

      // normalize language codes to base (e.g., en-US -> en) because Argos expects base codes
      const srcCode =
        sourceLang && String(sourceLang).length
          ? String(sourceLang).split("-")[0]
          : "auto";
      const tgtCode =
        targetLang && String(targetLang).length
          ? String(targetLang).split("-")[0]
          : null;
      const translated = await translateText(text, srcCode, tgtCode);
      if (translated && typeof translated === "string") {
        return {
          translatedText: translated,
          confidence: 0.85,
          provider: "python",
        };
      }

      throw new Error("Local translator returned invalid response");
    } catch (error) {
      throw new Error(`Python Translate: ${error && (error.message || error)}`);
    }
  }

  async translateBatch(texts, sourceLang, targetLang) {
    const translations = [];

    for (const text of texts) {
      try {
        const translation = await this.translate(text, sourceLang, targetLang);
        translations.push(translation);
      } catch (error) {
        translations.push({
          original: text,
          translated: text,
          error: error.message,
        });
      }
    }

    return translations;
  }

  async saveTranslationToDB(original, translated, sourceLang, targetLang) {
    try {
      await AiTranslationsRepository.create({
        room_id: this.roomId,
        original_text: original,
        translated_text: translated,
        source_lang: sourceLang,
        target_lang: targetLang,
        is_realtime: true,
        translation_quality: 0.8,
        created_at: new Date(),
      });
    } catch (error) {
      console.error("❌ Failed to save translation to DB:", error);
    }
  }

  async getTranslationHistory(limit = 50) {
    try {
      const rows = await AiTranslationsRepository.findMany({
        where: { room_id: this.roomId },
        page: 1,
        limit,
      });

      // order descending by created_at
      return (rows || []).sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at),
      );
    } catch (error) {
      console.error("❌ Failed to get translation history:", error);
      return [];
    }
  }

  getFromCache(key) {
    const item = this.cache.get(key);
    if (item && Date.now() - item.timestamp < this.cacheTTL) {
      return item.value;
    }
    this.cache.delete(key);
    return null;
  }

  saveToCache(key, value) {
    this.cache.set(key, {
      value: value,
      timestamp: Date.now(),
    });

    // Clean up old cache entries
    if (this.cache.size > 1000) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }
  }

  clearCache() {
    this.cache.clear();
  }

  getCacheStats() {
    return {
      size: this.cache.size,
      hits: this.cacheHits || 0,
    };
  }
}
