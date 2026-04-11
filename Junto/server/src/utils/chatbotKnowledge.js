/*
  USER-FACING KNOWLEDGE (EN / AR)

  Purpose: This comment block contains end-user guidance for the in-app chatbot UI
  and common user interactions. It is written only for users (non-technical).

  ENGLISH:
  - Where to find the chatbot: look for the floating chat icon (bottom-right).
  - Open/Close: click the floating button to open or close the chat window.
  - Send a message: type in the input box and press Enter, or click the Send button.
  - New line: press Shift+Enter to insert a new line without sending.
  - Status labels: "Online" means the assistant is available; "Offline" means the AI backend is unreachable and the assistant may show fallback responses.
  - History: if you are logged in, you can view or clear saved chat history from the chat settings or history area.
  - Common messages:
    * "Message required" / "الرسالة مطلوبة": you attempted to send an empty message — type text before sending.
    * "Try again later": temporary service issue — wait a moment and retry.
    * "No answer found in knowledge base": the system couldn't find a direct article; try rephrasing or ask a related question.
  - Troubleshooting tips:
    * If a button doesn't respond: refresh the page, re-open the chat widget, and ensure you're signed in when required.
    * If you get irrelevant answers: rephrase your question with concise context (meeting name, role).
    * If Clear History didn't appear to work: refresh the page after confirming the action.

  العربية:
  - مكان الشات بوت: ابحث عن أيقونة الدردشة العائمة (أسفل يمين الشاشة عادةً).
  - فتح/إغلاق: اضغط زر الدردشة لفتح أو إغلاق نافذة المحادثة.
  - إرسال رسالة: اكتب في مربع الإدخال واضغط Enter، أو اضغط زر الإرسال.
  - سطر جديد: Shift+Enter لإدراج سطر جديد دون الإرسال.
  - حالات الاتصال: "متصل" تعني أن المساعد جاهز؛ "غير متصل" تعني أن خدمة الذكاء قد لا تكون متاحة وسيعرض المساعد ردودًا احتياطية.
  - السجل: إن كنت مسجلاً، يمكنك عرض أو مسح السجل من إعدادات الدردشة أو منطقة السجل.
  - رسائل شائعة:
    * "الرسالة مطلوبة": حاولت إرسال رسالة فارغة — اكتب شيئًا قبل الإرسال.
    * "حاول مرة أخرى لاحقًا": مشكلة مؤقتة — انتظر وأعد المحاولة.
    * "لا توجد إجابة في قاعدة المعرفة": لم يتم العثور على مقال مباشر؛ جرّب إعادة الصياغة أو اسأل سؤالًا ذا صلة.
  - حلول مقترحة:
    * إذا لم يعمل زر: حدّث الصفحة، أعد فتح عنصر الدردشة، وتأكد من تسجيل الدخول إن تطلب الأمر.
    * إذا كانت الإجابة غير مناسبة: أعد صياغة سؤالك مع سياق واضح (اسم الاجتماع أو دورك).
    * إذا لم يتم مسح السجل ظاهريًا: حدّث الصفحة بعد تأكيد المسح.

  Note: This block intentionally omits any technical, secret, or user PII details.
*/

