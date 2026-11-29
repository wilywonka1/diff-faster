# diff-faster

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/wilywonka1/diff-faster/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/wilywonka1/diff-faster/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A fast, dependency-free drop-in replacement for makefun-diff 1.0.0. `solve.js` exports `run(input)`, which returns exactly the patch string makefun-diff returns for `{ old, new }` — same line splitting, same Myers greedy search with the deletion tie-break, same patch format and hunk rules — computed faster:

- Lines are split with a single `indexOf` scan and interned to integer ids through one shared map, so line equality in the search is an integer compare.
- Common prefix and suffix are trimmed on the id arrays before the search.
- The Myers search keeps its furthest-x values in a single `Int32Array`, with one typed-array snapshot per step for backtracking — no per-path object allocation like the reference's linked-list paths.
- The patch is assembled with array pushes and one final join.

`main.ts` is the harness driver: it reads `/input/cases.json`, answers each case with `run`, and writes `/output/answers.json`.

Bounty: [Diff two texts faster](https://make.fun/bounty/diff-speed-01-run-20261126) · Referral: [make.fun/r/sqbwfzsd](https://make.fun/r/sqbwfzsd)

## Run it

```sh
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=sqbwfzsd&utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>
