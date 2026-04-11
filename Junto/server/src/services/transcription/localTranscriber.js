import { pipeline } from "@xenova/transformers";
import ffmpeg from "fluent-ffmpeg";
import pkg from "wavefile";
const { WaveFile } = pkg;
import stream from "stream";

// ضبط مسار FFmpeg من ملف البيئة
if (process.env.FFMPEG_PATH) {
  ffmpeg.setFfmpegPath(process.env.FFMPEG_PATH);
}

class LocalTranscriber {
  constructor() {
    this.engine = "xenova";
    this.asrPipeline = null;
    this.isLibraryLoaded = false;
    this.isLoading = false;
    this._detect();
  }

  async _detect() {
    try {
      this.isLibraryLoaded = true;
      this._ensurePipeline();
    } catch (e) {
      console.error("❌ Failed to detect STT engine:", e);
    }
  }

  async _ensurePipeline() {
    if (this.asrPipeline) return this.asrPipeline;
    if (this.isLoading) {
      while (this.isLoading) {
        await new Promise((res) => setTimeout(res, 500));
      }
      return this.asrPipeline;
    }

    this.isLoading = true;
    try {
      const modelName =
        process.env.XENOVA_WHISPER_MODEL || "Xenova/whisper-tiny";
      this.asrPipeline = await pipeline(
        "automatic-speech-recognition",
        modelName
      );
    } catch (err) {
      console.error("❌ Failed to load Whisper pipeline:", err);
    } finally {
      this.isLoading = false;
    }
    return this.asrPipeline;
  }

  isAvailable() {
    return this.isLibraryLoaded;
  }

  async transcribe(buffer, { lang = "ar" } = {}) {
    try {
      // التأكد من وجود الموديل (سيتحمل مرة واحدة فقط)
      const p = await this._ensurePipeline();
      if (!p) throw new Error("STT Pipeline not initialized");

      console.info("🎤 Converting audio to samples...");
      const samples = await this.convertToFloat32Samples(buffer);

      console.info("🧠 Running AI Inference...");
      const result = await p(samples, {
        language: lang,
        task: "transcribe",
      });

      console.info("📝 Text Result:", result.text);
      return result.text;
    } catch (err) {
      console.error("❌ Transcription error:", err);
      return "";
    }
  }