// Structured templates for use by the chatbot when answering end-user questions.
// These are user-focused reply templates (EN/AR). They contain no secrets or PII.
export const USER_RESPONSE_TEMPLATES = {
  en: {
    greeting: {
      variants: ["hello", "hi", "hey", "مرحبا"],
      response: "Hello! I'm the Junto AI assistant. How can I help you today?",
    },
    how_create_meeting: {
      question: "How do I create a meeting?",
      keywords: [
        "create meeting",
        "create a meeting",
        "schedule meeting",
        "new meeting",
        "add meeting",
        "create event",
        "schedule",
        "create room",
        "set up meeting",
        "setup meeting",
        "book meeting",
        "host meeting",
        "start meeting",
        "arrange meeting",
      ],
      response:
        "To create a meeting: 1) Open Meetings from the dashboard. 2) Click 'New Meeting' or 'Create'. 3) Fill title, date/time and participants. 4) Click 'Save' or 'Create'. If you don't see the option, ensure you are logged in and have permission.",
    },
    who_are_participants: {
      question: "Who are the participants?",
      keywords: [
        "who is attending",
        "participants",
        "attending",
        "attendees",
        "list of participants",
        "participants list",
        "who is coming",
        "who will attend",
        "who joined",
      ],
      response:
        "Open the meeting details and check the Participants section — it lists invited and active participants. If you want participants for a specific meeting, ask: 'Who is attending {{meetingName}}?'",
    },
    clear_history: {
      question: "How do I clear my chat history?",
      keywords: [
        "clear history",
        "delete history",
        "erase history",
        "remove history",
        "clear chat",
        "مسح السجل",
        "delete chat",
        "erase chats",
      ],
      response:
        "To clear chat history: 1) Make sure you're logged in. 2) Open Chat > History. 3) Click 'Clear History' and confirm. Refresh the page after to remove cached messages.",
    },
    button_not_working: {
      description: "Button does not respond",
      keywords: [
        "button not working",
        "button doesn't work",
        "not responding",
        "unresponsive button",
        "زر لا يعمل",
        "button broken",
        "button stuck",
        "button frozen",
      ],
      steps: [
        "Refresh the page and try again.",
        "Close and re-open the chat widget.",
        "Ensure you are signed in if the action requires authentication.",
        "If still failing, contact your workspace administrator.",
      ],
    },
    send_disabled: {
      description: "Send button greyed out",
      keywords: [
        "send button",
        "send disabled",
        "send greyed",
        "زر الإرسال",
        "إرسال",
        "can't send",
        "cannot send",
        "unable to send",
      ],
      cause: "Usually because the input is empty.",
      fix: "Type a message; if still disabled, refresh or re-login.",
    },
    no_answer_found: {
      message: "No answer found in knowledge base",
      keywords: [
        "no answer",
        "no answer found",
        "not found",
        "لا توجد إجابة",
        "not sure",
        "unknown",
      ],
      advice:
        "Try rephrasing your question or ask about a related topic. Add context like meeting name or your role.",
    },
    try_again_later: {
      message: "Try again later",
      keywords: [
        "try again later",
        "temporary issue",
        "service unavailable",
        "حاول مرة أخرى لاحقًا",
        "please try again",
      ],
      advice:
        "This is temporary — wait a few moments and retry. If it persists, contact support.",
    },
    tips: [
      "Be concise and specific.",
      "Include context (meeting name, role) for better answers.",
      "Use simple language in the UI language (Arabic or English).",
    ],
  },
  ar: {
    greeting: {
      variants: ["مرحبا", "اهلا", "هاي"],
      response:
        "مرحبًا بك! أنا المساعد الذكي لـ Junto. كيف يمكنني مساعدتك اليوم؟",
    },
    how_create_meeting: {
      question: "كيف أنشئ اجتماعًا؟",
      keywords: [
        "إنشاء اجتماع",
        "انشاء اجتماع",
        "اجتماع جديد",
        "جدولة اجتماع",
        "حفلة",
        "أسوي اجتماع",
        "أسجل اجتماع",
        "أبغى اجتماع",
        "أدز دعوة",
      ],
      response:
        "لإنشاء اجتماع: 1) افتح قسم الاجتماعات من لوحة التحكم. 2) اضغط 'اجتماع جديد' أو 'إنشاء'. 3) املأ العنوان والتاريخ/الوقت والمدعوين. 4) اضغط 'حفظ' أو 'إنشاء'. إن لم يظهر لديك الخيار، تأكد من تسجيل الدخول ووجود الصلاحية.",
    },
    who_are_participants: {
      question: "من الحاضرين؟",
      keywords: [
        "من الحاضرين",
        "المشاركين",
        "الحاضرين",
        "قائمة المشاركين",
        "مين حضر",
        "مين جاي",
        "مين حاضر",
      ],
      response:
        "افتح تفاصيل الاجتماع واطّلع على قسم 'المشاركون' ليعرض المدعوين والنشطين. يمكنك أيضًا سؤال المساعد: 'من الحاضرين؟' أو 'من الحاضرين {{meetingName}}؟'",
    },
    clear_history: {
      question: "كيف أمسح سجلي؟",
      keywords: [
        "مسح السجل",
        "امسح السجل",
        "حذف السجل",
        "مسح المحادثات",
        "امسح محادثاتي",
        "امسح الدردشة",
      ],
      response:
        "لمسح السجل: 1) تأكد أنك مسجل الدخول. 2) افتح الدردشة > السجل. 3) اضغط 'مسح السجل' ووافق على التأكيد. حدّث الصفحة بعد المسح.",
    },
    button_not_working: {
      description: "الزر لا يستجيب",
      keywords: [
        "الزر لا يعمل",
        "لا يستجيب",
        "زر لا يستجيب",
        "الزر معطل",
        "ما يشتغل",
      ],
      steps: [
        "حدّث الصفحة وحاول مجددًا.",
        "أغلق وافتح نافذة الدردشة.",
        "تأكد من تسجيل الدخول إذا كانت العملية تحتاج صلاحية.",
        "إن استمرّ، تواصل مع مسؤول المساحة.",
      ],
    },
    send_disabled: {
      description: "زر الإرسال معطّل",
      keywords: [
        "زر الإرسال",
        "معطل",
        "غير مفعل",
        "إرسال",
        "ما يرسل",
        "ما يشتغل",
      ],
      cause: "عادةً لأن مربع الإدخال فارغ.",
      fix: "اكتب نصًا؛ إن استمر، حدّث الصفحة أو أعد تسجيل الدخول.",
    },
    no_answer_found: {
      message: "لا توجد إجابة في قاعدة المعرفة",
      keywords: ["لا توجد إجابة", "لم يتم العثور", "لم أجد", "ما لقيت"],
      advice:
        "أعد صياغة السؤال أو اسأل سؤالًا ذا صلة. أضف سياقًا مثل اسم الاجتماع أو دورك.",
    },
    try_again_later: {
      message: "حاول مرة أخرى لاحقًا",
      keywords: [
        "حاول مرة أخرى لاحقًا",
        "مشكلة مؤقتة",
        "الخدمة غير متاحة",
        "جرب بعدين",
      ],
      advice:
        "مشكلة مؤقتة — انتظر قليلًا وأعد المحاولة. إن استمرت، تواصل مع الدعم.",
    },
    tips: [
      "كن موجزًا وواضحًا.",
      "أضف سياقًا مثل اسم الاجتماع أو دورك لتحسين الإجابة.",
      "استخدم لغة الواجهة (عربية/إنجليزية).",
    ],
  },
};

// DEPRECATED: in-memory chatbot knowledge store
// Replaced by vector-based knowledge table (chatbot_v_knowledge) and RAG logic in ChatbotService.
// Kept as a stub for backward compatibility in case anything still imports it.

class ChatbotKnowledgeStub {
  constructor() {
    console.warn(
      "ChatbotKnowledge is deprecated. Use vector knowledge (chatbot_v_knowledge) instead.",
    );
  }

  search() {
    return null;
  }

  addKnowledge() {
    console.warn(
      "addKnowledge is deprecated. Use admin APIs to add vector knowledge.",
    );
  }
}

export default new ChatbotKnowledgeStub();
