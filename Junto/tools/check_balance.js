const fs = require("fs");
const path = "client/public/js/modules/calendar/calendar-core.js";
const s = fs.readFileSync(path, "utf8");
let line = 1;
let inS = false,
  inD = false,
  inB = false,
  inLine = false,
  inBlock = false,
  esc = false;
let paren = 0,
  brack = 0,
  brace = 0;
for (let i = 0; i < s.length; i++) {
  const ch = s[i];
  if (ch === "\n") {
    inLine = false;
    line++;
    esc = false;
    continue;
  }
  if (inLine) continue;
  if (inBlock) {
    if (ch === "*" && s[i + 1] === "/") {
      inBlock = false;
      i++;
      continue;
    } else continue;
  }
  if (!inS && !inD && !inB) {
    if (ch === "/" && s[i + 1] == "/") {
      inLine = true;
      i++;
      continue;
    }
    if (ch === "/" && s[i + 1] == "*") {
      inBlock = true;
      i++;
      continue;
    }
  }
  if (esc) {
    esc = false;
    continue;
  }
  if (ch === "\\") {
    esc = true;
    continue;
  }
  if (!inD && !inB && ch === "'") {
    inS = !inS;
    continue;
  }
  if (!inS && !inB && ch === '"') {
    inD = !inD;
    continue;
  }
  if (!inS && !inD && ch === "`") {
    inB = !inB;
    continue;
  }
  if (!inS && !inD && !inB) {
    if (ch === "(") paren++;
    else if (ch === ")") paren--;
    else if (ch === "[") brack++;
    else if (ch === "]") brack--;
    else if (ch === "{") brace++;
    else if (ch === "}") brace--;
  }
  if (line > 1279) break;
}
console.log("line", line, "paren", paren, "brack", brack, "brace", brace);
if (brace < 0) console.log("Brace negative before line", line);
