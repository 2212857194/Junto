// نظام تنسيق ميزات الذكاء الاصطناعي
export class AIOrchestrator {
  constructor(roomId, userId, socket) {
    this.roomId = roomId;
    this.userId = userId;
    this.socket = socket;

    this.features = {
      realtimeTranslation: null,
      speechToText: null,
      meetingCopilot: null,
      signLanguage: null,
    };

    this.state = {
      isActive: false,
      enabledFeatures: [],
      languageSettings: {
        source: "auto",
        target: "ar",
        autoDetect: true,
      },
      performance: {
        memoryUsage: 0,
        processingTime: 0,
      },
    };

    this.cache = new Map();
    this.workerPool = [];
    this.maxWorkers = 2; // لتجنب الحمل الزائد
  }

  async initialize() {
    console.log("🤖 بدء تهيئة نظام الذكاء الاصطناعي...");

    try {
      // تحميل الميزات
      await this.loadFeatures();

      // إعداد مستمعي السوكت
      this.setupSocketListeners();

      // إنشاء مسجل الصوت (لإرسال صوت المستخدم)
      await this.createAudioRecorder();

      this.state.isActive = true;
      console.log("✅ نظام الذكاء الاصطناعي جاهز");

      return true;
    } catch (error) {
      console.error("❌ فشل تهيئة نظام الذكاء الاصطناعي:", error);
      return false;
    }
  }

  async createAudioRecorder() {
    try {
      const { default: AudioRecorder } = await import("./audio-recorder.js");
      this.audioRecorder = new AudioRecorder(
        this.roomId,
        this.userId,
        this.socket
      );

      if (this.features.speechToText) {
        this.features.speechToText.orchestrator = this;
      }

      console.log("✅ [AIOrchestrator] تم إنشاء AudioRecorder وربطه");
    } catch (error) {
      console.error("❌ فشل إنشاء AudioRecorder:", error);
    }
  }

  async loadFeatures() {
    const featurePromises = [];

    // الترجمة الفورية - تم التعديل حسب الطلب
    featurePromises.push(
      import("./realtime-translation.js")
        .then((module) => {
          this.features.realtimeTranslation = new module.RealtimeTranslation(
            this.roomId,
            this.userId,
            this.socket
          );
          console.log("✅ تم تحميل نظام الترجمة الفورية");
        })
        .catch((error) => {
          console.warn("⚠️ فشل تحميل نظام الترجمة:", error);
          this.features.realtimeTranslation = null;
        })
    );

    // تحويل الكلام لنص
    featurePromises.push(
      import("./speech-to-text.js")
        .then((module) => {
          this.features.speechToText = new module.SpeechToText(
            this.roomId,
            this.userId,
            this.socket
          );
          console.log("✅ تم تحميل نظام تحويل الكلام لنص");
        })
        .catch(() => console.warn("⚠️ فشل تحميل نظام تحويل الكلام"))
    );

    // المساعد الشخصي
    featurePromises.push(
      import("./meeting-copilot.js")
        .then((module) => {
          this.features.meetingCopilot = new module.MeetingCopilot(
            this.roomId,
            this.userId,
            this.socket
          );
          console.log("✅ تم تحميل المساعد الشخصي");
        })
        .catch(() => console.warn("⚠️ فشل تحميل المساعد الشخصي"))
    );

    await Promise.allSettled(featurePromises);
  }

  async enableTranslation(options = {}) {
    if (!this.features.realtimeTranslation) {
      console.warn("⚠️ نظام الترجمة غير متوفر");

      // محاولة تحميل النظام
      try {
        const module = await import("./realtime-translation.js");
        this.features.realtimeTranslation = new module.RealtimeTranslation(
          this.roomId,
          this.userId,
          this.socket
        );

        // تهيئة النظام أولاً
        await this.features.realtimeTranslation.initialize();

        if (
          options.showSettings ||
          !this.features.realtimeTranslation.state.enabled
        ) {
          this.features.realtimeTranslation.showSettingsModal();
        } else {
          await this.features.realtimeTranslation.enable();
        }

        return true;
      } catch (error) {
        console.error("❌ فشل تحميل نظام الترجمة:", error);
        return false;
      }
    }

    try {
      // إذا كان هناك إعدادات مسبقة، اعرض النموذج
      if (
        options.showSettings ||
        !this.features.realtimeTranslation.state.enabled
      ) {
        this.features.realtimeTranslation.showSettingsModal();
      } else {
        await this.features.realtimeTranslation.enable();
      }

      return true;
    } catch (error) {
      console.error("❌ فشل تفعيل الترجمة:", error);
      return false;
    }
  }

