/**
 * نظام الترجمة الفورية النصية والصوتية
 * يدعم خدمات الترجمة المجانية بالكامل
 */
// Realtime translation uses server-side socket and server API for persistence
// (Client-side direct DB clients removed)

export class RealtimeTranslation {
  constructor(roomId, userId, socket) {
    this.roomId = roomId;
    this.userId = userId;
    this.socket = socket;

    this.state = {
      enabled: false,
      settings: {
        sourceLang: "auto",
        targetLang: "ar",
        displayMode: "both", // 'text_only', 'audio_only', 'both'
        outputMode: "personal", // 'personal', 'broadcast'
        dualSubtitles: true,
        autoDetect: true,
        volume: 0.8,
        speed: 1.0,
        voice: null,
      },
      currentTranslations: [],
      translationHistory: [],
      isSpeaking: false,
      speechSynthesis: null,
      activeSpeakers: new Map(),
      translationPanelOpen: false,
      translationWorker: null,
    };

    this.translationModal = null;
    this.translationPanel = null;
    this.subtitlesContainer = null;

    // قائمة اللغات المدعومة
    this.supportedLanguages = [
      { code: "ar", name: "العربية", nativeName: "العربية" },
      { code: "en", name: "الإنجليزية", nativeName: "English" },
      { code: "fr", name: "الفرنسية", nativeName: "Français" },
      { code: "es", name: "الإسبانية", nativeName: "Español" },
      { code: "de", name: "الألمانية", nativeName: "Deutsch" },
      { code: "zh", name: "الصينية", nativeName: "中文" },
      { code: "ja", name: "اليابانية", nativeName: "日本語" },
      { code: "ru", name: "الروسية", nativeName: "Русский" },
      { code: "pt", name: "البرتغالية", nativeName: "Português" },
      { code: "it", name: "الإيطالية", nativeName: "Italiano" },
      { code: "ko", name: "الكورية", nativeName: "한국어" },
      { code: "tr", name: "التركية", nativeName: "Türkçe" },
      { code: "fa", name: "الفارسية", nativeName: "فارسی" },
      { code: "hi", name: "الهندية", nativeName: "हिन्दी" },
      { code: "ur", name: "الأردية", nativeName: "اردو" },
    ];
  }

  async initialize() {
    console.log("🌐 بدء تهيئة نظام الترجمة الفورية");

    // إنشاء واجهة المستخدم
    this.createTranslationModal();
    this.createTranslationPanel();
    this.createSubtitlesContainer();

    // إعداد مستمعي السوكت
    this.setupSocketListeners();

    // تحميل الإعدادات المحفوظة
    await this.loadSettings();

    // تهيئة Web Speech API
    this.initializeSpeechSynthesis();

    // إنشاء Web Worker للترجمة
    this.createTranslationWorker();

    console.log("✅ نظام الترجمة الفورية جاهز");
    return true;
  }

