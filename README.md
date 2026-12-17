# Fastest bulk IBAN checksum validator

[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/kikilui7676-cmyk/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/kikilui7676-cmyk/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Reads candidate IBANs, one per line, and writes `<CC> VALID` or
`<CC> INVALID` per line (`XX INVALID` when the line has fewer than two
leading ASCII letters after spaces are stripped and the line is
uppercased). An IBAN is valid iff its stripped length is 15..34, it
matches `^[A-Z]{2}\d{2}[A-Z0-9]+$`, and the rearranged number
(first four characters moved to the end, A-Z mapped to 10-35) is
congruent to 1 mod 97.

## Usage

- File mode: every `/input/<id>.in` is validated into `/output/<id>.out`.
  `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override those directories.
- If no `.in` file exists, input is read from stdin and results go to
  stdout.

`main.mjs` (Node) is the entrypoint; `main.py` is an equivalent Python
implementation with identical behaviour.

## How it works

The Node solver makes a single pass over the raw input bytes. Spaces are
dropped and `a-z` is uppercased into a fixed 34-byte scratch buffer
(anything longer is invalid anyway; only the stripped length and the
first two bytes still matter). There are no per-line strings, no regex,
and no big integers: mod-97 is folded through a precomputed transition
table `TRANS[rem * 36 + symbol]`, so the hot loop contains no multiply
or modulo. Output is written into a growable buffer as fixed byte
strings. A trailing CR (CRLF files) is treated as part of the line
terminator; an interior blank line yields `XX INVALID`; a final line
without a newline is still processed; empty input yields empty output.
Only the space character is stripped, per the brief — tabs or other
characters make the candidate invalid.

## Verification

- Differential fuzz against an independent reference implementation
  (regex + full-integer mod-97): 2,823 cases — real IBANs from 14
  countries, constructed valid IBANs at lengths 15 and 34, one-character
  mutations, boundary lengths 14/15/34/35, spaces in arbitrary positions,
  lowercase, tabs, punctuation, non-ASCII bytes (including characters
  whose Unicode uppercase would become ASCII), random byte soup, blank
  lines, CRLF, and missing final newline. `main.mjs` and `main.py` both
  match the reference on every case.
- Double runs of both entrypoints are byte-identical (same SHA-256).
- Benchmark on the build machine (shared CPU, Node startup included):
  200,000 mixed lines (5,064,735 bytes; valid, spaced, lowercased, and
  mutated candidates) validate in about 145 ms wall / 175 ms CPU with
  `main.mjs`, and about 535 ms with `main.py`.