  disableTranslation() {
    if (this.features.realtimeTranslation) {
      this.features.realtimeTranslation.disable();
      return true;
    }
    return false;
  }

  toggleTranslation() {
    if (this.features.realtimeTranslation) {
      this.features.realtimeTranslation.toggle();
      return true;
    }
    return false;
  }

  toggleTranslationPanel() {
    if (this.features.realtimeTranslation) {
      this.features.realtimeTranslation.togglePanel();
      return true;
    }
    return false;
  }

  // --- نهاية دوال الترجمة الجديدة ---

  async enableSpeechToText(options = {}) {
    console.log("🔍 [enableSpeechToText] تفعيل النظام...");

    if (!this.features.speechToText) {
      console.warn("⚠️ نظام تحويل الكلام إلى نص غير متوفر");
      return false;
    }

    try {
      console.log("🎤 تفعيل AudioRecorder...");
      if (this.audioRecorder) {
        const audioSuccess = await this.audioRecorder.enable();
        if (!audioSuccess) {
          console.warn(
            "⚠️ فشل تفعيل AudioRecorder، ولكن نستمر مع النصوص المحاكاة"
          );
        }
      }

      const success = await this.features.speechToText.enable({
        ...options,
        orchestrator: this,
      });

      if (success) {
        this.updateSpeechToTextUI(true);
        this.showNotification(
          "✅ تم تفعيل تحويل الكلام إلى نص. يمكنك البدء بالتحدث.",
          "success"
        );

        setTimeout(() => {
          this.socket.emit("ai:transcription:text-data", {
            roomId: this.roomId,
            userId: this.userId,
            text: "🔊 نظام تحويل الكلام إلى نص مفعل. يمكنك التحدث وسيتم تحويل كلامك إلى نص.",
            timestamp: Date.now(),
            isFinal: true,
            confidence: 0.95,
            speakerName: "النظام",
            isPrivate: false,
          });
        }, 1000);
      }

      return success;
    } catch (error) {
      console.error("❌ فشل تفعيل تحويل الكلام إلى نص:", error);
      return false;
    }
  }

  setupSocketListeners() {
    this.socket.on("ai:translation", (data) => this.handleTranslation(data));
    this.socket.on("ai:transcript", (data) => this.handleTranscript(data));
    this.socket.on("ai:copilot-response", (data) =>
      this.handleCopilotResponse(data)
    );
    this.socket.on("ai:action-item-detected", (data) =>
      this.handleActionItem(data)
    );
  }

  async enableFeature(featureName, options = {}) {
    if (!this.state.isActive) return false;

    // معالجة خاصة للترجمة الفورية لاستخدام الدوال الجديدة
    if (featureName === "realtimeTranslation") {
      return await this.enableTranslation(options);
    }

    const feature = this.features[featureName];
    if (!feature) return false;

    try {
      await feature.enable(options);
      this.state.enabledFeatures.push(featureName);
      this.updateFeatureUI(featureName, true);
      return true;
    } catch (error) {
      console.error(`❌ فشل تفعيل ${featureName}:`, error);
      return false;
    }
  }

  disableFeature(featureName) {
    if (featureName === "realtimeTranslation") {
      return this.disableTranslation();
    }

    const feature = this.features[featureName];
    if (!feature) return;

    feature.disable();
    const index = this.state.enabledFeatures.indexOf(featureName);
    if (index > -1) this.state.enabledFeatures.splice(index, 1);

    this.updateFeatureUI(featureName, false);
  }

