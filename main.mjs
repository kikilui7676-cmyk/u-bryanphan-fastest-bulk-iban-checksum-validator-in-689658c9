import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

// Symbol value table: digit -> 0..9 (one decimal digit), letter -> 10..35
// (two decimal digits). -1 marks bytes that can never appear in an IBAN.
const VAL = new Int16Array(256).fill(-1);
for (let d = 0; d <= 9; d++) VAL[48 + d] = d;
for (let i = 0; i < 26; i++) VAL[65 + i] = 10 + i;

// Precomputed mod-97 transitions: TRANS[rem * 36 + symbol] is the remainder
// after appending that symbol's decimal digits, so the hot loop needs no
// multiply or modulo at all.
const TRANS = new Uint8Array(97 * 36);
for (let rem = 0; rem < 97; rem++) {
  for (let s = 0; s < 36; s++) {
    TRANS[rem * 36 + s] = s < 10 ? (rem * 10 + s) % 97 : (rem * 100 + s) % 97;
  }
}

const XX_INVALID = Buffer.from("XX INVALID\n");
const SPACE_VALID = Buffer.from(" VALID\n");
const SPACE_INVALID = Buffer.from(" INVALID\n");

// Single pass over the raw bytes: spaces are dropped, a-z is uppercased in
// place into a 34-byte scratch (anything longer is invalid anyway, only the
// stripped length and the first two bytes still matter). No per-line strings,
// no regex, no BigInt: mod-97 is folded incrementally, rem stays below 97.
function processBuffer(data) {
  const val = VAL;
  const trans = TRANS;
  const len = data.length;
  // Output is at most 11 bytes per line and lines average far longer than
  // that in bulk input, so half the input size is a safe starting capacity;
  // emit() doubles it if a file of tiny lines ever needs more.
  let cap = (len >> 1) + 64;
  if (cap < 65536) cap = 65536;
  let out = Buffer.allocUnsafe(cap);
  let o = 0;
  const scratch = new Uint8Array(34);
  let n = 0; // stripped length of the current line

  function emit() {
    if (o + 11 > cap) {
      const bigger = Buffer.allocUnsafe(cap * 2);
      out.copy(bigger, 0, 0, o);
      out = bigger;
      cap *= 2;
    }
    const a = scratch[0];
    const b = scratch[1];
    if (n < 2 || a < 65 || a > 90 || b < 65 || b > 90) {
      out.set(XX_INVALID, o);
      o += 11;
    } else {
      let valid = false;
      if (n >= 15 && n <= 34 &&
          scratch[2] >= 48 && scratch[2] <= 57 &&
          scratch[3] >= 48 && scratch[3] <= 57) {
        let rem = 0;
        let ok = true;
        for (let i = 4; i < n; i++) {
          const v = val[scratch[i]];
          if (v < 0) { ok = false; break; }
          rem = trans[rem * 36 + v];
        }
        if (ok) {
          for (let i = 0; i < 4; i++) rem = trans[rem * 36 + val[scratch[i]]];
          valid = rem === 1;
        }
      }
      out[o] = a;
      out[o + 1] = b;
      if (valid) { out.set(SPACE_VALID, o + 2); o += 9; }
      else { out.set(SPACE_INVALID, o + 2); o += 11; }
    }
    n = 0;
  }

  for (let i = 0; i < len; i++) {
    let c = data[i];
    if (c > 32) {                                 // ordinary content byte
      if (c >= 97 && c <= 122) c -= 32;           // uppercase a-z
      if (n < 34) scratch[n] = c;
      n++;
    } else if (c === 10) {                        // \n ends the line
      emit();
    } else if (c === 32) {                        // strip spaces
      continue;
    } else if (c === 13 && (i + 1 === len || data[i + 1] === 10)) {
      continue;                                   // CRLF / trailing CR
    } else {                                      // tab and other controls
      if (n < 34) scratch[n] = c;
      n++;
    }
  }
  if (len > 0 && data[len - 1] !== 10) emit();    // final line, no newline
  return out.subarray(0, o);
}

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
let files = [];
try {
  files = readdirSync(inputDir).filter((f) => f.endsWith(".in")).sort();
} catch {
  files = []; // no input directory: fall through to stdin
}
if (files.length > 0) {
  for (const f of files) {
    const result = processBuffer(readFileSync(inputDir + "/" + f));
    try {
      writeFileSync(outputDir + "/" + f.slice(0, -3) + ".out", result);
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
      mkdirSync(outputDir, { recursive: true });
      writeFileSync(outputDir + "/" + f.slice(0, -3) + ".out", result);
    }
  }
} else {
  const chunks = [];
  process.stdin.on("data", (c) => chunks.push(c));
  process.stdin.on("end", () => {
    process.stdout.write(processBuffer(Buffer.concat(chunks)));
  });
}
