// Web Worker للترجمة المتوازية
self.onmessage = async function (event) {
  const { task, data, id } = event.data;

  try {
    let result;

    switch (task) {
      case "translate":
        result = await translateText(data);
        break;
      case "detect-language":
        result = await detectLanguage(data);
        break;
      case "batch-translate":
        result = await batchTranslate(data);
        break;
    }

    self.postMessage({ success: true, result, id });
  } catch (error) {
    self.postMessage({ success: false, error: error.message, id });
  }
};

async function translateText(data) {
  const { text, sourceLang, targetLang } = data;

  if (!text || !text.trim()) {
    return { translatedText: text, sourceLang, targetLang, confidence: 0 };
  }

  if (sourceLang === targetLang) {
    return { translatedText: text, sourceLang, targetLang, confidence: 1 };
  }

  // المحاولة مع LibreTranslate أولاً (مجاني)
  try {
    const response = await fetch("https://libretranslate.com/translate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        q: text,
        source: sourceLang,
        target: targetLang,
        format: "text",
      }),
    });

    if (response.ok) {
      const result = await response.json();
      return {
        translatedText: result.translatedText,
        sourceLang: sourceLang,
        targetLang: targetLang,
        confidence: 0.8,
        service: "libretranslate",
      };
    }
  } catch (error) {
    console.warn("LibreTranslate failed:", error);
  }

  // المحاولة مع Google Translate API (مجاني)
  try {
    const googleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(
      text
    )}`;

    const response = await fetch(googleUrl);

    if (response.ok) {
      const result = await response.json();
      const translatedText = result[0].map((item) => item[0]).join("");

      return {
        translatedText: translatedText,
        sourceLang: sourceLang,
        targetLang: targetLang,
        confidence: 0.9,
        service: "google",
      };
    }
  } catch (error) {
    console.warn("Google Translate failed:", error);
  }

  // ترجمة بسيطة للمصطلحات الشائعة (كبديل احتياطي)
  const simpleTranslations = {
    ar: {
      hello: "مرحباً",
      "thank you": "شكراً",
      "good morning": "صباح الخير",
      goodbye: "مع السلامة",
      yes: "نعم",
      no: "لا",
    },
    en: {
      مرحباً: "hello",
      شكراً: "thank you",
      "صباح الخير": "good morning",
      "مع السلامة": "goodbye",
      نعم: "yes",
      لا: "no",
    },
  };

  const lowercaseText = text.toLowerCase();
  if (
    simpleTranslations[targetLang] &&
    simpleTranslations[targetLang][lowercaseText]
  ) {
    return {
      translatedText: simpleTranslations[targetLang][lowercaseText],
      sourceLang: sourceLang,
      targetLang: targetLang,
      confidence: 0.5,
      service: "simple",
    };
  }

  // في حالة فشل جميع الخدمات، نعيد النص الأصلي
  return {
    translatedText: text,
    sourceLang: sourceLang,
    targetLang: targetLang,
    confidence: 0.1,
    service: "none",
  };
}

async function detectLanguage(data) {
  const { text } = data;

  if (!text) return { language: "en", confidence: 0 };

  // استخدام خدمة كشف اللغة المجانية
  try {
    const response = await fetch("https://libretranslate.com/detect", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        q: text,
      }),
    });

    if (response.ok) {
      const result = await response.json();
      return {
        language: result[0]?.language || "en",
        confidence: result[0]?.confidence || 0,
        service: "libretranslate",
      };
    }
  } catch (error) {
    console.warn("Language detection failed:", error);
  }

  // كشف بسيط للغة بناءً على الأحرف
  const arabicRegex = /[\u0600-\u06FF]/;
  const englishRegex = /[A-Za-z]/;
  const frenchRegex = /[éèêëàâäçîïôöùûü]/i;
  const spanishRegex = /[áéíóúñ¿¡]/i;

  const arabicCount = (text.match(arabicRegex) || []).length;
  const englishCount = (text.match(/[A-Za-z]/g) || []).length;
  const frenchCount = (text.match(frenchRegex) || []).length;
  const spanishCount = (text.match(spanishRegex) || []).length;

  if (arabicCount > englishCount && arabicCount > 0) {
    return { language: "ar", confidence: 0.7, service: "regex" };
  } else if (frenchCount > 0) {
    return { language: "fr", confidence: 0.6, service: "regex" };
  } else if (spanishCount > 0) {
    return { language: "es", confidence: 0.6, service: "regex" };
  } else if (englishCount > 0) {
    return { language: "en", confidence: 0.7, service: "regex" };
  }

  return { language: "en", confidence: 0.5, service: "default" };
}

async function batchTranslate(data) {
  const { texts, sourceLang, targetLang } = data;
  const results = [];

  for (const text of texts) {
    const result = await translateText({ text, sourceLang, targetLang });
    results.push(result);

    // تأخير بسيط لتجنب تجاوز حدود API
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  return results;
}
