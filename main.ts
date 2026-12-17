import * as fs from "node:fs";

// Bulk IBAN validator.
// Input : every <id>.in file in MAKEFUN_INPUT_DIR (default /input),
//         one IBAN candidate per line.
// Output: <id>.out in MAKEFUN_OUTPUT_DIR (default /output),
//         "<CC> VALID" or "<CC> INVALID" per line ("XX INVALID" when the
//         candidate does not start with two ASCII letters).
// With no .in files present, candidates are read from stdin to stdout.
//
// A candidate is valid iff, after removing spaces and upper-casing, it is
// 15..34 chars, matches /^[A-Z]{2}\d{2}[A-Z0-9]+$/, and the rearranged
// (first four chars moved to the end, A-Z mapped to 10-35) integer is
// congruent to 1 mod 97. The mod-97 is folded incrementally over the raw
// bytes, so no BigInt and almost no per-line allocation is needed.

function isValid(codes, len) {
  if (len < 15 || len > 34) return false;
  // Pattern: positions 0-1 letters, 2-3 digits, 4+ alphanumeric.
  for (let i = 0; i < len; i++) {
    const c = codes[i];
    const letter = c >= 65 && c <= 90;
    const digit = c >= 48 && c <= 57;
    if (i < 2 ? !letter : i < 4 ? !digit : !(letter || digit)) return false;
  }
  // Rearranged order: codes[4..len) followed by codes[0..4), folded as two
  // straight passes so the inner loop needs no index arithmetic. Letters
  // contribute their two-digit value (A=10 .. Z=35) in a single step.
  let rem = 0;
  for (let i = 4; i < len; i++) {
    const c = codes[i];
    rem = c >= 65 ? (rem * 100 + (c - 55)) % 97 : (rem * 10 + (c - 48)) % 97;
  }
  for (let i = 0; i < 4; i++) {
    const c = codes[i];
    rem = c >= 65 ? (rem * 100 + (c - 55)) % 97 : (rem * 10 + (c - 48)) % 97;
  }
  return rem === 1;
}

function processBuffer(buf) {
  // One output line is at most 11 bytes ("CC INVALID\n") and a real IBAN
  // line is longer than that, so the input size is a good first capacity;
  // the buffer only grows for inputs full of tiny invalid lines.
  let out = Buffer.allocUnsafe(Math.max(64, buf.length));
  let pos = 0;
  const codes = new Uint8Array(34);
  let len = 0; // normalized length of the current candidate (may exceed 34)

  const finishLine = () => {
    if (pos + 11 > out.length) {
      const bigger = Buffer.allocUnsafe(out.length * 2);
      out.copy(bigger);
      out = bigger;
    }
    if (len < 2 || codes[0] < 65 || codes[0] > 90 || codes[1] < 65 || codes[1] > 90) {
      out[pos++] = 88; out[pos++] = 88; // "XX"
      out[pos++] = 32; out[pos++] = 73; out[pos++] = 78; out[pos++] = 86;
      out[pos++] = 65; out[pos++] = 76; out[pos++] = 73; out[pos++] = 68;
      out[pos++] = 10;
    } else if (isValid(codes, len)) {
      out[pos++] = codes[0]; out[pos++] = codes[1];
      out[pos++] = 32; out[pos++] = 86; out[pos++] = 65; out[pos++] = 76;
      out[pos++] = 73; out[pos++] = 68;
      out[pos++] = 10;
    } else {
      out[pos++] = codes[0]; out[pos++] = codes[1];
      out[pos++] = 32; out[pos++] = 73; out[pos++] = 78; out[pos++] = 86;
      out[pos++] = 65; out[pos++] = 76; out[pos++] = 73; out[pos++] = 68;
      out[pos++] = 10;
    }
    len = 0;
  };

  for (let i = 0; i < buf.length; i++) {
    let c = buf[i];
    if (c === 10) { // '\n'
      finishLine();
      continue;
    }
    if (c === 32 || c === 13) continue; // space, or '\r' of a CRLF ending
    if (c >= 97 && c <= 122) c -= 32; // upper-case
    if (len < 34) codes[len] = c;
    len++;
  }
  // A final line without a trailing newline is still a candidate; a
  // trailing newline does not create an extra empty one.
  if (buf.length > 0 && buf[buf.length - 1] !== 10) finishLine();

  return out.subarray(0, pos);
}

function main() {
  const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

  let names = [];
  try {
    names = fs
      .readdirSync(inputDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".in"))
      .map((entry) => entry.name)
      .sort();
  } catch {
    names = [];
  }

  if (names.length === 0) {
    process.stdout.write(processBuffer(fs.readFileSync(0)));
    return;
  }

  fs.mkdirSync(outputDir, { recursive: true });
  for (const name of names) {
    const data = fs.readFileSync(inputDir + "/" + name);
    const target = outputDir + "/" + name.slice(0, -3) + ".out";
    fs.writeFileSync(target, processBuffer(data));
  }
}

main();
