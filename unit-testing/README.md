# MIND MAP – Unit Testing

This folder has the unit tests for three core modules of the MIND MAP scheduler. It is self-contained: it holds a copy of the modules under test, so it runs on its own without the rest of the app.

## Modules under test

| Module | What it does | Test file | Test methods |
|---|---|---|---|
| `time-blocks.js` | Finds busy time and the free time between it | `TimeBlocksTest.test.js` | `testBusyBlocks`, `testFreeSlotsFromBlocks`, `testLoadByDate` |
| `workload.js` | Measures how busy a day/week is and detects conflicts | `WorkloadTest.test.js` | `testLevelFor`, `testWeekMood`, `testConflicts` |
| `placement.js` | Places tasks into free time before a deadline | `PlacementTest.test.js` | `testSuggestSlots`, `testSplitPlan`, `testSplitPlanPastDeadline` |

## Folder structure

```
unit-testing/
├── src/                       Copy of the modules under test
│   ├── db.js
│   └── lib/
│       ├── time.js
│       └── scheduler/
│           ├── time-blocks.js
│           ├── workload.js
│           └── placement.js
├── test/
│   ├── helpers.js             Shared setup: test user, classes, activities, tasks
│   ├── TimeBlocksTest.test.js
│   ├── WorkloadTest.test.js
│   └── PlacementTest.test.js
└── package.json
```

## Tools

- **Language:** JavaScript (Node.js 22+)
- **Framework:** Node.js built-in test runner (`node:test`) with `node:assert`
- **Database:** SQLite in memory (`DB_FILE=':memory:'`), so tests never touch real data

## Test structure

Every test file follows the same pattern as a TestNG test class:

| TestNG | This project |
|---|---|
| `public class CalculatorTest` | `describe('WorkloadTest', ...)` |
| `@BeforeMethod setUp()` | `beforeEach(function setUp() ...)` |
| `@Test testAdd()` | `test('testLevelFor', ...)` |
| `Assert.assertEquals(result, 8)` | `Assert.equal(result, 'Medium')` |

## How to run

```bash
cd unit-testing
npm install
npm test
```

## Expected output

```
▶ PlacementTest
  ✔ testSuggestSlots
  ✔ testSplitPlan
  ✔ testSplitPlanPastDeadline
▶ TimeBlocksTest
  ✔ testBusyBlocks
  ✔ testFreeSlotsFromBlocks
  ✔ testLoadByDate
▶ WorkloadTest
  ✔ testLevelFor
  ✔ testWeekMood
  ✔ testConflicts
ℹ tests 9
ℹ pass 9
ℹ fail 0
```
