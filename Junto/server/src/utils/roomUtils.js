// 🔧 دالة محسنة لاستخراج معرف الغرفة من أي رابط
export function extractRoomIdFromAnyInput(input) {
  if (!input || typeof input !== "string") return null;

  // تنظيف الإدخال
  const cleanedInput = input.trim();

  // 1. إذا كان UUID مباشراً
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(cleanedInput)) {
    return cleanedInput;
  }

  // 2. استخراج من رابط كامل
  const urlPatterns = [
    /room\/([a-zA-Z0-9-]+)/i, // /room/xxx
    /\/join\/([a-zA-Z0-9-]+)/i, // /join/xxx
    /meeting\/([a-zA-Z0-9-]+)/i, // /meeting/xxx
    /([a-zA-Z0-9-]{8,})/i, // أي معرف طويل
  ];

  for (const pattern of urlPatterns) {
    const match = cleanedInput.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }

  // 3. إذا كان slug أو معرف قصير
  if (cleanedInput.length <= 50 && /^[a-zA-Z0-9-_]+$/.test(cleanedInput)) {
    return cleanedInput;
  }

  return null;
}

// 🔧 دالة مساعدة للتحقق من صحة الرابط
export function validateRoomLink(link) {
  const roomId = extractRoomIdFromAnyInput(link);
  if (!roomId) {
    return {
      valid: false,
      error: "الرابط غير صحيح. يرجى استخدام رابط الغرفة الكامل أو المعرف فقط.",
      suggestion: "مثال: https://junto.com/room/abc-123-xyz",
    };
  }

  return {
    valid: true,
    roomId: roomId,
    normalizedLink: `/room/${roomId}/join`,
  };
}
