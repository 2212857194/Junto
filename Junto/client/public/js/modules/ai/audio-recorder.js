// نظام تسجيل وإرسال الصوت
export default class AudioRecorder {
  constructor(roomId, userId, socket) {
    this.roomId = roomId;
    this.userId = userId;
    this.socket = socket;

    this.state = {
      isRecording: false,
      isEnabled: false,
      sequence: 0,
    };

    this.mediaRecorder = null;
    this.mediaStream = null;
    this.audioChunks = [];
    this.recordingInterval = null;
  }

  async enable() {
    if (this.state.isEnabled) return true;

    try {
      console.log("🎤 [AudioRecorder] طلب إذن الميكروفون...");

      // حاول إعادة استخدام مسار الميكروفون الموجود بدلاً من طلب getUserMedia جديد
      try {
        const existing =
          window.mediaController?.getLocalAudioForExternalUse?.() ||
          window.meetingCore?.mediaController?.audioTrack ||
          null;
        if (existing) {
          this.mediaStream = new MediaStream([existing]);
          console.log(
            "✅ [AudioRecorder] إعادة استخدام مسار صوتي محلي من MediaController"
          );
        } else {
          // If no local track is available yet, wait briefly (up to 1s) for the
          // media controller / canonical state to provide a track to avoid
          // racing with other systems that will register the mic later.
          const waitStart = Date.now();
          let reused = false;
          while (Date.now() - waitStart < 1000) {
            const maybe =
              window.mediaController?.getLocalAudioForExternalUse?.() || null;
            if (maybe) {
              this.mediaStream = new MediaStream([maybe]);
              console.log(
                "✅ [AudioRecorder] لم يتم العثور على مسار فوري - تم إعادة استخدام مسار صوتي محلي بعد الانتظار"
              );
              reused = true;
              break;
            }
            await new Promise((r) => setTimeout(r, 150));
          }

          if (!reused) {
            // طلب إذن الميكروفون عبر MediaManager (SSOT)
            try {
              const s = await window.mediaManager.requestLocalStream({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                  sampleRate: 16000,
                  channelCount: 1,
                },
                video: false,
              });
              this.mediaStream = new MediaStream([s.getAudioTracks()[0]]);
              console.log(
                "✅ [AudioRecorder] تم الحصول على إذن الميكروفون (MediaManager)"
              );
            } catch (e) {
              throw e;
            }
          }
        }
      } catch (e) {
        throw e;
      }

      // إنشاء MediaRecorder
      this.mediaRecorder = new MediaRecorder(this.mediaStream, {
        mimeType: "audio/webm;codecs=opus",
        audioBitsPerSecond: 16000,
      });

      this.audioChunks = [];

      // جمع البيانات الصوتية
      this.mediaRecorder.ondataavailable = async (event) => {
        if (event.data.size > 0) {
          console.log(
            `🎤 [AudioRecorder] بيانات صوتية مجمعة: ${event.data.size} بايت`
          );
          await this.processAndSendAudio(event.data);
        }
      };

      // إيقاف التسجيل
      this.mediaRecorder.onstop = () => {
        console.log("⏹️ [AudioRecorder] توقف التسجيل");
        this.state.isRecording = false;
      };

      // إعلام الخادم أننا سنرسل الصوت
      this.socket.emit("ai:transcription:activate-sending", {
        roomId: this.roomId,
        userId: this.userId,
        timestamp: Date.now(),
      });

      // بدء التسجيل
      this.mediaRecorder.start(1000); // تجزئة كل 1 ثانية

      this.state.isEnabled = true;
      this.state.isRecording = true;

      console.log("✅ [AudioRecorder] نظام تسجيل الصوت مفعل وجاري التسجيل");

      // بدء إرسال عينات صوتية دورية
      this.startPeriodicSending();

      return true;
    } catch (error) {
      console.error("❌ [AudioRecorder] فشل تفعيل نظام التسجيل:", error);
      this.handleRecorderError(error);
      return false;
    }
  }

  async processAndSendAudio(audioData) {
    try {
      // تحويل Blob إلى Base64
      const base64Audio = await this.blobToBase64(audioData);

      // زيادة التسلسل
      this.state.sequence++;

      // إرسال البيانات الصوتية إلى الخادم
      this.socket.emit("ai:transcription:audio-data", {
        roomId: this.roomId,
        userId: this.userId,
        audioBlob: base64Audio,
        timestamp: Date.now(),
        sequence: this.state.sequence,
        format: "webm",
        sampleRate: 16000,
        channels: 1,
      });

      console.log(
        `📤 [AudioRecorder] تم إرسال بيانات صوتية (${this.state.sequence})`
      );
    } catch (error) {
      console.error("❌ [AudioRecorder] خطأ في معالجة الصوت:", error);
    }
  }

  async blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        // إزالة البادئة "data:audio/webm;base64,"
        const base64Data = reader.result.split(",")[1];
        resolve(base64Data);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  startPeriodicSending() {
    // إرسال نصوص محاكاة في البداية للاختبار
    this.sendTestTranscription();

    // بدء إرسال دوري للمحاكاة
    this.recordingInterval = setInterval(() => {
      if (this.state.isRecording) {
        this.sendMockTranscription();
      }
    }, 8000); // كل 8 ثواني
  }

  sendTestTranscription() {
    console.log("🎯 [AudioRecorder] إرسال رسائل تجريبية...");

    const testMessages = [
      "مرحباً بكم في الاجتماع اليوم",
      "سنناقش موضوع تطوير النظام الجديد",
      "لدينا عدة نقاط على جدول الأعمال",
      "أولاً: عرض التقدم في المشروع الحالي",
      "ثانياً: مناقشة المشكلات الفنية",
      "ثالثاً: تخطيط المرحلة القادمة",
    ];

    testMessages.forEach((message, index) => {
      setTimeout(() => {
        this.socket.emit("ai:transcription:text-data", {
          roomId: this.roomId,
          userId: this.userId,
          text: message,
          timestamp: Date.now(),
          isFinal: true,
          confidence: 0.85 + Math.random() * 0.1,
          speakerName: "المستخدم الحالي",
          isPrivate: false,
        });
        console.log(`📤 [Test] أرسل نص تجريبي ${index + 1}: "${message}"`);
      }, index * 3000);
    });
  }

  sendMockTranscription() {
    if (!this.state.isRecording) return;

    const mockPhrases = [
      "أتفق مع ما تقول",
      "هل يمكنك توضيح هذه النقطة؟",
      "لدينا تحديات تقنية يجب حلها",
      "الميزانية الحالية كافية للمرحلة القادمة",
      "نحتاج إلى مزيد من الوقت للاختبار",
      "هذه فكرة ممتازة",
      "ما هو رأي بقية الفريق؟",
      "يمكننا البدء في التنفيذ الأسبوع القادم",
      "هناك مشكلة في الاتصال بالخادم",
      "لقد انتهينا من 80% من العمل",
    ];

    const randomPhrase =
      mockPhrases[Math.floor(Math.random() * mockPhrases.length)];

    this.socket.emit("ai:transcription:text-data", {
      roomId: this.roomId,
      userId: this.userId,
      text: randomPhrase,
      timestamp: Date.now(),
      isFinal: true,
      confidence: 0.75 + Math.random() * 0.2,
      speakerName: "مستخدم " + this.userId.slice(0, 6),
      isPrivate: false,
    });

    console.log(`🤖 [Mock] أرسل نص محاكاة: "${randomPhrase}"`);
  }

  disable() {
    if (!this.state.isEnabled) return;

    // إيقاف التسجيل
    if (this.mediaRecorder && this.mediaRecorder.state === "recording") {
      this.mediaRecorder.stop();
    }

    // إيقاف الدفق
    if (this.mediaStream) {
      // Do not stop adopted streams that are owned by the Meeting
      if (!this.mediaStream._adoptedByMeeting) {
        this.mediaStream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch (e) {}
        });
      }
    }

    // إيقاف الفاصل الزمني
    if (this.recordingInterval) {
      clearInterval(this.recordingInterval);
      this.recordingInterval = null;
    }

    // إبلاغ الخادم بالتوقف
    this.socket.emit("ai:transcription:deactivate-sending", {
      roomId: this.roomId,
      userId: this.userId,
      timestamp: Date.now(),
    });

    this.state.isEnabled = false;
    this.state.isRecording = false;

    console.log("⏹️ [AudioRecorder] تم إيقاف نظام التسجيل");
  }

  handleRecorderError(error) {
    let errorMessage = "خطأ غير معروف";

    switch (error.name) {
      case "NotAllowedError":
        errorMessage =
          "تم رفض إذن الميكروفون. يرجى التحقق من إعدادات الميكروفون في المتصفح.";
        break;
      case "NotFoundError":
        errorMessage =
          "لم يتم العثور على ميكروفون. يرجى التأكد من توصيل الميكروفون.";
        break;
      case "NotReadableError":
        errorMessage =
          "لا يمكن قراءة الميكروفون. قد يكون قيد الاستخدام من قبل تطبيق آخر.";
        break;
      default:
        errorMessage = error.message;
    }

    console.error(`❌ [AudioRecorder] خطأ: ${errorMessage}`);
  }
}
