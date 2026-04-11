import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CLI = path.resolve(__dirname, "../../libretranslate/translate_cli.py");
const PY = process.env.PYTHON_EXECUTABLE || process.env.PYTHON_PATH || "python";

function run(payload) {
  return new Promise((resolve) => {
    const child = spawn(PY, ["-u", CLI], {
      stdio: ["pipe", "pipe", "pipe"],
      cwd: path.resolve(__dirname, "../../libretranslate"),
    });
    let bufs = [];
    let err = "";
    child.stdout.on("data", (c) => bufs.push(c));
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (c) => (err += c));
    child.on("close", () => {
      const outbuf = Buffer.concat(bufs);
      resolve({ outbuf, err });
    });
    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

(async () => {
  const payload = { text: "اختبار", source: "ar", target: "en" };
  const res = await run(payload);
  console.log("STDOUT bytes length:", res.outbuf.length);
  console.log("STDOUT raw repr:", res.outbuf.toString("hex"));
  // print first 120 byte values
  const arr = Array.from(res.outbuf.slice(0, 120));
  console.log("first bytes:", arr);
  try {
    console.log("as utf8:", res.outbuf.toString("utf8"));
  } catch (e) {
    console.log("utf8 decode failed", e && e.message);
  }
  if (res.err) console.log("STDERR:", res.err);
})();
