#!/usr/bin/env node
/**
 * Extract landmarks from images using MediaPipe Hands inside a headless browser (Puppeteer).
 * Usage: node server/scripts/extract_landmarks.js --input <dir> --output <file>
 */
import fs from "fs";
import path from "path";
import puppeteer from "puppeteer";

const argv = process.argv.slice(2);
function argVal(name, def = null) {
  const i = argv.indexOf(name);
  if (i === -1) return def;
  return argv[i + 1] || def;
}

const inputDir = argVal(
  "--input",
  path.resolve(process.cwd(), "server/tmp/sign-language")
);
const outFile = argVal(
  "--output",
  path.resolve(process.cwd(), "server/tmp/sign-language-landmarks.jsonl")
);

async function main() {
  if (!fs.existsSync(inputDir)) {
    console.error("Input dir not found:", inputDir);
    process.exit(1);
  }

  // recursively gather image files from inputDir (including subfolders)
  function walkDir(dir) {
    const entries = fs.readdirSync(dir);
    let out = [];
    for (const e of entries) {
      const full = path.join(dir, e);
      try {
        const st = fs.statSync(full);
        if (st.isDirectory()) {
          out = out.concat(walkDir(full));
        } else if (/\.(jpg|jpeg|png)$/i.test(e)) {
          out.push(full);
        }
      } catch (err) {
        continue;
      }
    }
    return out;
  }

  const files = walkDir(inputDir);
  if (!files.length) {
    console.error("No images found in", inputDir);
    process.exit(1);
  }

  const browser = await puppeteer.launch({
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  const page = await browser.newPage();

  // prepare a page that loads MediaPipe Hands via CDN and exposes a processImage function
  const html = `<!doctype html>
  <html>
  <head>
    <meta charset="utf-8" />
    <script src="https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4/hands.js"></script>
  </head>
  <body>
    <canvas id="c" style="display:none"></canvas>
    <img id="img" style="display:none" />
    <script>
      const canvas = document.getElementById('c');
      const ctx = canvas.getContext('2d');
      const img = document.getElementById('img');
      const hands = new Hands({locateFile: function(file) { return 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4/' + file; }});
      hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });

      hands.onResults((results) => {
        const payload = { file: window.__CURRENT_FILE || null, landmarks: null };
        if (results.multiHandLandmarks && results.multiHandLandmarks.length) {
          payload.landmarks = results.multiHandLandmarks[0];
        }
        console.log('MP_RESULT:' + JSON.stringify(payload));
        window.__READY = true;
      });

      window.processImage = async function(dataUrl, fileName) {
        try {
          window.__READY = false;
          window.__CURRENT_FILE = fileName;
          img.src = dataUrl;
          await new Promise((res) => { img.onload = res; img.onerror = res; });
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          await hands.send({image: canvas});
          // wait for onResults to set __READY
          await new Promise((res) => {
            const t = setInterval(() => { if (window.__READY) { clearInterval(t); res(); } }, 20);
            setTimeout(() => { clearInterval(t); res(); }, 2000);
          });
        } catch (e) {
          console.error('MP_ERR:' + fileName + ':' + (e && e.message));
        }
      }
    </script>
  </body>
  </html>`;

  await page.setContent(html, { waitUntil: "load" });

  const outStream = fs.createWriteStream(outFile, { flags: "a" });

  page.on("console", (msg) => {
    try {
      const txt = msg.text();
      if (txt && txt.startsWith("MP_RESULT:")) {
        outStream.write(txt.replace("MP_RESULT:", "") + "\n");
        process.stdout.write(".");
      } else if (txt && txt.startsWith("MP_ERR:")) {
        console.error("\nError processing:", txt);
      } else {
        // ignore other logs
      }
    } catch (e) {}
  });

  for (const full of files) {
    const rel = path.relative(inputDir, full).replace(/\\/g, "/");
    const data = fs.readFileSync(full).toString("base64");
    const mime = full.match(/\.png$/i) ? "image/png" : "image/jpeg";
    const dataUrl = `data:${mime};base64,${data}`;
    await page.evaluate(
      async (d, fn) => {
        await window.processImage(d, fn);
      },
      dataUrl,
      rel
    );
  }

  outStream.end();
  await browser.close();
  console.log("\nDone. Landmarks written to", outFile);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