  createTranslationModal() {
    this.translationModal = document.createElement("div");
    this.translationModal.id = "translationSettingsModal";
    this.translationModal.className = "ai-translation-modal hidden";

    let languageOptions = this.supportedLanguages
      .map(
        (lang) =>
          `<option value="${lang.code}">${lang.nativeName} - ${lang.name}</option>`
      )
      .join("");

    this.translationModal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3><i data-lucide="languages"></i> إعدادات الترجمة الفورية</h3>
                    <button class="close-btn" id="closeTranslationModal">
                        <i data-lucide="x"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div class="form-group">
                        <label for="sourceLanguage"><i data-lucide="mic"></i> لغة المصدر:</label>
                        <select id="sourceLanguage">
                            <option value="auto">التعرف التلقائي</option>
                            ${languageOptions}
                        </select>
                    </div>

                    <div class="form-group">
                        <label for="targetLanguage"><i data-lucide="volume-2"></i> اللغة المطلوبة:</label>
                        <select id="targetLanguage">
                            ${languageOptions}
                        </select>
                    </div>

                    <div class="form-group">
                        <label><i data-lucide="monitor"></i> شكل الترجمة:</label>
                        <div class="display-options">
                            <div class="display-option" data-mode="text_only">
                                <i data-lucide="type"></i>
                                <span>نص فقط</span>
                            </div>
                            <div class="display-option" data-mode="audio_only">
                                <i data-lucide="volume-2"></i>
                                <span>صوت فقط</span>
                            </div>
                            <div class="display-option" data-mode="both" class="selected">
                                <i data-lucide="type"></i>
                                <i data-lucide="volume-2"></i>
                                <span>نص وصوت</span>
                            </div>
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="outputMode"><i data-lucide="users"></i> نطاق الظهور:</label>
                        <select id="outputMode">
                            <option value="personal">فردي (لك فقط)</option>
                            <option value="broadcast">جماعي (لجميع المشاركين)</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label class="checkbox-label">
                            <input type="checkbox" id="dualSubtitles" checked>
                            <i data-lucide="subtitles"></i>
                            <span>عرض الترجمة الثنائية (الأصلية والمترجمة)</span>
                        </label>
                    </div>

                    <div class="form-group">
                        <label for="volume"><i data-lucide="volume-2"></i> مستوى الصوت: 
                            <span id="volumeValue" class="range-value">80%</span>
                        </label>
                        <div class="range-container">
                            <i data-lucide="volume-1" style="color: #4a90e2;"></i>
                            <input type="range" id="volume" min="0" max="100" value="80">
                            <i data-lucide="volume-2" style="color: #4a90e2;"></i>
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="speed"><i data-lucide="gauge"></i> سرعة النطق: 
                            <span id="speedValue" class="range-value">1.0x</span>
                        </label>
                        <div class="range-container">
                            <i data-lucide="turtle" style="color: #4a90e2;"></i>
                            <input type="range" id="speed" min="0.5" max="2" step="0.1" value="1.0">
                            <i data-lucide="rabbit" style="color: #4a90e2;"></i>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" id="cancelTranslation">
                        <i data-lucide="x"></i>
                        إلغاء
                    </button>
                    <button class="btn btn-primary" id="saveTranslationSettings">
                        <i data-lucide="save"></i>
                        حفظ وتفعيل
                    </button>
                </div>
            </div>
        `;

    document.body.appendChild(this.translationModal);
    this.setupModalListeners();

    // تحديث الأيقونات
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  setupModalListeners() {
    // إغلاق النموذج
    document
      .getElementById("closeTranslationModal")
      .addEventListener("click", () => {
        this.hideSettingsModal();
      });

    document
      .getElementById("cancelTranslation")
      .addEventListener("click", () => {
        this.hideSettingsModal();
      });

    // حفظ الإعدادات
    document
      .getElementById("saveTranslationSettings")
      .addEventListener("click", () => {
        this.saveSettings();
        this.hideSettingsModal();
      });

    // تحديث قيم المدخلات
    document.getElementById("volume").addEventListener("input", (e) => {
      document.getElementById("volumeValue").textContent = `${e.target.value}%`;
    });

    document.getElementById("speed").addEventListener("input", (e) => {
      document.getElementById("speedValue").textContent = `${e.target.value}x`;
    });

    // إضافة مستمعي الأحداث لخيارات العرض
    setTimeout(() => {
      const displayOptions = document.querySelectorAll(".display-option");
      displayOptions.forEach((option) => {
        option.addEventListener("click", (e) => {
          displayOptions.forEach((opt) => opt.classList.remove("selected"));
          e.currentTarget.classList.add("selected");
        });
      });
    }, 100);
  }

  createTranslationPanel() {
    this.translationPanel = document.createElement("div");
    this.translationPanel.id = "translationSidePanel";
    this.translationPanel.className = "translation-side-panel";

    this.translationPanel.innerHTML = `
            <div class="panel-header">
                <h3><i data-lucide="languages"></i> سجل الترجمة</h3>
                <button class="close-btn" id="closeTranslationPanel">
                    <i data-lucide="x"></i>
                </button>
            </div>
            <div class="panel-content" id="translationHistoryContent">
                <div class="empty-state">
                    <i data-lucide="message-square"></i>
                    <p>ستظهر هنا النصوص المترجمة أثناء الاجتماع</p>
                </div>
            </div>
            <div class="panel-footer">
                <button class="btn btn-secondary" id="clearTranslationHistory">
                    <i data-lucide="trash-2"></i>
                    مسح السجل
                </button>
                <button class="btn btn-primary" id="exportTranslations">
                    <i data-lucide="download"></i>
                    تصدير
                </button>
            </div>
        `;

    document.body.appendChild(this.translationPanel);
    this.setupPanelListeners();
  }

  async saveSettings() {
    // جمع الإعدادات من النموذج
    const selectedMode =
      document.querySelector(".display-option.selected")?.dataset.mode ||
      "both";

    const newSettings = {
      sourceLang: document.getElementById("sourceLanguage").value,
      targetLang: document.getElementById("targetLanguage").value,
      displayMode: selectedMode,
      outputMode: document.getElementById("outputMode").value,
      dualSubtitles: document.getElementById("dualSubtitles").checked,
      autoDetect: document.getElementById("sourceLanguage").value === "auto",
      volume: parseInt(document.getElementById("volume").value) / 100,
      speed: parseFloat(document.getElementById("speed").value),
      voice: null,
      last_updated: new Date().toISOString(),
    };

    try {
      // استخدام API الخادم لحفظ الإعدادات
      const response = await fetch("/api/v1/ai/translation/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          roomId: this.roomId,
          userId: this.userId,
          settings: newSettings,
        }),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        this.state.settings = newSettings;
        this.showNotification("تم حفظ إعدادات الترجمة", "success");

        // تفعيل الترجمة إذا لم تكن مفعلة
        if (!this.state.enabled) {
          await this.enable();
        } else {
          this.updateActiveSettings();
        }

        this.updateTranslationPanel();
      } else {
        throw new Error(result.error || "فشل في حفظ الإعدادات");
      }
    } catch (error) {
      console.error("❌ خطأ في حفظ الإعدادات:", error);

      // الحل الاحتياطي: حفظ في LocalStorage
      this.state.settings = newSettings;
      this.saveToLocalStorage();
      this.showNotification(
        "تم حفظ الإعدادات محلياً (سيتم استخدامها لهذه الجلسة)",
        "warning"
      );

      // تفعيل الترجمة حتى مع الحفظ المحلي
      if (!this.state.enabled) {
        await this.enable();
      }
    }
  }

  async loadSettings() {
    try {
      // أولاً: حاول تحميل من الخادم
      const response = await fetch(
        `/api/v1/ai/translation/settings/${this.roomId}/${this.userId}`
      );

      if (response.ok) {
        const result = await response.json();

        if (result.success && result.settings) {
          this.state.settings = {
            ...this.state.settings,
            ...result.settings,
          };
          console.log("✅ تم تحميل إعدادات الترجمة من الخادم");

          // حفظ نسخة محلية للوصول السريع
          this.saveToLocalStorage();

          setTimeout(() => this.setDefaultValues(), 100);
          return;
        }
      }

      // ثانياً: حاول تحميل من localStorage
      const localSettings = localStorage.getItem(
        `translation_settings_${this.userId}_${this.roomId}`
      );

      if (localSettings) {
        try {
          const parsed = JSON.parse(localSettings);
          this.state.settings = {
            ...this.state.settings,
            ...parsed,
          };
          console.log("✅ تم تحميل إعدادات الترجمة من localStorage");
          setTimeout(() => this.setDefaultValues(), 100);
        } catch (e) {
          console.warn("⚠️ خطأ في تحليل الإعدادات المحلية:", e);
        }
      }
    } catch (error) {
      console.warn("⚠️ خطأ في تحميل إعدادات الترجمة:", error);
    }
  }

  setupPanelListeners() {
    document
      .getElementById("closeTranslationPanel")
      .addEventListener("click", () => {
        this.closeTranslationPanel();
      });

    document
      .getElementById("clearTranslationHistory")
      .addEventListener("click", () => {
        this.clearTranslationHistory();
      });

    document
      .getElementById("exportTranslations")
      .addEventListener("click", () => {
        this.exportTranslations();
      });
  }

  createSubtitlesContainer() {
    this.subtitlesContainer = document.createElement("div");
    this.subtitlesContainer.id = "translationSubtitles";
    this.subtitlesContainer.className = "translation-subtitles";

    document.body.appendChild(this.subtitlesContainer);
  }

  setupSocketListeners() {
    // استقبال النص المترجم من الخادم
    this.socket.on("ai:translation-received", (data) => {
      this.handleTranslationReceived(data);
    });

    // استقبال بث الترجمة من الآخرين
    this.socket.on("ai:translation-broadcast", (data) => {
      if (data.userId !== this.userId) {
        this.handleTranslationReceived(data);
      }
    });

    // استقبال النصوص من نظام تحويل الكلام إلى نص
    this.socket.on("ai:transcription:room:all", (data) => {
      if (this.state.enabled) {
        this.handleTranscription(data);
      }
    });
  }

  async enable() {
    if (this.state.enabled) return;

    try {
      // إعلام الخادم بتفعيل الترجمة
      this.socket.emit("ai:translation:activate", {
        roomId: this.roomId,
        userId: this.userId,
        settings: this.state.settings,
      });

      // تحديث حالة الزر
      this.updateControlButton(true);

      // إظهار الترجمة الحالية إذا كانت موجودة
      this.updateSubtitles();

      this.state.enabled = true;
      console.log("✅ تم تفعيل الترجمة الفورية");

      return true;
    } catch (error) {
      console.error("❌ فشل تفعيل الترجمة:", error);
      return false;
    }
  }

  disable() {
    if (!this.state.enabled) return;

    // إعلام الخادم بإيقاف الترجمة
    this.socket.emit("ai:translation:deactivate", {
      roomId: this.roomId,
      userId: this.userId,
    });

    // إخفاء الترجمة
    this.clearSubtitles();

    // إغلاق لوحة الترجمة
    this.closeTranslationPanel();

    // تحديث حالة الزر
    this.updateControlButton(false);

    this.state.enabled = false;
    console.log("✅ تم إيقاف الترجمة الفورية");
  }

  updateControlButton(enabled) {
    // البحث عن زر الترجمة بعدة طرق
    let translationBtn = document.querySelector(
      '[data-action="toggle-translation"]'
    );

    // إذا لم يتم العثور عليه، نحاول بطريقة أخرى
    if (!translationBtn) {
      translationBtn = document.getElementById("translationBtn");
    }

    if (!translationBtn) {
      console.warn("⚠️ لم يتم العثور على زر الترجمة في واجهة المستخدم");
      return;
    }

    if (enabled) {
      translationBtn.classList.add("translation-active");

      // تحديث الأيقونة إذا وجدنا عنصر الأيقونة
      const icon = translationBtn.querySelector("i");
      if (icon) {
        icon.setAttribute("data-lucide", "languages");
      }
    } else {
      translationBtn.classList.remove("translation-active");

      const icon = translationBtn.querySelector("i");
      if (icon) {
        icon.setAttribute("data-lucide", "languages");
      }
    }

    // تحديث أيقونات lucide
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  createTranslationWorker() {
    if (typeof Worker !== "undefined") {
      this.state.translationWorker = new Worker(
        "/js/modules/ai/translation-worker.js"
      );
      this.state.translationWorker.onmessage = (event) => {
        this.handleTranslationResult(event.data);
      };
    }
  }

  async handleTranscription(data) {
    if (!this.state.enabled || !data.text) return;

    const { text, speakerName, speakerId } = data;

    try {
      // كشف اللغة إذا كان في وضع التعرف التلقائي
      let sourceLang = this.state.settings.sourceLang;
      if (sourceLang === "auto") {
        sourceLang = await this.detectLanguage(text);
      }

      // الترجمة
      const translatedText = await this.translateText(
        text,
        sourceLang,
        this.state.settings.targetLang
      );

      if (translatedText && translatedText !== text) {
        // إرسال الترجمة للخادم
        this.socket.emit("ai:translation:request", {
          roomId: this.roomId,
          userId: this.userId,
          originalText: text,
          translatedText: translatedText,
          sourceLang: sourceLang,
          targetLang: this.state.settings.targetLang,
          speakerId: speakerId,
          speakerName: speakerName,
          timestamp: Date.now(),
        });

        // إذا كان وضع البث جماعي، نرسل للجميع
        if (this.state.settings.outputMode === "broadcast") {
          this.socket.emit("ai:translation:broadcast", {
            roomId: this.roomId,
            userId: this.userId,
            originalText: text,
            translatedText: translatedText,
            sourceLang: sourceLang,
            targetLang: this.state.settings.targetLang,
            speakerId: speakerId,
            speakerName: speakerName,
            timestamp: Date.now(),
          });
        }
      }
    } catch (error) {
      console.error("❌ خطأ في ترجمة النص:", error);
    }
  }

  async detectLanguage(text) {
    try {
      // استخدام خدمة كشف اللغة المجانية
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
        const data = await response.json();
        return data[0]?.language || "en";
      }
    } catch (error) {
      console.warn("⚠️ فشل كشف اللغة:", error);
    }

    // كشف بسيط للغة بناءً على الأحرف
    const arabicRegex = /[\u0600-\u06FF]/;
    const englishRegex = /[A-Za-z]/;

    if (arabicRegex.test(text)) return "ar";
    if (englishRegex.test(text)) return "en";

    return "en"; // اللغة الافتراضية
  }

  async translateText(text, sourceLang, targetLang) {
    if (sourceLang === targetLang) return text;

    try {
      // استخدام LibreTranslate API المجاني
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
        const data = await response.json();
        return data.translatedText;
      } else {
        // Fallback إلى Google Translate API المجاني
        return await this.translateWithGoogle(text, sourceLang, targetLang);
      }
    } catch (error) {
      console.warn("⚠️ فشل الترجمة مع LibreTranslate:", error);
      return await this.translateWithGoogle(text, sourceLang, targetLang);
    }
  }

  async translateWithGoogle(text, sourceLang, targetLang) {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(
        text
      )}`;

      const response = await fetch(url);

      if (response.ok) {
        const data = await response.json();
        const translatedText = data[0].map((item) => item[0]).join("");
        return translatedText;
      }
    } catch (error) {
      console.error("❌ فشل الترجمة مع Google:", error);
    }

