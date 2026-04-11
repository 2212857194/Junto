#!/usr/bin/env node
import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import axios from "axios";
import { io as ioClient } from "socket.io-client";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_URL = process.env.TEST_SERVER_URL || "http://localhost:3000";
const PY = process.env.PYTHON_EXECUTABLE || process.env.PYTHON_PATH || "python";
const CLI_PATH = path.resolve(
  __dirname,
  "../../libretranslate/translate_cli.py",
);

function runPythonCmd(args, input = null, timeout = 10000) {
  return new Promise((resolve) => {
    // ensure we run the CLI in the libretranslate folder with UTF-8 I/O
    const spawnArgs = Array.from(args || []);
    const spawnOpts = {};
    // if the target is the CLI path, ensure -u and proper cwd/env
    if (spawnArgs.length && spawnArgs[0] === CLI_PATH) {
      // invoke as: python -u <cli>
      spawnArgs.unshift("-u");
      spawnArgs.unshift(CLI_PATH);
      // we will pass CLI path as arg[0] below via PY; adjust: we want ['-u', CLI_PATH]
      // but to be safe, reset spawnArgs to ['-u', CLI_PATH]
      spawnArgs.length = 0;
      spawnArgs.push("-u");
      spawnArgs.push(CLI_PATH);
      spawnOpts.cwd = path.resolve(__dirname, "../../libretranslate");
      spawnOpts.env = Object.assign({}, process.env, {
        PYTHONIOENCODING: "utf-8",
        PYTHONUTF8: "1",
        LANG: process.env.LANG || "en_US.UTF-8",
      });
    }
    const p = spawn(PY, spawnArgs, spawnOpts);
    let out = "";
    let err = "";
    p.stdout.setEncoding("utf8");
    p.stdout.on("data", (c) => (out += c));
    p.stderr.setEncoding("utf8");
    p.stderr.on("data", (c) => (err += c));
    p.on("error", (e) =>
      resolve({ ok: false, err: e.message || String(e), out }),
    );
    p.on("close", () =>
      resolve({ ok: true, out: out.trim(), err: err.trim() }),
    );
    if (input) {
      try {
        p.stdin.write(input);
      } catch (e) {}
      p.stdin.end();
    }
    setTimeout(() => {
      try {
        p.kill();
      } catch (e) {}
      resolve({ ok: false, out, err: err + "\ntimeout" });
    }, timeout);
  });
}

async function testCliTranslation(text, source = "ar", target = "en") {
  console.log("\n==> Running Python CLI translation test");
  const payload = JSON.stringify({ text, source, target });
  const res = await runPythonCmd([CLI_PATH], payload, 15000);
  console.log("CLI stdout:", res.out);
  if (res.err) console.log("CLI stderr:", res.err);
  try {
    const j = JSON.parse(res.out);
    console.log("Parsed CLI JSON keys:", Object.keys(j));
    console.log(
      "Translated text:",
      j.translated_text || j.translated || j.translatedText || null,
    );
  } catch (e) {
    console.log("Failed to parse CLI output as JSON");
  }
}

async function listInstalledArgosLanguages() {
  console.log("\n==> Listing installed Argos Translate languages via Python");
  const code = `import argostranslate.translate as at; print([(l.code, [t.to_language.code for t in l.translations]) for l in at.get_installed_languages()])`;
  const res = await runPythonCmd(["-c", code], null, 10000);
  console.log("stdout:", res.out);
  if (res.err) console.log("stderr:", res.err);
}

async function simulateSockets(roomId, textToSend) {
  console.log("\n==> Simulating sockets (speaker + listener)");
  return new Promise((resolve) => {
    const speaker = ioClient(SERVER_URL, { transports: ["websocket"] });
    const listener = ioClient(SERVER_URL, { transports: ["websocket"] });

    const cleanup = () => {
      try {
        speaker.close();
        listener.close();
      } catch (e) {}
    };

    let translatedReceived = false;
    listener.on("connect", () => {
      console.log("[listener] connected", listener.id);
      listener.emit("join-room", { roomId, displayName: "ListenerTester" });
      // request translations
      listener.emit("participant:preferences", {
        translationEnabled: true,
        outputLang: "en-US",
      });
      listener.on("transcript:translated", (p) => {
        console.log("[listener] transcript:translated EVENT", p);
        translatedReceived = true;
      });
      listener.on("connect_error", (err) =>
        console.log("[listener] connect_error", err && err.message),
      );
      listener.on("connect_timeout", (t) =>
        console.log("[listener] connect_timeout", t),
      );
      listener.on("error", (e) =>
        console.log("[listener] error", e && e.message),
      );
    });

    speaker.on("connect", async () => {
      console.log("[speaker] connected", speaker.id);
      speaker.emit("join-room", { roomId, displayName: "SpeakerTester" });

      // wait a moment then POST to /api/transcribe-text with socketId
      setTimeout(async () => {
        try {
          const payload = {
            text: textToSend,
            lang: "ar",
            outputLang: null,
            roomId,
            speaker: "SpeakerTester",
            userId: null,
            socketId: speaker.id,
            isFinal: true,
          };
          console.log("[tester] POSTing transcript via HTTP to server");
          await axios.post(`${SERVER_URL}/api/transcribe-text`, payload, {
            timeout: 15000,
          });
        } catch (err) {
          console.log("[tester] HTTP error", err && err.message);
        }
      }, 800);
    });
    speaker.on("connect_error", (err) =>
      console.log("[speaker] connect_error", err && err.message),
    );
    speaker.on("connect_timeout", (t) =>
      console.log("[speaker] connect_timeout", t),
    );
    speaker.on("error", (e) => console.log("[speaker] error", e && e.message));

    // wait up to 10s for translated event
    setTimeout(() => {
      cleanup();
      resolve({ translatedReceived });
    }, 10000);
  });
}

async function main() {
  const roomId = process.argv[2] || "test-room-123";
  const sample = process.argv[3] || "اختبار الترجمة الآن";

  console.log("Server URL:", SERVER_URL);
  console.log("Python executable:", PY);
  console.log("CLI path:", CLI_PATH);

  await listInstalledArgosLanguages();
  await testCliTranslation(sample, "ar", "en");

  console.log(
    "\nNow simulating sockets to verify real-time delivery.\nNote: ensure server is running and accessible at the Server URL.",
  );
  const result = await simulateSockets(roomId, sample);
  console.log("\nSimulation result:", result);
  console.log(
    "\nIf no translated event was received, check server logs and CLI manual test output above.",
  );
}

main().catch((e) => {
  console.error("Fatal test error", e);
  process.exit(1);
});