  async convertToFloat32Samples(inputBuffer) {
    return new Promise((resolve, reject) => {
      if (inputBuffer.length < 4) {
        return reject(new Error("Buffer too small"));
      }

      // إذا كان الملف WAV فعلاً (RIFF)، نتجنّب استخدام ffmpeg تماماً
      const first4 = inputBuffer.slice(0, 4).toString("hex");
      const isRiff = first4 === "52494646"; // 'RIFF'
      if (isRiff) {
        try {
          const wav = new WaveFile(inputBuffer);
          wav.toBitDepth("32f");
          let samples = wav.getSamples(true);
          if (!(samples instanceof Float32Array)) {
            samples = Float32Array.from(samples);
          }

          // لا نعامل الصمت كفشل
          resolve(samples);
          return;
        } catch (e) {
          reject(new Error(`Failed to parse WAV buffer: ${e.message}`));
          return;
        }
      }

      const header = inputBuffer.slice(0, 4).toString("hex");
      const isValidWebM = header.startsWith("1a45dfa3");
      if (!isValidWebM) {
        const webmHeader = Buffer.from([
          0x1a,
          0x45,
          0xdf,
          0xa3, // EBML
          0x01,
          0x00,
          0x00,
          0x00,
          0x00,
          0x00,
          0x00,
          0x00, // EBML Version
          0x42,
          0x86,
          0x81,
          0x01, // DocType
          0x77,
          0x65,
          0x62,
          0x6d, // "webm"
          0x42,
          0x87,
          0x81,
          0x02, // DocTypeVersion
          0x42,
          0x85,
          0x81,
          0x02, // DocTypeReadVersion
        ]);
        inputBuffer = Buffer.concat([webmHeader, inputBuffer]);
      }

      const inputStream = new stream.PassThrough();
      inputStream.end(inputBuffer);
      const chunks = [];

      let streamFailedError = null;

      const ff = ffmpeg(inputStream)
        .inputFormat("webm")
        .format("wav")
        .audioChannels(1)
        .audioFrequency(16000)
        .on("start", (cmd) => console.info("ffmpeg start:", cmd))
        .on("stderr", (line) => console.warn("ffmpeg stderr:", line))
        .on("error", (err) => {
          // سجل الخطأ داخلياً لمحاولة إعادة المعالجة من ملف
          streamFailedError = err;
        })
        .pipe()
        .on("data", (chunk) => chunks.push(chunk))
        .on("end", async () => {
          try {
            // إذا فشل الـ stream-based ffmpeg
            if (streamFailedError) {
              // محاولة إعادة المعالجة عبر ملف مؤقت (أحياناً ffmpeg يتعامل أفضل مع ملف)
              try {
                const { execSync } = await import("child_process");
                const tmpDir = os.tmpdir();
                const tmpWebm = path.join(tmpDir, `tmp_in_${Date.now()}.webm`);
                const tmpWav = path.join(tmpDir, `tmp_out_${Date.now()}.wav`);
                fs.writeFileSync(tmpWebm, inputBuffer);

                try {
                  execSync(
                    `ffmpeg -i "${tmpWebm}" -ac 1 -ar 16000 -c:a pcm_s16le "${tmpWav}" -y`,
                    { stdio: "pipe" }
                  );
                } catch (fileErr) {
                  // محاولة إصلاح header ثم إعادة المحاولة
                  try {
                    const data = fs.readFileSync(tmpWebm);
                    const webmHeader = Buffer.from([
                      0x1a,
                      0x45,
                      0xdf,
                      0xa3, // EBML
                      0x01,
                      0x00,
                      0x00,
                      0x00,
                      0x00,
                      0x00,
                      0x00,
                      0x00, // EBML Version
                      0x42,
                      0x86,
                      0x81,
                      0x01, // DocType
                      0x77,
                      0x65,
                      0x62,
                      0x6d, // "webm"
                      0x42,
                      0x87,
                      0x81,
                      0x02, // DocTypeVersion
                      0x42,
                      0x85,
                      0x81,
                      0x02, // DocTypeReadVersion
                    ]);
                    const repairedPath = path.join(
                      tmpDir,
                      `repaired_${Date.now()}.webm`
                    );
                    fs.writeFileSync(
                      repairedPath,
                      Buffer.concat([webmHeader, data])
                    );

                    execSync(
                      `ffmpeg -i "${repairedPath}" -ac 1 -ar 16000 -c:a pcm_s16le "${tmpWav}" -y`,
                      { stdio: "pipe" }
                    );

                    try {
                      fs.unlinkSync(repairedPath);
                    } catch (e) {}
                  } catch (repairErr) {
                    // فشلت جميع محاولات التحويل من ملف، نرمي الخطأ الأصلي
                    try {
                      fs.unlinkSync(tmpWebm);
                    } catch (e) {}
                    return reject(streamFailedError || repairErr);
                  }
                }

                // قراءة الناتج
                const buf = fs.readFileSync(tmpWav);
                try {
                  fs.unlinkSync(tmpWebm);
                } catch (e) {}
                try {
                  fs.unlinkSync(tmpWav);
                } catch (e) {}

                if (!buf || buf.length < 1000) {
                  return reject(new Error("Converted WAV too small or empty"));
                }

                const wav = new WaveFile(buf);
                wav.toBitDepth("32f");
                let samples = wav.getSamples(true);

                if (!(samples instanceof Float32Array)) {
                  samples = Float32Array.from(samples);
                }

                return resolve(samples);
              } catch (e) {
                return reject(e);
              }
            }

            const buf = Buffer.concat(chunks || []);

            if (!buf || buf.length < 1000) {
              return reject(new Error("Converted WAV too small or empty"));
            }

            const wav = new WaveFile(buf);
            wav.toBitDepth("32f");
            let samples = wav.getSamples(true);

            if (!(samples instanceof Float32Array)) {
              samples = Float32Array.from(samples);
            }

            resolve(samples);
          } catch (e) {
            reject(e);
          }
        });
    });
  }
}

export default new LocalTranscriber();
