// تهيئة نظام الذكاء الاصطناعي
export async function initializeAISystem(roomId, userId, socket) {
  try {
    console.log("🚀 بدء تحميل نظام الذكاء الاصطناعي...");

    // تحميل الأنماط
    await loadAIStyles();

    // إنشاء مدير الذكاء الاصطناعي
    const { AIOrchestrator } = await import("./ai-orchestrator.js");
    const aiOrchestrator = new AIOrchestrator(roomId, userId, socket);

    // التهيئة
    await aiOrchestrator.initialize();

    // حفظ في النطاق العام
    window.aiOrchestrator = aiOrchestrator;

    // إضافة زر للوحة التحكم
    await addAIControlButton();

    console.log("✅ نظام الذكاء الاصطناعي جاهز للاستخدام");

    return aiOrchestrator;
  } catch (error) {
    console.error("❌ فشل تحميل نظام الذكاء الاصطناعي:", error);
    return null;
  }
}

async function loadAIStyles() {
  if (!document.getElementById("ai-styles")) {
    const link = document.createElement("link");
    link.id = "ai-styles";
    link.rel = "stylesheet";
    link.href = "/css/components/ai/ai-features.css";
    document.head.appendChild(link);
  }
}

async function waitForEl(selector, timeoutMs = 3000) {
  const el = document.querySelector(selector);
  if (el) return el;
  return new Promise((resolve) => {
    const obs = new MutationObserver(() => {
      const found = document.querySelector(selector);
      if (found) {
        obs.disconnect();
        resolve(found);
      }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => {
      obs.disconnect();
      resolve(null);
    }, timeoutMs);
  });
}

async function addAIControlButton() {
  // Try to find the main control group with a short wait
  let controlGroups = await waitForEl(".control-group.center-group", 3000);
  if (!controlGroups) {
    console.warn("⚠️ لم يتم العثور على عناصر التحكم المركزية ضمن الوقت المحدد");

    // محاولة بديلة: البحث في مواقع أخرى شائعة
    const alternativeLocations = [
      ".controls-container",
      ".meeting-controls",
      ".bottom-controls",
      "#meetingControls",
    ];

    let targetContainer = null;
    for (const selector of alternativeLocations) {
      targetContainer =
        document.querySelector(selector) || (await waitForEl(selector, 2000));
      if (targetContainer) break;
    }

    if (!targetContainer) {
      console.error("❌ لم يتم العثور على حاوية للتحكم");
      return;
    }

    // إضافة زر الذكاء الاصطناعي في النهاية كخيار بديل
    addButtonToContainer(targetContainer);
    return;
  }

  // إنشاء زر الذكاء الاصطناعي
  const aiButton = document.createElement("button");
  aiButton.className = "control-btn";
  aiButton.id = "aiControlBtn";
  aiButton.title = "الذكاء الاصطناعي";
  aiButton.innerHTML = `
    <i data-lucide="brain"></i>
    <span class="btn-label">ذكاء</span>
  `;

  // البحث عن زر المزيد
  const moreBtn = document.getElementById("moreBtn");

  // التحقق مما إذا كان moreBtn موجودًا وضمن controlGroups
  if (moreBtn && controlGroups.contains(moreBtn)) {
    // إدراج قبل زر المزيد
    controlGroups.insertBefore(aiButton, moreBtn);
  } else {
    // إذا لم يتم العثور على زر المزيد، أضفه في النهاية
    console.warn(
      "⚠️ زر المزيد غير موجود، سيتم إضافة زر الذكاء الاصطناعي في النهاية"
    );
    controlGroups.appendChild(aiButton);
  }

  // إضافة مستمع الأحداث
  aiButton.addEventListener("click", () => {
    window.aiOrchestrator?.togglePanel();
  });

  // تحديث الأيقونات
  if (window.lucide) {
    lucide.createIcons();
  }
}

// دالة مساعدة للإضافة في حاويات بديلة
function addButtonToContainer(container) {
  const aiButton = document.createElement("button");
  aiButton.className = "control-btn";
  aiButton.id = "aiControlBtn";
  aiButton.title = "الذكاء الاصطناعي";
  aiButton.innerHTML = `
    <i data-lucide="brain"></i>
    <span class="btn-label">ذكاء</span>
  `;

  container.appendChild(aiButton);

  aiButton.addEventListener("click", () => {
    window.aiOrchestrator?.togglePanel();
  });

  if (window.lucide) {
    lucide.createIcons();
  }
}

// دالة مساعدة للتحقق من دعم المتصفح
export function checkAISupport() {
  const support = {
    speechRecognition:
      "webkitSpeechRecognition" in window || "SpeechRecognition" in window,
    webWorkers: "Worker" in window,
    fetch: "fetch" in window,
    clipboard: "clipboard" in navigator,
  };

  return {
    ...support,
    allSupported: Object.values(support).every(Boolean),
    missingFeatures: Object.entries(support)
      .filter(([_, supported]) => !supported)
      .map(([feature]) => feature),
  };
}

// التصدير العام
window.initializeAISystem = initializeAISystem;
window.checkAISupport = checkAISupport;
