// White-box testing (basis path testing) for three core MIND MAP functions.
// Each test drives exactly one independent path through the Control Flow Graph (CFG).
// Node numbers (N1, N2, ...) match the CFGs in the report.
process.env.DB_FILE = ':memory:';

import { describe, beforeEach, afterEach, test, mock } from 'node:test';
import Assert from 'node:assert/strict';

const H = await import('./helpers.js');
const { db } = await import('../src/db.js');
const { freeSlotsFromBlocks, freeMinutesUntil } = await import('../src/lib/scheduler/time-blocks.js');
const { conflicts } = await import('../src/lib/scheduler/workload.js');

// =====================================================================
// 1. freeSlotsFromBlocks()   CC = 7
// =====================================================================
describe('FreeSlotsFromBlocksTest', () => {

    let prefs;
    const day = '2026-11-25';
    const now = '2026-11-24T00:00';

    // @BeforeMethod
    beforeEach(function setUp() {
        prefs = { day_start: '08:00', day_end: '22:00', sleep_start: '23:00', sleep_end: '07:00' };
    });

    // Path 1: N1-N2-N14  (date range is empty: from > to)
    test('testPath1_EmptyDateRange', () => {
        const result = freeSlotsFromBlocks(prefs, [], '2026-12-10', '2026-12-07', { nowDt: now });
        Assert.deepEqual(result, {});
    });

    // Path 2: N1-N2-N3-N4-N13-N2-N14  (day is in the past, so there is no working window)
    test('testPath2_PastDay', () => {
        const result = freeSlotsFromBlocks(prefs, [], '2026-11-18', '2026-11-18', { nowDt: now });
        Assert.deepEqual(result['2026-11-18'], []);
    });

    // Path 3: N1-N2-N3-N4-N5-N6-N11-N12-N13-N2-N14  (no busy blocks, whole day free)
    test('testPath3_NoBusyBlocks', () => {
        const result = freeSlotsFromBlocks(prefs, [], day, day, { nowDt: now });
        Assert.deepEqual(H.times(result[day]), [['08:00', '22:00']]);
    });

    // Path 4: N1-N2-N3-N4-N5-N6-N7-N9-N10-N11-N13-N2-N14  (block covers the whole day)
    test('testPath4_BlockCoversWholeDay', () => {
        const result = freeSlotsFromBlocks(prefs, [H.block(day, '06:30', '23:15')], day, day, { nowDt: now });
        Assert.deepEqual(result[day], []);
    });

    // Path 5: N1-N2-N3-N4-N5-N6-N7-N8-N9-N10-N11-N13-N2-N14  (gap before block, block runs to day end)
    test('testPath5_GapBeforeBlockToDayEnd', () => {
        const result = freeSlotsFromBlocks(prefs, [H.block(day, '10:20', '22:00')], day, day, { nowDt: now });
        Assert.deepEqual(H.times(result[day]), [['08:00', '10:20']]);
    });

    // Path 6: N1-N2-N3-N4-N5-N6-N7-N8-N9-N10-N6-N11-N12-N13-N2-N14  (block in the middle of the day)
    test('testPath6_BlockInMiddle', () => {
        const result = freeSlotsFromBlocks(prefs, [H.block(day, '13:40', '15:10')], day, day, { nowDt: now });
        Assert.deepEqual(H.times(result[day]), [['08:00', '13:40'], ['15:10', '22:00']]);
    });

    // Path 7: N1-N2-N3-N4-N5-N6-N7-N9-N10-N6-N11-N12-N13-N2-N14  (block starts exactly at day start)
    test('testPath7_BlockAtDayStart', () => {
        const result = freeSlotsFromBlocks(prefs, [H.block(day, '08:00', '09:25')], day, day, { nowDt: now });
        Assert.deepEqual(H.times(result[day]), [['09:25', '22:00']]);
    });
});

