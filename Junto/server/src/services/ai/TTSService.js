import tebiStorageService from "../tebiStorageService.js";
import fetch from "node-fetch";

class TTSService {
  constructor() {}

  // Uses Google Cloud Text-to-Speech REST endpoint. Requires process.env.GOOGLE_API_KEY.
  // Returns a public URL to uploaded audio or null on failure.
  async synthesizeToUrl(text, lang = "ar", opts = {}) {
    try {
      const apiKey = process.env.GOOGLE_API_KEY;
      if (!apiKey) {
        console.warn(
          "TTSService: GOOGLE_API_KEY not set; skipping server-side TTS."
        );
        return null;
      }

      const voice =
        opts.voice ||
        (lang && lang.startsWith("ar")
          ? "ar-XA-Standard-A"
          : "en-US-Standard-B");
      const languageCode =
        opts.languageCode ||
        (lang && lang.split("-")[0] ? `${lang.split("-")[0]}-XA` : "en-US");

      const body = {
        input: { text: String(text) },
        voice: { languageCode: languageCode, name: voice },
        audioConfig: { audioEncoding: "MP3" },
      };

      const res = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        console.error("TTSService: Google TTS failed:", res.status, txt);
        return null;
      }

      const data = await res.json();
      if (!data?.audioContent) return null;

      const buffer = Buffer.from(data.audioContent, "base64");
      const url = await tebiStorageService.uploadFileFromData({
        buffer,
        name: `tts_${Date.now()}.mp3`,
        type: "audio/mpeg",
        folder: "tts",
      });

      return url;
    } catch (error) {
      console.error(
        "TTSService.synthesizeToUrl error:",
        error?.message || error
      );
      return null;
    }
  }
}

export default new TTSService();