  async handleTranslation(data) {
    const { originalText, sourceLang, targetLang, speakerId } = data;
    const cacheKey = `${originalText}-${sourceLang}-${targetLang}`;
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey);

    const worker = await this.getAvailableWorker();
    const result = await worker.processTranslation(data);

    this.cache.set(cacheKey, result);
    this.displayTranslation(result);
    worker.busy = false;
    return result;
  }

  handleTranscript(data) {
    const { text, speakerName, timestamp, isFinal } = data;
    this.updateTranscriptUI(text, speakerName, timestamp, isFinal);
    if (isFinal) this.analyzeTranscript(text, speakerName);
  }

  async analyzeTranscript(text, speakerName) {
    const worker = await this.getAvailableWorker();
    const analysis = await worker.analyzeText({
      text,
      speaker: speakerName,
      roomId: this.roomId,
      timestamp: Date.now(),
    });

    if (analysis.actionItems.length > 0) {
      this.socket.emit("ai:action-items-detected", {
        roomId: this.roomId,
        actionItems: analysis.actionItems,
        detectedBy: this.userId,
      });
    }
    worker.busy = false;
  }

  async createWorkers() {
    for (let i = 0; i < this.maxWorkers; i++) {
      try {
        const worker = new Worker("/js/modules/ai/ai-worker.js");
        worker.busy = false;
        worker.onmessage = (event) => (worker.busy = false);
        this.workerPool.push(worker);
      } catch (e) {
        console.warn("⚠️ Web Worker Error");
      }
    }
  }

  async getAvailableWorker() {
    for (const worker of this.workerPool) {
      if (!worker.busy) {
        worker.busy = true;
        return worker;
      }
    }
    return new Promise((resolve) => {
      setTimeout(async () => resolve(await this.getAvailableWorker()), 100);
    });
  }

  setupAIEventListeners() {
    document
      .querySelectorAll('.ai-feature-toggle input[type="checkbox"]')
      .forEach((toggle) => {
        toggle.addEventListener("change", (e) => {
          const feature = e.target.dataset.feature;
          e.target.checked
            ? this.enableFeature(feature)
            : this.disableFeature(feature);
        });
      });

    document.querySelector(".ai-panel-close").addEventListener("click", () => {
      this.togglePanel();
    });
  }

  showNotification(message, type = "info") {
    console.log(`[Notification] ${type}: ${message}`);
  }

  updateFeatureUI(featureName, enabled) {
    const toggle = document.getElementById(
      `toggle${featureName.charAt(0).toUpperCase() + featureName.slice(1)}`
    );
    if (toggle) toggle.checked = enabled;

    const display = document.getElementById(`${featureName}Display`);
    if (display) {
      enabled
        ? display.classList.remove("hidden")
        : display.classList.add("hidden");
    }
  }

  cleanup() {
    // تنظيف الموارد الحالية
    this.workerPool.forEach((worker) => worker.terminate());
    this.workerPool = [];
    this.cache.clear();

    // تنظيف نظام الترجمة المضاف حسب الطلب
    if (this.features.realtimeTranslation) {
      this.features.realtimeTranslation.cleanup();
    }

    // إزالة واجهة المستخدم
    document.getElementById("aiControlPanel")?.remove();

    // إيقاف جميع الميزات
    Object.values(this.features).forEach((feature) => {
      if (feature && typeof feature.disable === "function") {
        feature.disable();
      }
    });

    this.state.isActive = false;
    console.log("🧹 تم تنظيف نظام الذكاء الاصطناعي");
  }

  togglePanel() {
    const panel = document.getElementById("aiControlPanel");
    if (panel) panel.classList.toggle("hidden");
  }

  updateSpeechToTextUI(enabled) {
    const btn = document.getElementById("speechToTextBtn");
    if (btn) btn.classList.toggle("active", enabled);
  }
}

window.AIOrchestrator = AIOrchestrator;
