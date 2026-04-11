#!/usr/bin/env node
// Simple seeding script to add a few helpful chatbot_knowledge entries
// Usage: node server/scripts/seed_chatbot_kb.js --apply

import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const entries = [
  // --- ترحيب / Greetings ---
  {
    question: "مرحبًا",
    answer:
      "مرحبًا بك! أنا المساعد الذكي لمنصة Junto. كيف يمكنني مساعدتك في تنظيم اجتماعاتك أو إدارة مساحات العمل اليوم؟",
    language: "ar",
    category: "ترحيب",
    keywords: ["مرحبا", "اهلا", "هاي", "سلام"],
  },
  {
    question: "Hello",
    answer:
      "Hello! I'm the Junto AI assistant. How can I help you today with your meetings or workspaces?",
    language: "en",
    category: "Greeting",
    keywords: ["hello", "hi", "hey", "greetings"],
  },

  // --- الغرف السريعة / Quick Rooms ---
  {
    question: "كيف أقوم بعمل غرفة سريعة؟",
    answer:
      "لإنشاء غرفة سريعة فوراً: \n1. من اللوحة الرئيسية، اضغط على زر 'غرفة سريعة' (Quick Room).\n2. أدخل اسماً للغرفة إذا أردت.\n3. سيتم تحويلك فوراً للغرفة، ويمكنك نسخ الرابط من الداخل لدعوة الآخرين.",
    language: "ar",
    category: "غرف الاجتماعات",
    keywords: ["غرفة سريعة", "اجتماع فوري", "انشاء غرفة"],
  },
  {
    question: "How do I create a quick room?",
    answer:
      "To start an instant meeting: \n1. From the dashboard, click the 'Quick Room' button.\n2. Enter a room name if prompted.\n3. You'll be redirected to the room immediately. You can copy the invitation link from inside to invite others.",
    language: "en",
    category: "Meeting Rooms",
    keywords: ["quick room", "instant meeting", "create room"],
  },

  // --- الانضمام للغرف / Joining Rooms ---
  {
    question: "كيفية الانضمام لاجتماع؟",
    answer:
      "يمكنك الانضمام للاجتماعات بطريقتين: \n1. الضغط مباشرة على رابط الدعوة المرسل إليك.\n2. من الصفحة الرئيسية، اضغط على 'انضمام لاجتماع' (Join Meeting) وأدخل معرف الغرفة أو الرابط.\n* ملاحظة: إذا كانت الغرفة محمية، سيطلب منك النظام إدخال كلمة المرور.",
    language: "ar",
    category: "غرف الاجتماعات",
    keywords: ["انضمام", "دخول اجتماع", "رابط الاجتماع"],
  },
  {
    question: "How to join a meeting?",
    answer:
      "You can join a meeting in two ways: \n1. Click the invitation link shared with you.\n2. From the dashboard, click 'Join Meeting' and enter the room ID or link.\n* Note: If the room is password-protected, you will be prompted to enter it.",
    language: "en",
    category: "Meeting Rooms",
    keywords: ["join meeting", "enter room", "meeting link"],
  },

  // --- مساحات العمل / Workspaces ---
  {
    question: "كيف أنشئ مساحة عمل جديدة؟",
    answer:
      "مساحات العمل تساعدك على تنظيم فريقك. لإنشاء واحدة:\n1. توجه إلى قسم 'مساحات العمل' (Workspaces) من القائمة الجانبية.\n2. اضغط على 'إنشاء مساحة عمل جديدة'.\n3. أضف اسماً ووصفاً، واختر مستوى الخصوصية (عامة، خاصة، أو بكلمة مرور).\n4. يمكنك إضافة أعضاء الفريق عبر بريدهم الإلكتروني مباشرة.",
    language: "ar",
    category: "مساحات العمل",
    keywords: ["انشاء مساحة عمل", "فريق عمل", "مساحة جديدة"],
  },
  {
    question: "How to create a new workspace?",
    answer:
      "Workspaces help you organize your team. To create one:\n1. Go to the 'Workspaces' section in the sidebar.\n2. Click 'Create New Workspace'.\n3. Add a name, description, and choose privacy (Public, Private, or Password Protected).\n4. You can invite team members by entering their email addresses.",
    language: "en",
    category: "Workspaces",
    keywords: ["create workspace", "new team", "setup workspace"],
  },

  // --- الغرفة الشخصية / Personal Room ---
  {
    question: "ما هي الغرفة الشخصية وكيف أستخدمها؟",
    answer:
      "الغرفة الشخصية هي مساحة دائمة خاصة بك برابط لا يتغير أبداً. \n1. يمكنك الوصول إليها من خيار 'الغرفة الشخصية' (Personal Room) في القائمة الجانبية.\n2. اضغط 'ابدأ' (Start) لفتحها.\n3. استخدم زر 'نسخ بيانات الدعوة' لمشاركة رابط غرفتك الدائم مع زملائك للاجتماعات المتكررة.",
    language: "ar",
    category: "غرف الاجتماعات",
    keywords: ["غرفة شخصية", "رابط دائم", "غرفتي"],
  },
  {
    question: "What is a Personal Room and how to use it?",
    answer:
      "A Personal Room is your own permanent meeting space with a link that never changes.\n1. Access it via 'Personal Room' in the sidebar.\n2. Click 'Start' to open it.\n3. Use the 'Copy Invitation' button to share your permanent link for recurring meetings.",
    language: "en",
    category: "Meeting Rooms",
    keywords: ["personal room", "permanent link", "my room"],
  },

  // --- الإعدادات / Settings ---
  {
    question: "كيف أغير اللغة أو المظهر (الثيم)؟",
    answer:
      "لتخصيص تجربتك:\n1. اذهب إلى 'الإعدادات' (Settings) من القائمة الجانبية.\n2. في تبويب 'عام والمظهر'، ستجد خيارات لتغيير اللغة (العربية/الإنجليزية).\n3. يمكنك أيضاً الاختيار بين الوضع المظلم (Dark) أو الفاتح (Light).",
    language: "ar",
    category: "الإعدادات",
    keywords: ["تغيير اللغة", "الوضع الليلي", "المظهر", "اللغة"],
  },
  {
    question: "How to change language or theme?",
    answer:
      "To customize your experience:\n1. Go to 'Settings' from the sidebar.\n2. In the 'General & Appearance' tab, you'll find language options (Arabic/English).\n3. You can also switch between Dark and Light modes.",
    language: "en",
    category: "Settings",
    keywords: ["change language", "dark mode", "theme", "appearance"],
  },

  // --- التقويم والجدولة / Calendar & Scheduling ---
  {
    question: "كيف أجدول اجتماعاً للمستقبل؟",
    answer:
      "لترتيب موعد لاحق:\n1. اضغط على 'جدولة اجتماع' (Schedule Meeting) من اللوحة الرئيسية.\n2. سيفتح لك 'التقويم'. اختر اليوم والوقت المناسب.\n3. أدخل تفاصيل الاجتماع والمشاركين.\n4. سيتم حفظ الموعد وتنبيه المشاركين.",
    language: "ar",
    category: "التقويم",
    keywords: ["جدولة اجتماع", "موعد", "تقويم", "حجز موعد"],
  },
  {
    question: "How to schedule a future meeting?",
    answer:
      "To arrange a meeting later:\n1. Click 'Schedule Meeting' from the dashboard.\n2. The 'Calendar' will open. Select your preferred date and time.\n3. Enter the meeting details and participants.\n4. The meeting will be saved and participants will be notified.",
    language: "en",
    category: "Calendar",
    keywords: ["schedule meeting", "calendar", "book meeting"],
  },

  // --- الملف الشخصي / Profile ---
  {
    question: "كيف أغير صورتي الشخصية أو اسمي؟",
    answer:
      "لتحديث بياناتك:\n1. اضغط على 'الملف الشخصي' (Profile) من القائمة الجانبية.\n2. اضغط على صورتك الحالية لتغييرها أو اختيار رمز تعبيري (Avatar).\n3. يمكنك تعديل اسمك المعروض من نفس الصفحة.",
    language: "ar",
    category: "الملف الشخصي",
    keywords: ["تغيير الصورة", "تعديل الاسم", "حسابي"],
  },
  {
    question: "How to change my profile picture or name?",
    answer:
      "To update your info:\n1. Click on 'Profile' in the sidebar.\n2. Click on your current photo to upload a new one or choose an avatar.\n3. You can edit your display name on the same page.",
    language: "en",
    category: "Profile",
    keywords: ["change photo", "edit name", "my account"],
  },

  // --- الدردشة / Chat ---
  {
    question: "كيف أرسل رسالة خاصة لزميل؟",
    answer:
      "للمحادثات المباشرة:\n1. اذهب إلى قسم 'المحادثات' (Chats).\n2. استخدم شريط البحث للعثور على اسم الزميل.\n3. اضغط على الاسم واكتب رسالتك في صندوق الدردشة بالأسفل ثم اضغط إرسال.",
    language: "ar",
    category: "الرسائل",
    keywords: ["رسالة خاصة", "دردشة", "ارسال رسالة"],
  },
  {
    question: "How to send a private message?",
    answer:
      "For direct messaging:\n1. Go to the 'Chats' section.\n2. Use the search bar to find your colleague's name.\n3. Click on their name, type your message in the box below, and hit send.",
    language: "en",
    category: "Messaging",
    keywords: ["private message", "chat", "send message"],
  },

  // --- الأجهزة النشطة / Security ---
  {
    question: "كيف أعرف الأجهزة التي سجلت دخولي منها؟",
    answer:
      "للأمان والخصوصية:\n1. اذهب إلى 'الإعدادات' (Settings).\n2. اختر تبويب 'الخصوصية والأمان'.\n3. ستظهر لك قائمة 'الأجهزة النشطة'. يمكنك تسجيل الخروج من أي جهاز غريب من هناك.",
    language: "ar",
    category: "الأمان",
    keywords: ["الاجهزة النشطة", "تسجيل خروج", "حماية"],
  },
  {
    question: "How can I see my active logged-in devices?",
    answer:
      "For security and privacy:\n1. Go to 'Settings'.\n2. Select the 'Privacy & Security' tab.\n3. You will see a list of 'Active Devices'. You can log out from any unrecognized device there.",
    language: "en",
    category: "Security",
    keywords: ["active devices", "logout device", "security"],
  },
];

