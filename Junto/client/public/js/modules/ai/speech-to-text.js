// client/public/js/modules/ai/speech-to-text.js
export class SpeechToText {
  constructor(roomId, userId, socket, orchestrator = null) {
    this.roomId = roomId;
    this.userId = userId;
    this.socket = socket;
    this.orchestrator = orchestrator; // إضافة الأوركستراتور للوصول إلى AudioRecorder

    this.state = {
      enabled: false,
      isRecording: false,
      language: "ar",
      transcripts: [], // نصوص جميع المشاركين
      showPanel: false,
      activeSpeakers: new Set(), // تتبع المتحدثين النشطين
      isPublicMode: false, // إضافة: وضع عام يظهر نصوص جميع المشاركين
    };

    this.recognition = null;
    this.mediaStream = null;
    this.panel = null;
    this.speakerAnalytics = new Map(); // تحليل كل متحدث
    this.mockInterval = null; // فاصل زمني للنصوص المحاكاة
  }

  async initialize() {
    try {
      if (!this.checkBrowserSupport()) {
        throw new Error("المتصفح لا يدعم ميزة تحويل الكلام إلى نص");
      }

      this.createPanel();

      // الاشتراك لاستقبال النصوص من الخادم
      this.socket.on("ai:transcription:room:all", (data) => {
        if (this.state.isPublicMode) {
          this.handlePublicTranscription(data);
        } else {
          this.handleRoomTranscription(data);
        }
      });

      // الاشتراك الأولي
      this.socket.emit("ai:transcription:subscribe", {
        roomId: this.roomId,
        userId: this.userId,
        language: this.state.language,
        isPrivate: !this.state.isPublicMode,
        mode: "receiver",
      });

      console.log("✅ نظام تحويل الكلام إلى نص مهيأ");
      return true;
    } catch (error) {
      console.error("❌ فشل تهيئة النظام:", error);
      return false;
    }
  }

  createPanel() {
    this.panel = document.createElement("div");
    this.panel.id = "speechToTextPanel";
    this.panel.className = "speech-to-text-panel hidden";
    this.panel.innerHTML = `
    <div class="panel-header">
      <h3><i data-lucide="users"></i> نصوص جميع المشاركين</h3>
      <div class="panel-actions">
        <button class="action-btn" id="toggleRecording" title="تشغيل/إوقف التسجيل">
          <i data-lucide="mic"></i>
        </button>
        <button class="action-btn" id="clearTranscripts" title="مسح الكل">
          <i data-lucide="trash"></i>
        </button>
        <button class="action-btn" id="closePanel" title="إغلاق">
          <i data-lucide="x"></i>
        </button>
      </div>
    </div>
    <div class="panel-content">
      <div class="transcript-status">
        <div class="status-indicator">
          <div class="recording-dot ${
            this.state.enabled ? "active" : ""
          }"></div>
          <span>${
            this.state.enabled ? "جاري تحويل جميع الأصوات..." : "متوقف"
          }</span>
        </div>
        <div class="mode-indicator">
          <span class="mode-badge ${
            this.state.isPublicMode ? "public" : "private"
          }">
            <i data-lucide="${this.state.isPublicMode ? "users" : "user"}"></i>
            <span class="mode-text">${
              this.state.isPublicMode ? "جميع المشاركين" : "خاص"
            }</span>
          </span>
        </div>
        <div class="room-stats">
          <span class="stat-item">
            <i data-lucide="users"></i>
            <span id="activeSpeakersCount">0</span> متحدث
          </span>
          <span class="stat-item">
            <i data-lucide="message-square"></i>
            <span id="totalTranscripts">0</span> نص
          </span>
        </div>
      </div>
      
      <div class="speakers-analytics" id="speakersAnalytics">
        </div>
      
      <div class="transcripts-list" id="transcriptsList">
        <div class="empty-state">
          <i data-lucide="message-square"></i>
          <p>ستظهر هنا نصوص جميع المشاركين في الغرفة</p>
        </div>
      </div>
    </div>
    <div class="panel-footer">
      <div class="language-selector">
        <label for="languageSelect">لغة التعرف:</label>
        <select id="languageSelect">
          <option value="ar-SA">العربية</option>
          <option value="en-US">الإنجليزية</option>
          <option value="fr-FR">الفرنسية</option>
        </select>
      </div>
      <div class="mode-selector">
        <label class="switch">
          <input type="checkbox" id="togglePublicMode" ${
            this.state.isPublicMode ? "checked" : ""
          }>
          <span class="slider"></span>
          <span class="mode-label">جميع الأصوات</span>
        </label>
      </div>
      <button class="export-btn" id="exportTranscripts">
        <i data-lucide="download"></i>
        تصدير الجميع
      </button>
      <button class="stats-btn" id="showStats">
        <i data-lucide="bar-chart"></i>
        إحصائيات
      </button>
    </div>
  `;

    document.body.appendChild(this.panel);
    this.setupPanelListeners();

    // إضافة مستمع لتبديل الوضع
    document
      .getElementById("togglePublicMode")
      ?.addEventListener("change", (e) => {
        this.togglePublicMode(e.target.checked);
      });

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  setupPanelListeners() {
    document
      .getElementById("closePanel")
      ?.addEventListener("click", () => this.disable());
    document
      .getElementById("clearTranscripts")
      ?.addEventListener("click", () => this.clearTranscripts());
    document
      .getElementById("languageSelect")
      ?.addEventListener("change", (e) => this.changeLanguage(e.target.value));
    document
      .getElementById("exportTranscripts")
      ?.addEventListener("click", () => this.exportTranscripts());
    document
      .getElementById("showStats")
      ?.addEventListener("click", () => this.showStats());
    document
      .getElementById("toggleRecording")
      ?.addEventListener("click", () => this.toggle());
  }

  async enablePersonalTranscription() {
    try {
      console.log("🎤 [الشخصي] جاري تفعيل تحويل صوتك الخاص...");

      // 1. طلب إذن الميكروفون عبر MediaManager (SSOT)
      const stream = await window.mediaManager.requestLocalStream({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000,
        },
      });

      // 2. إنشاء MediaRecorder
      this.personalRecorder = new MediaRecorder(stream, {
        mimeType: "audio/webm;codecs=opus",
        audioBitsPerSecond: 16000,
      });

      this.personalChunks = [];

      // 3. جمع البيانات الصوتية
      this.personalRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.personalChunks.push(event.data);
        }
      };

