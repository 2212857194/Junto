// server/src/services/spellCheckService.js
export class SpellCheckService {
  constructor() {
    this.commonWords = new Set([
      // English common words
      "meeting",
      "workspace",
      "file",
      "user",
      "profile",
      "settings",
      "calendar",
      "chat",
      "room",
      "team",
      "project",
      "document",
      // Arabic common words
      "اجتماع",
      "مساحة",
      "ملف",
      "مستخدم",
      "إعدادات",
      "تقويم",
      "دردشة",
      "غرفة",
      "فريق",
      "مشروع",
      "وثيقة",
    ]);
  }

  suggestCorrection(query) {
    if (!query || query.length < 2) return query;

    const words = query.toLowerCase().split(/\s+/);
    const correctedWords = words.map((word) => {
      // إذا كانت الكلمة شائعة، لا تصححها
      if (this.commonWords.has(word) || word.length <= 2) {
        return word;
      }

      // تحقق من الأخطاء الشائعة
      const commonMistakes = {
        wokspace: "workspace",
        worksapce: "workspace",
        meating: "meeting",
        seting: "setting",
        calender: "calendar",
        profil: "profile",
        مساحه: "مساحة",
        اجتماعات: "اجتماع",
        ملفات: "ملف",
        مستخدمين: "مستخدم",
      };

      return commonMistakes[word] || word;
    });

    const correctedQuery = correctedWords.join(" ");

    // إذا كان التصحيح مختلفاً، قم بإرجاعه
    if (correctedQuery !== query.toLowerCase()) {
      return correctedQuery;
    }

    return null; // لا حاجة للتصحيح
  }

  // دالة أكثر تطوراً باستخدام خوارزمية Levenshtein
  findClosestMatch(word, dictionary, maxDistance = 2) {
    if (!word || !dictionary) return word;

    let closest = word;
    let minDistance = Infinity;

    for (const dictWord of dictionary) {
      const distance = this.levenshteinDistance(word, dictWord);
      if (distance < minDistance && distance <= maxDistance) {
        minDistance = distance;
        closest = dictWord;
      }
    }

    return minDistance <= maxDistance ? closest : word;
  }

  levenshteinDistance(a, b) {
    const matrix = [];

    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // استبدال
            matrix[i][j - 1] + 1, // إدراج
            matrix[i - 1][j] + 1 // حذف
          );
        }
      }
    }

    return matrix[b.length][a.length];
  }
}
