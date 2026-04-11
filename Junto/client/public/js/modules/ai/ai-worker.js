// Web Worker للمعالجة المتوازية
self.onmessage = async function (event) {
  const { task, data, id } = event.data;

  try {
    let result;

    switch (task) {
      case "processTranslation":
        result = await processTranslation(data);
        break;

      case "analyzeText":
        result = await analyzeText(data);
        break;

      case "extractEntities":
        result = await extractEntities(data);
        break;

      case "summarizeText":
        result = await summarizeText(data);
        break;
    }

    self.postMessage({ success: true, result, id });
  } catch (error) {
    self.postMessage({ success: false, error: error.message, id });
  }
};

async function processTranslation(data) {
  const { text, sourceLang, targetLang, speakerId } = data;

  // استخدام خدمة ترجمة مجانية (LibreTranslate)
  if (targetLang === "ar" || sourceLang === "ar") {
    return await translateWithLibreTranslate(text, sourceLang, targetLang);
  }

  // استخدام Google Translate API المجاني (محدود)
  return await translateWithGoogle(text, sourceLang, targetLang);
}

async function translateWithLibreTranslate(text, sourceLang, targetLang) {
  try {
    const response = await fetch("https://libretranslate.com/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        q: text,
        source: sourceLang === "auto" ? "auto" : sourceLang,
        target: targetLang,
        format: "text",
      }),
    });

    if (response.ok) {
      const data = await response.json();
      return {
        original: text,
        translated: data.translatedText,
        sourceLang: sourceLang,
        targetLang: targetLang,
        confidence: 0.8,
      };
    }
  } catch (error) {
    console.warn("⚠️ فشل ترجمة LibreTranslate:", error);
  }

  // ترجمة بسيطة كبديل
  return {
    original: text,
    translated: text, // في حالة الفشل نعيد النص الأصلي
    sourceLang: sourceLang,
    targetLang: targetLang,
    confidence: 0.1,
  };
}

async function translateWithGoogle(text, sourceLang, targetLang) {
  // استخدام Google Translate API (محدود)
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(
      text
    )}`;
    const response = await fetch(url);

    if (response.ok) {
      const data = await response.json();
      const translated = data[0].map((item) => item[0]).join("");

      return {
        original: text,
        translated: translated,
        sourceLang: sourceLang,
        targetLang: targetLang,
        confidence: 0.9,
      };
    }
  } catch (error) {
    console.warn("⚠️ فشل ترجمة Google:", error);
  }

  return {
    original: text,
    translated: text,
    sourceLang: sourceLang,
    targetLang: targetLang,
    confidence: 0.1,
  };
}

async function analyzeText(data) {
  const { text, speaker, roomId, timestamp } = data;

  // تحليل النص لاكتشاف المهام والأسئلة
  const analysis = {
    actionItems: [],
    questions: [],
    sentiments: [],
    keywords: [],
  };

  // اكتشاف المهام
  const taskPatterns = [
    { pattern: /سأقوم بـ (.+?)(?:\.|$)/, group: 1 },
    { pattern: /سأعمل على (.+?)(?:\.|$)/, group: 1 },
    { pattern: /سأحضر (.+?)(?:\.|$)/, group: 1 },
    { pattern: /I will (.+?)(?:\.|$)/, group: 1 },
    { pattern: /I'll work on (.+?)(?:\.|$)/, group: 1 },
  ];

  for (const { pattern, group } of taskPatterns) {
    const match = text.match(pattern);
    if (match) {
      analysis.actionItems.push({
        task: match[group].trim(),
        speaker: speaker,
        timestamp: timestamp,
      });
    }
  }

  // اكتشاف الأسئلة
  if (text.includes("؟") || text.includes("?")) {
    analysis.questions.push({
      question: text,
      speaker: speaker,
      timestamp: timestamp,
    });
  }

  // استخراج الكلمات المفتاحية
  const words = text
    .toLowerCase()
    .replace(/[^\w\s\u0600-\u06FF]/g, "")
    .split(/\s+/)
    .filter((word) => word.length > 2);

  const commonWords = [
    "the",
    "and",
    "that",
    "have",
    "for",
    "مع",
    "من",
    "في",
    "على",
    "عن",
    "كان",
  ];
  analysis.keywords = words
    .filter((word) => !commonWords.includes(word))
    .slice(0, 5);

  return analysis;
}

async function extractEntities(data) {
  const { text } = data;

  // استخراج الكيانات البسيطة (أسماء، تواريخ، إلخ)
  const entities = {
    people: [],
    dates: [],
    organizations: [],
    locations: [],
  };

  // أنماط بسيطة لاكتشاف الأسماء العربية
  const arabicNamePattern = /[آأإاـئء-ي]{3,} [آأإاـئء-ي]{3,}/g;
  const englishNamePattern = /[A-Z][a-z]+ [A-Z][a-z]+/g;

  // اكتشاف الأسماء
  const arabicNames = text.match(arabicNamePattern) || [];
  const englishNames = text.match(englishNamePattern) || [];

  entities.people = [...arabicNames, ...englishNames];

  // اكتشاف التواريخ
  const datePatterns = [
    /\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/g, // 31/12/2023
    /\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}/g, // 2023-12-31
    /(?:يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)\s+\d{1,2}/g,
  ];

  for (const pattern of datePatterns) {
    const dates = text.match(pattern) || [];
    entities.dates.push(...dates);
  }

  return entities;
}

async function summarizeText(data) {
  const { text, maxLength = 100 } = data;

  // تلخيص نص بسيط
  const sentences = text.split(/[.!؟]/).filter((s) => s.trim().length > 0);

  if (sentences.length <= 3) {
    return text;
  }

  // اختيار الجمل الأطول (تقريب بسيط)
  const importantSentences = sentences
    .sort((a, b) => b.length - a.length)
    .slice(0, Math.min(3, Math.ceil(sentences.length / 2)));

  return importantSentences.join(". ") + ".";
}
