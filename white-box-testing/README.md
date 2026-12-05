# MIND MAP – White Box Testing (CFG / Cyclomatic Complexity)

Basis path tests for three core scheduler functions. This folder is self-contained: it holds a copy of the code under test, so it runs on its own.

| # | Unit | File | CC | Tests |
|---|---|---|---|---|
| 1 | `freeSlotsFromBlocks()` | `src/lib/scheduler/time-blocks.js` | 7 | 7 |
| 2 | `conflicts()` | `src/lib/scheduler/workload.js` | 8 | 8 |
| 3 | `freeMinutesUntil()` | `src/lib/scheduler/time-blocks.js` | 7 | 6 (1 path infeasible) |

Each test in `test/WhiteBoxTest.test.js` is named after the path it covers (`testPath1_...`), and the node numbers in the comments match the CFGs in the report.

## How to run

```bash
cd white-box-testing
npm install
npm test
```

Expected: `tests 21 · pass 21 · fail 0`

## CFG diagrams

The `cfg/` folder has the Control Flow Graph of each function, as a draw.io file (open at app.diagrams.net) and as a JPG.

| Function | draw.io | Image | CC |
|---|---|---|---|
| `freeSlotsFromBlocks()` | `CFG-1_freeSlotsFromBlocks.drawio` | `CFG-1_freeSlotsFromBlocks.jpg` | 7 |
| `conflicts()` | `CFG-2_conflicts.drawio` | `CFG-2_conflicts.jpg` | 8 |
| `freeMinutesUntil()` | `CFG-3_freeMinutesUntil.drawio` | `CFG-3_freeMinutesUntil.jpg` | 7 |

### CFG 1: `freeSlotsFromBlocks()` (CC = 7)

![CFG of freeSlotsFromBlocks](cfg/CFG-1_freeSlotsFromBlocks.jpg)

### CFG 2: `conflicts()` (CC = 8)

![CFG of conflicts](cfg/CFG-2_conflicts.jpg)

### CFG 3: `freeMinutesUntil()` (CC = 7)

![CFG of freeMinutesUntil](cfg/CFG-3_freeMinutesUntil.jpg)
