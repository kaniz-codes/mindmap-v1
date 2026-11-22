// Unit tests for Module 1: time-blocks.js
process.env.DB_FILE = ':memory:';

import { describe, beforeEach, test } from 'node:test';
import Assert from 'node:assert/strict';

const H = await import('./helpers.js');
const timeBlocks = await import('../src/lib/scheduler/time-blocks.js');

describe('TimeBlocksTest', () => {

    let userId;
    let day;
    let prefs;

    // @BeforeMethod
    beforeEach(function setUp() {
        userId = H.createUser();
        day = H.dayAhead(2);
        prefs = { day_start: '08:00', day_end: '22:00', sleep_start: '23:00', sleep_end: '07:00' };
    });

    // @Test
    test('testBusyBlocks', () => {
        H.addClass(userId, day, '09:00', '10:00');
        H.addActivity(userId, day, '12:00', '13:00');
        const result = timeBlocks.busyBlocks(userId, day, day);
        Assert.equal(result.length, 2);
    });

    // @Test
    test('testFreeSlotsFromBlocks', () => {
        const blocks = [H.block('2026-11-25', '09:00', '11:00')];
        const result = timeBlocks.freeSlotsFromBlocks(prefs, blocks, '2026-11-25', '2026-11-25', { nowDt: '2026-11-24T00:00' });
        Assert.deepEqual(H.times(result['2026-11-25']), [['08:00', '09:00'], ['11:00', '22:00']]);
    });

    // @Test
    test('testLoadByDate', () => {
        const blocks = [H.block('2026-11-22', '09:00', '10:00'), H.block('2026-11-22', '14:00', '14:30')];
        const result = timeBlocks.loadByDate(blocks);
        Assert.deepEqual(result, { '2026-11-22': 90 });
    });
});
