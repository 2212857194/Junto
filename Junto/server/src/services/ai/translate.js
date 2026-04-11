import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve CLI path relative to this file
const PYTHON_CLI = path.resolve(
  __dirname,
  "../../../../libretranslate/translate_cli.py",
);
const PYTHON_EXEC =
  process.env.PYTHON_EXECUTABLE || process.env.PYTHON_PATH || "python";

async function translateText(text, source = null, target = null) {
  if (typeof text !== "string" || text.length === 0) return text;

  return new Promise((resolve) => {
    try {
      // ensure child uses UTF-8 I/O and runs in the libretranslate folder
      const childEnv = Object.assign({}, process.env, {
        PYTHONIOENCODING: "utf-8",
        PYTHONUTF8: "1",
        LANG: process.env.LANG || "en_US.UTF-8",
      });
      const child = spawn(PYTHON_EXEC, ["-u", PYTHON_CLI], {
        stdio: ["pipe", "pipe", "pipe"],
        env: childEnv,
        cwd: path.resolve(__dirname, "../../../../libretranslate"),
      });

      let stdout = "";
      let stderr = "";

      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk) => (stdout += chunk));
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk) => (stderr += chunk));

      child.on("error", () => {
        // On any spawn error, return original text
        resolve(text);
      });

      child.on("close", () => {
        try {
          if (!stdout) return resolve(text);
          // sanitize stdout: trim and extract JSON object if extra bytes present
          let s = stdout.trim();
          const first = s.indexOf("{");
          const last = s.lastIndexOf("}");
          if (first !== -1 && last !== -1 && last >= first) {
            s = s.substring(first, last + 1);
          }
          const parsed = JSON.parse(s);
          const val =
            parsed &&
            (parsed.translated_text ||
              parsed.translatedText ||
              parsed.translated);
          if (val && typeof val === "string") return resolve(val);
          return resolve(text);
        } catch (e) {
          return resolve(text);
        }
      });

      // Send input and close stdin
      const payload = JSON.stringify({ text, source, target });
      child.stdin.write(payload);
      child.stdin.end();
    } catch (e) {
      // Any unexpected exception returns original text
      resolve(text);
    }
  });
}

export default translateText;