    return text; // في حالة الفشل، نعيد النص الأصلي
  }

  handleTranslationResult(result) {
    if (result.success && result.translatedText) {
      // عرض الترجمة
      this.displayTranslation(result);
    }
  }

  async handleTranslationReceived(data) {
    const {
      originalText,
      translatedText,
      sourceLang,
      targetLang,
      speakerId,
      speakerName,
      timestamp,
    } = data;

    // تخزين في السجل
    const translationItem = {
      id: Date.now().toString(),
      originalText,
      translatedText,
      sourceLang,
      targetLang,
      speakerId,
      speakerName: speakerName || (speakerId === this.userId ? "أنت" : "مشارك"),
      timestamp,
      displayTime: new Date().toLocaleTimeString("ar-EG", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    this.state.currentTranslations.push(translationItem);
    this.state.translationHistory.push(translationItem);

    // حفظ في قاعدة البيانات
    await this.saveTranslationToDB(translationItem);

    // عرض الترجمة حسب الإعدادات
    this.displayTranslation(translationItem);

    // تحديث لوحة السجل
    this.updateTranslationPanel();
  }

  async saveTranslationToDB(translationItem) {
    try {
      const payload = {
        room_id: this.roomId,
        user_id: this.userId,
        source_lang: translationItem.sourceLang,
        target_lang: translationItem.targetLang,
        original_text: translationItem.originalText,
        translated_text: translationItem.translated_text,
        is_realtime: true,
        translation_quality: 0.8,
        is_auto_generated: true,
        created_at: new Date().toISOString(),
      };

      const res = await fetch("/api/v1/ai/translations", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.warn("⚠️ لم يتم حفظ الترجمة في قاعدة البيانات:", err);
        // fallback: save locally
        this.saveToLocalStorage(translationItem);
      } else {
        console.log("✅ تم حفظ الترجمة في ai_translations");
      }
    } catch (error) {
      console.error("❌ خطأ غير متوقع في حفظ الترجمة:", error);
      this.saveToLocalStorage(translationItem);
    }
  }

  // دالة مساعدة للحفظ في LocalStorage
  saveToLocalStorage(translationItem) {
    const key = `translation_history_${this.userId}_${this.roomId}`;
    let history = JSON.parse(localStorage.getItem(key) || "[]");
    history.push({
      ...translationItem,
      saved_locally: true,
      local_save_time: new Date().toISOString(),
    });

    // الاحتفاظ بحد أقصى 100 سجل
    if (history.length > 100) {
      history = history.slice(-100);
    }

    localStorage.setItem(key, JSON.stringify(history));
  }

  async syncLocalTranslationsWithDB() {
    try {
      const key = `translation_history_${this.userId}_${this.roomId}`;
      const localHistory = JSON.parse(localStorage.getItem(key) || "[]");

      if (localHistory.length > 0) {
        console.log(
          `🔄 مزامنة ${localHistory.length} ترجمة محلية مع قاعدة البيانات...`
        );

        // إرسال الترجمات المحفوظة محلياً إلى قاعدة البيانات
        for (const item of localHistory) {
          if (!item.synced_with_db) {
            await this.saveTranslationToDB(item);
            item.synced_with_db = true;
          }
        }

        // تحديث LocalStorage
        localStorage.setItem(key, JSON.stringify(localHistory));
        console.log("✅ تمت مزامنة الترجمات المحلية");
      }
    } catch (error) {
      console.error("❌ خطأ في مزامنة الترجمات المحلية:", error);
    }
  }

  displayTranslation(translationItem) {
    // عرض الترجمة حسب الإعدادات
    if (
      this.state.settings.displayMode === "text_only" ||
      this.state.settings.displayMode === "both"
    ) {
      this.showSubtitles(translationItem);
    }

    if (
      this.state.settings.displayMode === "audio_only" ||
      this.state.settings.displayMode === "both"
    ) {
      this.speakTranslation(translationItem.translatedText);
    }
  }

  showSubtitles(translationItem) {
    // مسح الترجمة السابقة
    this.clearSubtitles();

    const subtitle = document.createElement("div");
    subtitle.className = "subtitle-text";

    if (this.state.settings.dualSubtitles) {
      subtitle.classList.add("dual");
      subtitle.innerHTML = `
                <div class="original">${translationItem.originalText}</div>
                <div class="translated">${translationItem.translatedText}</div>
                <div class="speaker">${translationItem.speakerName}</div>
            `;
    } else {
      subtitle.innerHTML = `
                <div class="translated">${translationItem.translatedText}</div>
                <div class="speaker">${translationItem.speakerName}</div>
            `;
    }

    this.subtitlesContainer.appendChild(subtitle);

    // إخفاء الترجمة بعد 7 ثواني
    setTimeout(() => {
      if (subtitle.parentNode === this.subtitlesContainer) {
        subtitle.classList.add("hiding");
        setTimeout(() => {
          if (subtitle.parentNode === this.subtitlesContainer) {
            this.subtitlesContainer.removeChild(subtitle);
          }
        }, 500);
      }
    }, 7000);
  }

  clearSubtitles() {
    // إزالة جميع الترجمات القديمة
    while (this.subtitlesContainer.firstChild) {
      this.subtitlesContainer.removeChild(this.subtitlesContainer.firstChild);
    }
  }

  initializeSpeechSynthesis() {
    if ("speechSynthesis" in window) {
      this.state.speechSynthesis = window.speechSynthesis;

      // تحميل الأصوات المتاحة
      speechSynthesis.onvoiceschanged = () => {
        this.state.availableVoices = speechSynthesis.getVoices();
      };
    }
  }

  speakTranslation(text) {
    if (!this.state.settings.volume || this.state.settings.volume === 0) return;
    if (!("speechSynthesis" in window)) return;

    // إيقاف أي كلام سابق
    this.state.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = this.state.settings.targetLang;
    utterance.volume = this.state.settings.volume;
    utterance.rate = this.state.settings.speed;
    utterance.pitch = 1.0;

    // اختيار صوت مناسب للغة
    this.selectVoice(utterance);

    utterance.onstart = () => {
      this.state.isSpeaking = true;
    };

    utterance.onend = () => {
      this.state.isSpeaking = false;
    };

    utterance.onerror = (error) => {
      console.error("❌ خطأ في تحويل النص إلى كلام:", error);
      this.state.isSpeaking = false;
    };

    this.state.speechSynthesis.speak(utterance);
  }

  selectVoice(utterance) {
    if (!this.state.availableVoices) {
      this.state.availableVoices = speechSynthesis.getVoices();
    }

    if (this.state.availableVoices.length > 0) {
      // فلترة الأصوات حسب اللغة المطلوبة
      const targetVoices = this.state.availableVoices.filter((voice) =>
        voice.lang.startsWith(this.state.settings.targetLang)
      );

      if (targetVoices.length > 0) {
        // اختيار صوت ذو جودة عالية
        const preferredVoice =
          targetVoices.find(
            (voice) =>
              voice.name.includes("Google") ||
              voice.name.includes("Natural") ||
              voice.name.includes("Microsoft")
          ) || targetVoices[0];

        utterance.voice = preferredVoice;
      }
    }
  }

  updateSubtitles() {
    // تحديث الترجمة الحالية إذا كانت موجودة
    if (this.state.currentTranslations.length > 0) {
      const latestTranslation =
        this.state.currentTranslations[
          this.state.currentTranslations.length - 1
        ];
      this.showSubtitles(latestTranslation);
    }
  }

  updateTranslationPanel() {
    const content = document.getElementById("translationHistoryContent");
    if (!content) return;

    // عرض آخر 20 ترجمة فقط
    const recentTranslations = this.state.translationHistory.slice(-20);

    if (recentTranslations.length === 0) {
      content.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="message-square"></i>
                    <p>ستظهر هنا النصوص المترجمة أثناء الاجتماع</p>
                </div>
            `;
      return;
    }

    let html = "";
    recentTranslations.forEach((item) => {
      html += `
                <div class="transcript-item">
                    <div class="speaker">
                        <i data-lucide="user"></i>
                        ${item.speakerName}
                    </div>
                    <div class="original-text">${item.originalText}</div>
                    <div class="translated-text">${item.translatedText}</div>
                    <div class="translation-meta">
                        <span class="lang">${this.getLanguageName(
                          item.sourceLang
                        )} → ${this.getLanguageName(item.targetLang)}</span>
                        <span class="time">${item.displayTime}</span>
                    </div>
                </div>
            `;
    });

    content.innerHTML = html;

    // التمرير للأسفل لرؤية أحدث ترجمة
    content.scrollTop = content.scrollHeight;

    // تحديث الأيقونات
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  getLanguageName(code) {
    const lang = this.supportedLanguages.find((l) => l.code === code);
    return lang ? lang.nativeName : code;
  }

  clearTranslationHistory() {
    this.state.translationHistory = [];
    this.updateTranslationPanel();
    this.showNotification("تم مسح سجل الترجمة", "success");
  }

  async exportTranslations() {
    if (this.state.translationHistory.length === 0) {
      this.showNotification("لا توجد ترجمات لتصديرها", "warning");
      return;
    }

    try {
      const content = this.state.translationHistory
        .map(
          (item) =>
            `[${item.displayTime}] ${item.speakerName}\n${this.getLanguageName(
              item.sourceLang
            )} → ${this.getLanguageName(item.targetLang)}\n${
              item.originalText
            }\n→ ${item.translatedText}\n`
        )
        .join("\n---\n\n");

      const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ترجمة_الاجتماع_${this.roomId}_${
        new Date().toISOString().split("T")[0]
      }.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      this.showNotification("تم تصدير الترجمات", "success");
    } catch (error) {
      console.error("❌ Failed to export translations:", error);
      this.showNotification("خطأ في تصدير الترجمات", "error");
    }
  }

  openTranslationPanel() {
    this.translationPanel.classList.add("open");
    this.state.translationPanelOpen = true;
    this.updateTranslationPanel();
  }

  closeTranslationPanel() {
    this.translationPanel.classList.remove("open");
    this.state.translationPanelOpen = false;
  }

  showSettingsModal() {
    // التحقق من وجود النموذج، وإذا لم يكن موجوداً، إنشاؤه
    if (!this.translationModal) {
      this.createTranslationModal();
    }

    // التحقق من أن النموذج موجود في الـ DOM
    if (!document.body.contains(this.translationModal)) {
      document.body.appendChild(this.translationModal);
    }

    this.translationModal.classList.remove("hidden");
    this.setDefaultValues();
  }

  hideSettingsModal() {
    if (this.translationModal) {
      this.translationModal.classList.add("hidden");
    }
  }

  setDefaultValues() {
    document.getElementById("sourceLanguage").value =
      this.state.settings.sourceLang;
    document.getElementById("targetLanguage").value =
      this.state.settings.targetLang;
    document.getElementById("outputMode").value =
      this.state.settings.outputMode;
    document.getElementById("dualSubtitles").checked =
      this.state.settings.dualSubtitles;
    document.getElementById("volume").value = this.state.settings.volume * 100;
    document.getElementById("speed").value = this.state.settings.speed;

    // تحديث القيم المعروضة
    document.getElementById("volumeValue").textContent = `${
      this.state.settings.volume * 100
    }%`;
    document.getElementById(
      "speedValue"
    ).textContent = `${this.state.settings.speed}x`;

    // اختيار خيار العرض المناسب
    document.querySelectorAll(".display-option").forEach((option) => {
      option.classList.remove("selected");
    });

    const selectedOption = document.querySelector(
      `[data-mode="${this.state.settings.displayMode}"]`
    );

    if (selectedOption) {
      selectedOption.classList.add("selected");
    } else {
      // إذا لم يتم العثور على الخيار، نختار "both" كافتراضي
      document
        .querySelector('.display-option[data-mode="both"]')
        ?.classList.add("selected");
    }
  }

  updateActiveSettings() {
    // تحديث الإعدادات النشطة دون إعادة التفعيل
    this.state.settings = {
      ...this.state.settings,
      volume: parseInt(document.getElementById("volume").value) / 100,
      speed: parseFloat(document.getElementById("speed").value),
      dualSubtitles: document.getElementById("dualSubtitles").checked,
    };
  }

  showNotification(message, type = "info") {
    // استخدام نظام الإشعارات الموجود
    if (window.showNotification) {
      window.showNotification(message, type);
    } else {
      // إنشاء إشعار بسيط
      const notification = document.createElement("div");
      notification.className = `notification notification-${type}`;
      notification.textContent = message;
      document.body.appendChild(notification);

      setTimeout(() => {
        notification.remove();
      }, 3000);
    }
  }

  toggle() {
    if (!this.state.enabled) {
      // إذا لم يتم التهيئة بعد، قم بتهيئة النظام أولاً
      if (!this.state.speechSynthesis || !this.translationModal) {
        this.initialize()
          .then(() => {
            this.showSettingsModal();
          })
          .catch((error) => {
            console.error("❌ فشل تهيئة نظام الترجمة:", error);
            this.showNotification("فشل تهيئة نظام الترجمة", "error");
          });
      } else {
        this.showSettingsModal();
      }
    } else {
      this.disable();
      this.showNotification("تم إيقاف الترجمة الفورية", "info");
    }
  }

  togglePanel() {
    if (this.state.translationPanelOpen) {
      this.closeTranslationPanel();
    } else {
      this.openTranslationPanel();
    }
  }

  cleanup() {
    // تنظيف الموارد
    if (this.state.translationWorker) {
      this.state.translationWorker.terminate();
      this.state.translationWorker = null;
    }

    // إيقاف الكلام
    if (this.state.speechSynthesis) {
      this.state.speechSynthesis.cancel();
    }

    // إزالة العناصر من DOM
    if (this.translationModal && this.translationModal.parentNode) {
      this.translationModal.parentNode.removeChild(this.translationModal);
    }

    if (this.translationPanel && this.translationPanel.parentNode) {
      this.translationPanel.parentNode.removeChild(this.translationPanel);
    }

    if (this.subtitlesContainer && this.subtitlesContainer.parentNode) {
      this.subtitlesContainer.parentNode.removeChild(this.subtitlesContainer);
    }

    // إلغاء التفعيل
    if (this.state.enabled) {
      this.disable();
    }

    // إعادة التعيين
    this.translationModal = null;
    this.translationPanel = null;
    this.subtitlesContainer = null;

    console.log("🧹 تم تنظيف نظام الترجمة");
  }
}

// تصدير الكلاس
export default RealtimeTranslation;
