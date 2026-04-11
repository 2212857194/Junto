import { io as ioClient } from "socket.io-client";
import axios from "axios";

const SERVER = process.env.TEST_SERVER_URL || "http://localhost:3000";
const ROOM = process.argv[2] || "integration-room-1";
const SAMPLE = process.argv[3] || "اختبار الترجمة الآن";

async function run() {
  console.log("Connecting listener...");
  const listener = ioClient(SERVER, { transports: ["websocket"] });
  const speaker = ioClient(SERVER, { transports: ["websocket"] });

  let resolved = false;

  listener.on("connect", () => {
    listener.emit("join-room", { roomId: ROOM, displayName: "Listener" });
    // enable translation to English
    listener.emit("participant:preferences", {
      translationEnabled: true,
      outputLang: "en-US",
    });
  });

  listener.on("transcript:translated", (payload) => {
    console.log(
      "Listener received transcript:translated ->",
      payload.translated_text || payload.translatedText || payload.translated,
    );
    resolved = true;
    cleanup(0);
  });

  listener.on("connect_error", (e) => {
    console.error("listener connect_error", e && e.message);
  });

  speaker.on("connect", async () => {
    speaker.emit("join-room", { roomId: ROOM, displayName: "Speaker" });
    // wait a bit then post transcript
    setTimeout(async () => {
      try {
        await axios.post(
          `${SERVER}/api/transcribe-text`,
          {
            text: SAMPLE,
            lang: "ar",
            outputLang: null,
            roomId: ROOM,
            speaker: "Speaker",
            userId: null,
            socketId: speaker.id,
            isFinal: true,
          },
          { timeout: 10000 },
        );
      } catch (err) {
        console.error("HTTP post failed", err && err.message);
      }
    }, 500);
  });

  speaker.on("connect_error", (e) => {
    console.error("speaker connect_error", e && e.message);
  });

  function cleanup(code) {
    try {
      listener.close();
    } catch (e) {}
    try {
      speaker.close();
    } catch (e) {}
    process.exit(code);
  }

  // fail after 10s
  setTimeout(() => {
    if (!resolved) {
      console.error("Test timed out without receiving translated event");
      cleanup(2);
    }
  }, 10000);
}

run().catch((e) => {
  console.error(e && e.message);
  process.exit(1);
});
