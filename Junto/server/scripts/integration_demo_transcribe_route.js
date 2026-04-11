import "dotenv/config";
import express from "express";
import fetch from "node-fetch";
import transcribeRouter from "../src/routes/api/transcribe.js";
import initializeSocketIO from "../src/sockets/index.js";
import { io as ClientIO } from "socket.io-client";
import MeetingTranscriptsRepository from "../src/infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import MeetingTranslationsRepository from "../src/infra/drizzle/repositories/MeetingTranslationsRepository.js";

// Stub DB repo methods to avoid DB dependency
MeetingTranscriptsRepository.create = async (data) => {
  console.log(
    "[stub] MeetingTranscriptsRepository.create called with:",
    JSON.stringify(data, null, 2),
  );
  return { transcript_id: "stub-tx-" + Date.now(), ...data };
};
MeetingTranslationsRepository.create = async (data) => {
  console.log(
    "[stub] MeetingTranslationsRepository.create called with:",
    JSON.stringify(data, null, 2),
  );
  return { translation_id: "stub-tr-" + Date.now(), ...data };
};

async function run() {
  const app = express();
  app.use(express.json());
  app.use("/api", transcribeRouter);

  const server = app.listen(0, async () => {
    const port = server.address().port;
    const base = `http://localhost:${port}`;
    console.log("Test server listening on", base);

    // Initialize Socket.IO on this test server so route emits work
    try {
      initializeSocketIO(server);
    } catch (e) {
      console.warn(
        "Failed to initialize Socket.IO on test server:",
        e && e.message,
      );
    }

    // Connect a client to receive private emits
    let client = null;
    try {
      client = ClientIO(base, { transports: ["websocket"] });
      await new Promise((resolve, reject) => {
        client.on("connect", () => {
          console.log("[client] connected with id", client.id);
          resolve();
        });
        client.on("connect_error", (err) => reject(err));
        setTimeout(() => reject(new Error("socket connect timeout")), 5000);
      });

      client.on("transcript:created", (payload) => {
        console.log("[client] transcript:created", payload);
      });
      client.on("transcript:translated", (payload) => {
        console.log("[client] transcript:translated", payload);
      });
    } catch (err) {
      console.warn("Socket client failed to connect:", err && err.message);
    }

    // 1) Private transcription + translation request
    const body1 = {
      text: "مرحبا، سأشارك النقاط المهمة لاحقاً",
      lang: "ar",
      outputLang: "en",
      roomId: "test-room-private",
      speaker: "TestUser",
      userId: "00000000-0000-4000-8000-000000000001",
      isFinal: true,
      socketId: "test-socket-1",
      private: true,
    };

    // ensure private request uses the connected socket client's id when available
    if (client && client.id) body1.socketId = client.id;
    console.log("\n=== Sending private transcription request ===");
    try {
      const r1 = await fetch(base + "/transcribe-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body1),
      });
      let j1 = null;
      try {
        j1 = await r1.json();
      } catch (parseErr) {
        const text = await r1.text().catch(() => null);
        console.warn("Private response was not JSON, raw text:", text);
        j1 = text;
      }
      console.log("Private response:", j1);
    } catch (err) {
      console.error("Private request failed:", err);
    }

    // 2) Public transcription (no private flag)
    const body2 = {
      text: "هذا للاختبار العام للغرفة",
      lang: "ar",
      outputLang: null,
      roomId: "test-room-public",
      speaker: "PublicUser",
      userId: null,
      isFinal: true,
    };

    console.log("\n=== Sending public transcription request ===");
    try {
      const r2 = await fetch(base + "/transcribe-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body2),
      });
      let j2 = null;
      try {
        j2 = await r2.json();
      } catch (parseErr) {
        const text = await r2.text().catch(() => null);
        console.warn("Public response was not JSON, raw text:", text);
        j2 = text;
      }
      console.log("Public response:", j2);
    } catch (err) {
      console.error("Public request failed:", err);
    }

    // close server
    server.close();
  });
}

run().catch((e) => {
  console.error("Integration demo failed:", e);
  process.exit(1);
});
