#!/usr/bin/env node
/**
 * Read landmarks JSONL and build per-label centroids (normalized)
 * Output: server/data/sign_centroids.json
 */
import fs from "fs";
import path from "path";

const src =
  process.argv[2] ||
  path.resolve(process.cwd(), "server/tmp/sign-language-landmarks.jsonl");
const out =
  process.argv[3] ||
  path.resolve(process.cwd(), "server/data/sign_centroids.json");

function flatten(landmarks) {
  if (!landmarks || !landmarks.length) return [];
  return landmarks.flatMap((p) => [
    Number(p.x || 0),
    Number(p.y || 0),
    Number(p.z || 0),
  ]);
}

function normalizeByWrist(landmarks) {
  if (!landmarks || !landmarks.length) return [];
  const wrist = landmarks[0] || { x: 0, y: 0, z: 0 };
  const translated = landmarks.map((p) => ({
    x: p.x - wrist.x,
    y: p.y - wrist.y,
    z: (p.z || 0) - (wrist.z || 0),
  }));
  let maxd = 1e-6;
  for (const p of translated) {
    const d = Math.hypot(p.x, p.y, p.z);
    if (d > maxd) maxd = d;
  }
  const scaled = translated.map((p) => ({
    x: p.x / maxd,
    y: p.y / maxd,
    z: p.z / maxd,
  }));
  return flatten(scaled);
}

function addVec(a, b) {
  if (a.length === 0) return b.slice();
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    a[i] = (a[i] || 0) + (b[i] || 0);
  }
  return a;
}

async function main() {
  if (!fs.existsSync(src)) {
    console.error("source not found", src);
    process.exit(1);
  }
  const lines = fs.readFileSync(src, "utf8").split("\n").filter(Boolean);
  const stats = {};
  for (const l of lines) {
    try {
      const obj = JSON.parse(l);
      // infer label from path: prefer first directory segment, fallback to filename token
      let label = null;
      if (obj.file) {
        const rel = obj.file.replace(/\\/g, "/");
        const dir = rel.includes("/") ? rel.split("/")[0] : null;
        if (dir && dir !== ".") label = dir;
        else {
          const parts = rel.split(/[._\-\/]/);
          label = parts[0] || null;
        }
      }
      if (!label) continue;
      const landmarks = obj.landmarks || null;
      if (!landmarks) continue;
      const vec = normalizeByWrist(landmarks);
      if (!stats[label]) stats[label] = { sum: [], count: 0 };
      stats[label].sum = addVec(stats[label].sum, vec);
      stats[label].count += 1;
    } catch (e) {
      continue;
    }
  }
  const centroids = {};
  for (const [label, v] of Object.entries(stats)) {
    const avg = v.sum.map((x) => x / v.count);
    centroids[label] = { centroid: avg, count: v.count };
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(centroids, null, 2));
  console.log(
    "Wrote centroids to",
    out,
    "labels:",
    Object.keys(centroids).length
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
