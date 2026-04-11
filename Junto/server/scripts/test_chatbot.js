import ChatbotService from "../src/services/chatbotService.js";

async function runTests() {
  const tests = [
    "كيف انضم لغرفة",
    "كيف انشاء مساحة عمل",
    "الانضمام لمساحة عمل",
    "تعديل وضع اللغة والثيم",
    "كيفية جدولة اجتماع",
    "معلومات عن الغرفة الشخصية وكيفية استخدامها",
    "كيفية ارسال رسالة لمستخدم ما Direct message",
    "how to join room",
    "how to create a workspace",
    "how to join a workspace",
    "how to change language or theme",
    "how to schedule a meeting",
    "what is personal room",
    "how to send a direct message",
  ];

  for (const t of tests) {
    try {
      const lang = /[\u0600-\u06FF]/.test(t) ? "ar" : "en";
      console.log("\n----");
      console.log("Message:", t);
      const res = await ChatbotService.processMessage(t, "test-user", lang);
      console.log("Response:", res.response);
      console.log("Source:", res.source);
    } catch (e) {
      console.error("Test failed for", t, e?.message || e);
    }
  }

  process.exit(0);
}

runTests();