async function seed(apply = false) {
  console.log("[seed_chatbot_kb] apply=", apply);
  let pgPool;
  try {
    const mod = await import("../src/infra/drizzle/index.js");
    pgPool = mod.pgPool;
  } catch (e) {
    console.error(
      "[seed_chatbot_kb] failed to import DB module:",
      e?.message || e,
    );
    return;
  }

  for (const e of entries) {
    try {
      const res = await pgPool.query(
        `SELECT id FROM chatbot_knowledge WHERE question ILIKE $1 AND language = $2 LIMIT 1`,
        [e.question, e.language],
      );
      if (res.rows.length) {
        console.log("[seed_chatbot_kb] exists:", e.question);
        continue;
      }

      if (!apply) {
        console.log("[seed_chatbot_kb] would insert:", e.question);
        continue;
      }

      await pgPool.query(
        `INSERT INTO chatbot_knowledge (question, answer, language, category, is_active, keywords, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6, now(), now())`,
        [e.question, e.answer, e.language, e.category, true, e.keywords],
      );
      console.log("[seed_chatbot_kb] inserted:", e.question);
    } catch (err) {
      console.warn(
        "[seed_chatbot_kb] failed for",
        e.question,
        err?.message || err,
      );
    }
  }
  await pgPool.end();
  console.log("[seed_chatbot_kb] done");
}

(async function () {
  const args = process.argv.slice(2);
  const APPLY = args.includes("--apply");
  await seed(APPLY);
})();
