[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/slmdio661-jpg/rubiks-cube-solver-01-run-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/slmdio661-jpg/rubiks-cube-solver-01-run-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

# Rubik's Cube Solver — `rubiks-cube-solver-01-run-20261206`

Deterministic single-file 3x3x3 Rubik's Cube solver built for the make.fun competition **"Build the best Rubik's Cube solver, 6 December 2026"**. Runs on Node 22 with native erasable TypeScript stripping, zero external dependencies, strict node-count work budgets, and fast execution well within the 60-second wall limit.

## Practice Score

Evaluated with the official Dec 6 kit (`grade-local --driver process`) on the practice set (drand quicknet round `34540713`, 10 cubes, pars 14–16):

- **Solver score:** 825,775 / 1,000,000 (10/10 solved, per-cube 832.099–903.125 pts)
- **House baseline (`two-phase 1.0.0`):** 585,405 / 1,000,000 (10/10 solved, 523.967–712.000 pts)
- **Margin over baseline:** +240,370 points
- **Wall time (two runs):** 15.9 s / 16.3 s of the 60 s wall budget (byte-identical outputs verified; slowest run is 27% of budget)
- **Entry size:** 88,660 bytes (≤ 1,048,576 byte limit)

## Method

Kociemba two-phase search over the G1 subgroup (`<U, R2, F2, D, L2, B2>`) with symmetry-reduced pruning tables, a right-coset tail and a meet-in-the-middle exact window for the final moves, plus bounded post-pass shortening. A strict global budget of 68,000,000 weighted nodes caps all search and refinement work, so the worst case stays near 15 s locally — well inside the 60 s wall.

- Single-file Node 22 TypeScript solver (`main.ts`) using only Node built-in `node:fs` and `node:path`.
- Two-phase Kociemba search with symmetry-reduced pruning tables and exact/bounded post-pass shortening tuned for high solution quality at low wall-clock latency.
- Strict total and per-cube node-count budgets engineered to finish in ~12–15 s locally (≤ 20 s worst case), preserving ≥ 3× headroom inside the 60 s gVisor sandbox budget.

## Determinism

- **Node-count budgets only:** Every search phase and refinement pass is bounded strictly by deterministic node counters — never by wall-clock timers.
- **No non-deterministic APIs:** Zero calls to `Date.now()`, `performance.now()`, `process.hrtime()`, `Math.random()`, `node:crypto`, network APIs, or child processes.
- **Byte-identical execution:** Two independent runs on the same input set produce byte-for-byte identical `solution.txt` outputs for every instance (`i001`–`i010`).

## Files

- `main.ts` — complete single-file solver (Node 22 erasable TypeScript, zero dependencies)
- `LICENSE` — MIT License (`SPDX-License-Identifier: MIT`)
- `README.md` — competition documentation and verified practice metrics

## Usage

Reads 54-facelet Kociemba cube strings from `/input/i001..i010/cube.txt` (or `$MAKEFUN_INPUT_DIR`) and writes half-turn-metric move strings to `/output/i001..i010/solution.txt` (or `$MAKEFUN_OUTPUT_DIR`):

```bash
node main.ts
```

Local grading from the Dec 6 kit directory:

```bash
node cli/makefun.mjs grade-local --kit . --bot <path-to-repo> --driver process
node cli/makefun.mjs check --kit . --repo <path-to-repo>
```
