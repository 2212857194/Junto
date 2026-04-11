const fs = require("fs");
const s = fs.readFileSync(
  "d:\\Junto-project\\Junto\\server\\src\\sockets\\meetingHandlers.js",
  "utf8"
);
const counts = {
  "{": (s.match(/\{/g) || []).length,
  "}": (s.match(/\}/g) || []).length,
  "(": (s.match(/\(/g) || []).length,
  ")": (s.match(/\)/g) || []).length,
  "`": (s.match(/`/g) || []).length,
};
console.log(counts);
let stack = [];
for (let i = 0; i < s.length; i++) {
  if (s[i] === "{") stack.push(i);
  else if (s[i] === "}") {
    if (stack.length) stack.pop();
    else {
      console.log("Unmatched } at", i);
      break;
    }
  }
}
if (stack.length) console.log("Unmatched { left, first at", stack[0]);
else console.log("Braces balanced");
let pstack = [];
for (let i = 0; i < s.length; i++) {
  if (s[i] === "(") pstack.push(i);
  else if (s[i] === ")") {
    if (pstack.length) pstack.pop();
    else {
      console.log("Unmatched ) at", i);
      break;
    }
  }
}
if (pstack.length) console.log("Paren unmatched, first at", pstack[0]);
else console.log("Parens balanced");