// =====================================================================
// 2. conflicts()   CC = 8
// =====================================================================
describe('ConflictsTest', () => {

    let userId;
    let day;

    // @BeforeMethod
    beforeEach(function setUp() {
        userId = H.createUser();
        day = H.dayAhead(2);
    });

    // @AfterMethod
    afterEach(function tearDown() {
        db.prepare('DELETE FROM conflict_ignores WHERE user_id = ?').run(userId);
        H.deleteUser(userId);
    });

    // Path 1: N1-N2-N15  (no busy blocks)
    test('testPath1_EmptySchedule', () => {
        const result = conflicts(userId, day, day);
        Assert.equal(result.length, 0);
    });

    // Path 2: N1-N2-N3-N4-N14-N2-N15  (only one block, nothing to compare)
    test('testPath2_SingleBlock', () => {
        H.addClass(userId, day, '11:30', '13:00');
        const result = conflicts(userId, day, day);
        Assert.equal(result.length, 0);
    });

    // Path 3: ...N4-N5-N14...  (second block starts after the first ends -> break)
    test('testPath3_NoOverlap', () => {
        H.addClass(userId, day, '08:00', '09:20');
        H.addActivity(userId, day, '16:45', '18:00');
        const result = conflicts(userId, day, day);
        Assert.equal(result.length, 0);
    });

    // Path 4: ...N5-N6-N13...  (overlap across midnight, blocks belong to different dates -> continue)
    test('testPath4_DifferentDates', () => {
        const next = H.dayAhead(3);
        db.prepare("INSERT INTO tasks (user_id, title, scheduled_start, scheduled_end, status) VALUES (?, 'Late study', ?, ?, 'pending')")
            .run(userId, `${day}T22:40`, `${next}T00:50`);
        H.addTask(userId, next, '00:15', '01:05');
        const result = conflicts(userId, day, next);
        Assert.equal(result.length, 0);
    });

    // Path 5: ...N6-N7-N8-N10-N11-N12-N13...  (first block ends first: partial overlap)
    test('testPath5_PartialOverlap', () => {
        H.addClass(userId, day, '14:00', '15:20');
        H.addActivity(userId, day, '15:05', '16:30');
        const result = conflicts(userId, day, day);
        Assert.equal(result[0].overlapMinutes, 15);
    });

    // Path 6: ...N6-N7-N9-N10-N11-N12-N13...  (second block ends first: fully inside)
    test('testPath6_BlockInsideAnother', () => {
        H.addClass(userId, day, '09:40', '12:40');
        H.addActivity(userId, day, '10:10', '11:25');
        const result = conflicts(userId, day, day);
        Assert.equal(result[0].overlapMinutes, 75);
    });

    // Path 7: ...N7-N9-N10-N13...  (zero-length block: overlap is 0 -> continue)
    test('testPath7_ZeroOverlap', () => {
        H.addClass(userId, day, '13:00', '14:30');
        H.addActivity(userId, day, '13:50', '13:50');
        const result = conflicts(userId, day, day);
        Assert.equal(result.length, 0);
    });

    // Path 8: ...N10-N11-N13...  (conflict was ignored by the user -> continue)
    test('testPath8_IgnoredConflict', () => {
        H.addClass(userId, day, '14:00', '15:20');
        H.addActivity(userId, day, '15:05', '16:30');
        const key = conflicts(userId, day, day)[0].key;
        db.prepare('INSERT INTO conflict_ignores (user_id, conflict_key) VALUES (?, ?)').run(userId, key);
        const result = conflicts(userId, day, day);
        Assert.equal(result.length, 0);
    });
});

// =====================================================================
// 3. freeMinutesUntil()   CC = 7
// "Now" is fixed at 1 Dec 2026, 06:00 so every result is exact.
// =====================================================================
describe('FreeMinutesUntilTest', () => {

    let userId;

    // @BeforeMethod
    beforeEach(function setUp() {
        mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 1, 6, 0) });
        userId = H.createUser();
    });

    // @AfterMethod
    afterEach(function tearDown() {
        H.deleteUser(userId);
        mock.timers.reset();
    });

    // Path 1: N1-N2-N4-N13  (no deadline)
    test('testPath1_NoDeadline', () => {
        const result = freeMinutesUntil(userId, null);
        Assert.equal(result, 0);
    });

    // Path 2: N1-N2-N3-N4-N13  (deadline already passed)
    test('testPath2_PastDeadline', () => {
        const result = freeMinutesUntil(userId, '2026-11-27');
        Assert.equal(result, 0);
    });

    // Path 3: N1-N2-N3-N5-N6-N7-N6-N13  (day has no free slot: working window under 30 min)
    test('testPath3_NoFreeSlots', () => {
        const shortDayUser = H.createUser({ day_start: '09:00', day_end: '09:20' });
        const result = freeMinutesUntil(shortDayUser, '2026-12-01');
        H.deleteUser(shortDayUser);
        Assert.equal(result, 0);
    });

    // Path 4: ...N7-N8-N9-N11-N12-N7...  (slot ends after the deadline, so it is cut at the deadline)
    test('testPath4_SlotCutAtDeadline', () => {
        const result = freeMinutesUntil(userId, '2026-12-01T13:35');
        Assert.equal(result, 335); // 08:00 to 13:35
    });

    // Path 5: ...N7-N8-N10-N11-N12-N7...  (slot ends before the deadline, counted in full)
    test('testPath5_SlotBeforeDeadline', () => {
        const result = freeMinutesUntil(userId, '2026-12-01');
        Assert.equal(result, 840); // 08:00 to 22:00
    });

    // Path 6: ...N7-N8-N9-N11-N7...  (deadline is before the slot starts, slot not counted)
    test('testPath6_DeadlineBeforeSlotStart', () => {
        const result = freeMinutesUntil(userId, '2026-12-02T06:45');
        Assert.equal(result, 840); // only today's 08:00-22:00; tomorrow's slot starts after 06:45
    });
});
