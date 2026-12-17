#!/usr/bin/env python3
import os
import sys

# Symbol value table: digit -> 0..9 (one decimal digit), letter -> 10..35
# (two decimal digits). -1 marks bytes that can never appear in an IBAN.
VAL = [-1] * 256
for _d in range(10):
    VAL[48 + _d] = _d
for _i in range(26):
    VAL[65 + _i] = 10 + _i

# Precomputed mod-97 transitions: TRANS[rem * 36 + symbol] is the remainder
# after appending that symbol's decimal digits.
TRANS = [
    (rem * 10 + s) % 97 if s < 10 else (rem * 100 + s) % 97
    for rem in range(97)
    for s in range(36)
]


def classify(raw: bytes) -> bytes:
    # bytes.upper() only touches ASCII a-z, so non-ASCII bytes stay non-ASCII
    # and correctly fail the leading-letter / pattern checks below.
    s = raw.replace(b" ", b"").upper()
    if len(s) < 2 or not (65 <= s[0] <= 90 and 65 <= s[1] <= 90):
        return b"XX INVALID"
    cc = s[:2]
    if not 15 <= len(s) <= 34:
        return cc + b" INVALID"
    if not (48 <= s[2] <= 57 and 48 <= s[3] <= 57):
        return cc + b" INVALID"
    # Mod-97 folded incrementally over the rearranged IBAN (first four
    # characters moved to the end); no big integers needed.
    val = VAL
    trans = TRANS
    rem = 0
    for code in s[4:]:
        v = val[code]
        if v < 0:
            return cc + b" INVALID"
        rem = trans[rem * 36 + v]
    for code in s[:4]:
        rem = trans[rem * 36 + val[code]]
    return cc + (b" VALID" if rem == 1 else b" INVALID")


def process(data: bytes) -> bytes:
    if not data:
        return b""
    lines = data.split(b"\n")
    if data.endswith(b"\n"):
        lines.pop()
    out = []
    for line in lines:
        if line.endswith(b"\r"):
            line = line[:-1]
        out.append(classify(line))
    return b"\n".join(out) + b"\n"


def main() -> None:
    input_dir = os.environ.get("MAKEFUN_INPUT_DIR") or "/input"
    output_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
    files = []
    if os.path.isdir(input_dir):
        files = sorted(f for f in os.listdir(input_dir) if f.endswith(".in"))
    if files:
        os.makedirs(output_dir, exist_ok=True)
        for name in files:
            with open(os.path.join(input_dir, name), "rb") as fh:
                data = fh.read()
            with open(os.path.join(output_dir, name[:-3] + ".out"), "wb") as fh:
                fh.write(process(data))
    else:
        sys.stdout.buffer.write(process(sys.stdin.buffer.read()))


if __name__ == "__main__":
    main()