      // 4. إرسال الصوت عند التوقف
      this.personalRecorder.onstop = async () => {
        if (this.personalChunks.length === 0) return;

        const audioBlob = new Blob(this.personalChunks, { type: "audio/webm" });

        // تحويل الصوت إلى نص محلي (اختياري)
        try {
          const transcript = await this.transcribeAudioLocally(audioBlob);

          // إرسال النص للخادم
          this.socket.emit("ai:transcription:text-data", {
            roomId: this.roomId,
            userId: this.userId,
            text: transcript,
            timestamp: Date.now(),
            isFinal: true,
            confidence: 0.9,
            speakerName: "أنت",
            isPrivate: false,
          });

          console.log("✅ [الشخصي] تم إرسال نصك:", transcript);
        } catch (error) {
          console.warn("⚠️ فشل التحويل المحلي، إرسال الصوت للخادم...");
          this.sendAudioToServer(audioBlob);
        }

        this.personalChunks = [];
      };

      // 5. بدء التسجيل
      this.personalRecorder.start(3000); // تجزئة كل 3 ثواني

      console.log("✅ [الشخصي] تم تفعيل تحويل صوتك الخاص");
      return true;
    } catch (error) {
      console.error("❌ [الشخصي] فشل تفعيل تحويل الصوت الشخصي:", error);
      return false;
    }
  }

  sendAudioToServer(audioBlob) {
    // تحويل Blob إلى Base64
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Audio = reader.result.split(",")[1];

      this.socket.emit("ai:transcription:audio-data", {
        roomId: this.roomId,
        userId: this.userId,
        audioBlob: base64Audio,
        timestamp: Date.now(),
        sequence: Date.now(),
        format: "webm",
      });
    };
    reader.readAsDataURL(audioBlob);
  }

  // دالة تفعيل تحويل الصوت إلى نص
  async enable(options = {}) {
    if (this.state.enabled) return true;

    try {
      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) throw new Error("المتصفح لا يدعم الميزة");

      this.recognition = new SpeechRecognition();
      this.recognition.lang = "ar-SA"; // يدعم العربية مجاناً
      this.recognition.continuous = true;
      this.recognition.interimResults = true;

      // ✅ استخدام Arrow Function لإصلاح خطأ this.handleIncomingTranscript
      this.recognition.onresult = (event) => {
        let finalTranscript = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }

        if (finalTranscript) {
          console.log("📝 نص نهائي مكتشف:", finalTranscript);

          // 1. إرسال نصي للسيرفر ليراه بقية المشاركين
          this.socket.emit("ai:transcription:send-text", {
            roomId: this.roomId,
            text: finalTranscript,
            speakerName: this.orchestrator?.user?.name || "أنا",
          });

          // 2. عرض نصي في لوحتي الخاصة
          this.handleIncomingTranscript({
            text: finalTranscript,
            speakerName: "أنا",
            timestamp: Date.now(),
          });
        }
      };

      this.recognition.start();
      this.state.enabled = true;
      return true;
    } catch (error) {
      console.error("❌ فشل تفعيل المحرك المحلي:", error);
      return false;
    }
  }

  // ✅ تأكد من وجود هذه الدالة داخل كلاس SpeechToText
  handleIncomingTranscript(data) {
    console.log("📥 استقبال نص جديد للعرض:", data);
    this.state.transcripts.push(data);

    // استدعاء دالة التحديث الموجودة أصلاً في ملفك
    if (typeof this.renderTranscripts === "function") {
      this.renderTranscripts();
    }
  }

  renderTranscripts() {
    const container = document.getElementById("transcriptsList");
    if (!container) return;

    // عرض آخر 20 نص فقط لسرعة الأداء
    const recentTranscripts = this.state.transcripts.slice(-20);

    const html = recentTranscripts
      .map(
        (t) => `
        <div class="transcript-item ${t.speakerName === "أنا" ? "is-me" : ""}">
            <div class="transcript-header">
                <span class="speaker-name">${t.speakerName}</span>
                <span class="transcript-time">${new Date(
                  t.timestamp
                ).toLocaleTimeString("ar-EG", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}</span>
            </div>
            <div class="transcript-text">${t.text}</div>
        </div>
    `
      )
      .join("");

    container.innerHTML = html;

    // التمرير التلقائي للأسفل لرؤية أحدث نص
    container.scrollTop = container.scrollHeight;
  }

  // دالة لمحاكاة النصوص إذا لم يتوفر AudioRecorder
  startMockTranscription() {
    console.log("🤖 بدء إرسال نصوص محاكاة دورية...");

    if (this.mockInterval) clearInterval(this.mockInterval);

    this.mockInterval = setInterval(() => {
      if (this.state.enabled && this.state.isRecording) {
        this.sendMockTranscription();
      }
    }, 10000); // كل 10 ثوان

    // إرسال أول نص فوراً
    setTimeout(() => {
      if (this.state.enabled && this.state.isRecording) {
        this.sendMockTranscription();
      }
    }, 2000);
  }

  sendMockTranscription() {
    const mockPhrases = [
      "هذا نص محول من الصوت الذي تقوله الآن",
      "يمكنك التحدث وسأحول كلامك إلى نص",
      "النظام يعمل بشكل جيد",
      "هل يمكنك تكرار هذه النقطة؟",
      "أنا أستمع إليك وأحول كلامك",
      "هذه تقنية تحويل الكلام إلى نص تعمل في الوقت الفعلي",
      "شكراً لاستخدامك هذه الميزة",
      "يمكنك التحدث بشكل طبيعي وسأقوم بالتحويل",
    ];

    const randomPhrase =
      mockPhrases[Math.floor(Math.random() * mockPhrases.length)];

    this.socket.emit("ai:transcription:text-data", {
      roomId: this.roomId,
      userId: this.userId,
      text: randomPhrase,
      timestamp: Date.now(),
      isFinal: true,
      confidence: 0.85,
      speakerName: "نظام التحويل",
      isPrivate: false,
    });

    console.log(`🤖 [Mock] أرسل نص محاكاة: "${randomPhrase}"`);
  }

  // أضف دالة إرسال رسالة تجريبية
  sendTestMessage() {
    console.log("🎯 إرسال رسالة تجريبية للتأكد من الاتصال...");

    this.socket.emit("ai:transcription:text-data", {
      roomId: this.roomId,
      userId: this.userId,
      text: "✅ نظام تحويل الكلام إلى نص يعمل الآن بنجاح! يمكنك البدء بالتحدث.",
      timestamp: Date.now(),
      isFinal: true,
      confidence: 0.95,
      speakerName: "النظام",
      isPrivate: false,
    });
  }

  // تحسين دالة setupPublicListeners
  setupPublicListeners() {
    console.log("🔧 إعداد مستمعي النصوص...");

    // ✅ **الاستماع للحدث من الغرفة العامة**
    this.socket.on("ai:transcription:room:all", (data) => {
      console.log("📥 [ALL] استلام نص من جميع المشاركين:", {
        text: data.text,
        speaker: data.speakerName,
        userId: data.speakerId,
        timestamp: new Date(data.timestamp).toLocaleTimeString(),
      });
      this.handlePublicTranscription(data);
    });

    // ✅ **الاستماع للحدث الخاص**
    this.socket.on("ai:transcription:private", (data) => {
      console.log("📥 [PRIVATE] استقبال نص خاص:", {
        text: data.text,
        speaker: data.speakerName,
        userId: data.userId,
      });
      if (data.userId === this.userId) {
        this.handlePublicTranscription(data);
      }
    });

    // ✅ **الاستماع لحالة الغرفة**
    this.socket.on("ai:transcription:room-status", (data) => {
      console.log("📊 حالة الغرفة:", data);
      this.handleRoomStatus(data);
    });

    // ✅ **الاستماع لحالة المستخدم**
    this.socket.on("ai:transcription:user-status", (data) => {
      console.log("👤 حالة المستخدم:", data);
      this.handleUserStatus(data);
    });

    // ✅ **إضافة مستمع إضافي للتأكد**
    this.socket.on("ai:transcription:text-data", (data) => {
      console.log("📥 [DIRECT] استقبال نص مباشر:", {
        text: data.text,
        speaker: data.speakerName,
      });
      this.handlePublicTranscription(data);
    });

    // ✅ **استمع للخطأ**
    this.socket.on("ai:transcription:error", (data) => {
      console.error("❌ خطأ من السيرفر:", data);
      this.showNotification(`خطأ: ${data.error}`, "error");
    });

    // ✅ **استمع لتأكيد الاشتراك**
    this.socket.on("ai:transcription:subscribed", (data) => {
      console.log("✅ تأكيد الاشتراك:", data);
    });
  }

  handlePublicTranscription(data) {
    const { text, speakerId, speakerName, timestamp, isFinal, isPrivate } =
      data;

    if (isPrivate && speakerId !== this.userId) {
      return;
    }

    this.state.activeSpeakers.add(speakerId);
    this.updateSpeakerAnalytics(speakerId, speakerName, text.length);
    this.updateUIStatus();

    if (isFinal) {
      this.displayFinalTranscript(text, speakerName, timestamp, speakerId);
      this.state.transcripts.push({
        id: data.transcriptId || Date.now().toString(),
        text: text,
        speaker: speakerName,
        speakerId: speakerId,
        timestamp: timestamp,
        language: this.state.language,
      });
    } else {
      this.displayInterimTranscript(text, speakerName, timestamp, speakerId);
    }
  }

  togglePublicMode(isPublic) {
    this.state.isPublicMode = isPublic;

    this.socket.emit("ai:transcription:subscribe", {
      roomId: this.roomId,
      userId: this.userId,
      language: this.state.language,
      isPrivate: !isPublic,
      mode: "receiver",
      publicMode: isPublic,
    });

    const msg = isPublic
      ? "تم التبديل إلى وضع جميع الأصوات"
      : "تم التبديل إلى الوضع الخاص";
    this.showNotification(msg, "info");
    this.updateUIStatus();
  }

  updateUIStatus() {
    const dot = this.panel?.querySelector(".recording-dot");
    const statusText = this.panel?.querySelector(".status-indicator span");
    const modeBadge = this.panel?.querySelector(".mode-badge");
    const modeText = this.panel?.querySelector(".mode-text");

    if (dot) dot.classList.toggle("active", this.state.enabled);

    if (statusText) {
      if (this.state.enabled) {
        statusText.textContent = this.state.isPublicMode
          ? "جاري تحويل جميع الأصوات..."
          : "جاري التحويل...";
      } else {
        statusText.textContent = "متوقف";
      }
    }

    if (modeBadge) {
      modeBadge.className = `mode-badge ${
        this.state.isPublicMode ? "public" : "private"
      }`;
    }
    if (modeText) {
      modeText.textContent = this.state.isPublicMode ? "جميع المشاركين" : "خاص";
    }

    const activeCount = document.getElementById("activeSpeakersCount");
    if (activeCount) activeCount.textContent = this.state.activeSpeakers.size;

    const totalCount = document.getElementById("totalTranscripts");
    if (totalCount) totalCount.textContent = this.state.transcripts.length;
  }

  // --- الدوال المساعدة ---

  handleRoomTranscription(data) {
    // هذه الدالة للتعامل مع النصوص في الوضع العادي (إذا لم يتم استدعاء handlePublicTranscription)
    this.handlePublicTranscription(data);
  }

  showPanel() {
    if (this.panel) {
      this.panel.classList.remove("hidden");
      this.state.showPanel = true;
    }
  }

  hidePanel() {
    if (this.panel) {
      this.panel.classList.add("hidden");
      this.state.showPanel = false;
    }
  }

  checkBrowserSupport() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    return SpeechRecognition !== undefined;
  }

  disable() {
    if (!this.state.enabled) return;

    // إيقاف الفاصل الزمني للنصوص المحاكاة
    if (this.mockInterval) {
      clearInterval(this.mockInterval);
      this.mockInterval = null;
    }

    this.socket.emit("ai:transcription:unsubscribe", {
      roomId: this.roomId,
      userId: this.userId,
    });

    this.state.enabled = false;
    this.state.isRecording = false;
    this.hidePanel();
    this.updateUIStatus();
    this.showNotification("تم إيقاف تحويل الكلام إلى نص", "info");
  }

  toggle() {
    this.state.enabled ? this.disable() : this.enable();
  }

  displayInterimTranscript(text, speakerName, timestamp, speakerId) {
    const display = document.getElementById("transcriptsList");
    if (!display) return;
    let interimItem = display.querySelector(
      `.transcript-item.interim[data-speaker="${speakerId}"]`
    );
    if (!interimItem) {
      interimItem = document.createElement("div");
      interimItem.className = "transcript-item interim";
      interimItem.dataset.speaker = speakerId;
      display.appendChild(interimItem);
    }
    interimItem.innerHTML = `
      <div class="transcript-header">
        <span class="speaker-name">${speakerName}</span>
        <span class="transcript-time">${new Date(
          timestamp
        ).toLocaleTimeString()}</span>
      </div>
      <div class="transcript-text">${text}</div>
    `;
    display.scrollTop = display.scrollHeight;
  }

  displayFinalTranscript(text, speakerName, timestamp, speakerId) {
    const display = document.getElementById("transcriptsList");
    if (!display) return;
    display
      .querySelector(`.transcript-item.interim[data-speaker="${speakerId}"]`)
      ?.remove();

    const item = document.createElement("div");
    item.className = "transcript-item final";
    item.innerHTML = `
      <div class="transcript-header">
        <span class="speaker-name">${speakerName}</span>
        <span class="transcript-time">${new Date(
          timestamp
        ).toLocaleTimeString()}</span>
        ${
          speakerId === this.userId
            ? '<span class="you-badge">(أنت)</span>'
            : ""
        }
      </div>
      <div class="transcript-text">${text}</div>
    `;
    display.appendChild(item);
    display.scrollTop = display.scrollHeight;
  }

  updateSpeakerAnalytics(speakerId, speakerName, textLength) {
    if (!this.speakerAnalytics.has(speakerId)) {
      this.speakerAnalytics.set(speakerId, {
        name: speakerName,
        wordCount: 0,
        transcripts: 0,
        lastActive: Date.now(),
      });
    }
    const analytics = this.speakerAnalytics.get(speakerId);
    analytics.wordCount += textLength;
    analytics.transcripts++;
    analytics.lastActive = Date.now();
    this.updateSpeakersUI();
  }

  updateSpeakersUI() {
    const container = document.getElementById("speakersAnalytics");
    if (!container) return;
    let html = "<h4>تحليل المتحدثين</h4>";
    this.speakerAnalytics.forEach((analytics, id) => {
      html += `<div class="speaker-analytics-item">
        <span>${analytics.name}${id === this.userId ? " (أنت)" : ""}: ${
        analytics.wordCount
      } حرف</span>
      </div>`;
    });
    container.innerHTML = html;
  }

  clearTranscripts() {
    const display = document.getElementById("transcriptsList");
    if (display)
      display.innerHTML = '<div class="empty-state"><p>تم مسح النصوص</p></div>';
    this.state.transcripts = [];
    this.updateUIStatus();
  }

  changeLanguage(lang) {
    this.state.language = lang;
    this.showNotification(`تم تغيير اللغة إلى ${lang}`);
  }

  showNotification(message, type = "info") {
    if (window.showNotification) window.showNotification(message, type);
    else console.log(`[${type}] ${message}`);
  }

  exportTranscripts() {
    if (this.state.transcripts.length === 0) return;
    const content = this.state.transcripts
      .map(
        (t) =>
          `[${new Date(t.timestamp).toLocaleTimeString()}] ${t.speaker}: ${
            t.text
          }`
      )
      .join("\n");
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "transcripts.txt";
    a.click();
  }

  showStats() {
    alert(
      `إجمالي النصوص: ${this.state.transcripts.length}\nالمتحدثون: ${this.state.activeSpeakers.size}`
    );
  }

  handleRoomStatus(data) {
    console.log("Room Status:", data);
  }
  handleUserStatus(data) {
    console.log("User Status:", data);
  }
}
