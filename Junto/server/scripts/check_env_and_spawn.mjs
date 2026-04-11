import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PY = process.env.PYTHON_EXECUTABLE || process.env.PYTHON_PATH || "python";

async function runCmd(args, opts = {}) {
  return new Promise((resolve) => {
    const p = spawn(PY, args, opts);
    let out = "";
    let err = "";
    p.stdout.setEncoding("utf8");
    p.stdout.on("data", (c) => (out += c));
    p.stderr.setEncoding("utf8");
    p.stderr.on("data", (c) => (err += c));
    p.on("close", () => resolve({ out: out.trim(), err: err.trim() }));
    p.on("error", (e) => resolve({ out: "", err: String(e) }));
  });
}

(async () => {
  console.log("Spawning python -c to show small env snapshot");
  const code =
    "import os,json;print(json.dumps({k:os.environ.get(k) for k in ['PYTHONIOENCODING','PYTHONUTF8','LANG','LC_ALL','LC_CTYPE']}))";
  const r1 = await runCmd(["-c", code]);
  console.log("PY env via spawn:", r1.out, "\nERR:", r1.err);

  console.log("\nNow spawning translate_cli.py (same cwd)");
  const CLI = path.resolve(__dirname, "../../libretranslate/translate_cli.py");
  const r2 = await runCmd(["-u", CLI]);
  console.log("CLI out:", r2.out.slice(0, 200));
  if (r2.err) console.log("CLI stderr:", r2.err);
})();
