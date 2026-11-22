// Unit tests for Module 2: workload.js
process.env.DB_FILE = ':memory:';

import { describe, beforeEach, test } from 'node:test';
import Assert from 'node:assert/strict';

const H = await import('./helpers.js');
const workload = await import('../src/lib/scheduler/workload.js');

describe('WorkloadTest', () => {

    let userId;
    let day;

    // @BeforeMethod
    beforeEach(function setUp() {
        userId = H.createUser();
        day = H.dayAhead(2);
    });

    // @Test
    test('testLevelFor', () => {
        const result = workload.levelFor(180);
        Assert.equal(result, 'Medium');
    });

    // @Test
    test('testWeekMood', () => {
        const result = workload.weekMood(900);
        Assert.equal(result, 'Balanced');
    });

    // @Test
    test('testConflicts', () => {
        H.addClass(userId, day, '10:00', '11:00');
        H.addActivity(userId, day, '10:30', '12:00');
        const result = workload.conflicts(userId, day, day);
        Assert.equal(result[0].overlapMinutes, 30);
    });

});
