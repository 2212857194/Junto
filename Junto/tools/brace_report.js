const fs = require("fs");
const path = "client/public/js/modules/calendar/calendar-core.js";
const s = fs.readFileSync(path, "utf8");
const lines = s.split("\n");
let inS = false,
  inD = false,
  inB = false,
  inLine = false,
  inBlock = false,
  esc = false;
let paren = 0,
  brack = 0,
  brace = 0;
for (let li = 0; li < lines.length; li++) {
  const line = lines[li];
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inLine) continue;
    if (inBlock) {
      if (ch === "*" && line[i + 1] === "/") {
        inBlock = false;
        i++;
        continue;
      } else continue;
    }
    if (!inS && !inD && !inB) {
      if (ch === "/" && line[i + 1] == "/") {
        inLine = true;
        i++;
        continue;
      }
      if (ch === "/" && line[i + 1] == "*") {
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
  }
  // reset line comment flag
  inLine = false;
  if (li < 1300 && brace > 0) {
    console.log(
      "line",
      li + 1,
      "brace=",
      brace,
      "content=",
      line.trim().slice(0, 200),
    );
  }
}
console.log("FINAL brace=", brace);
