// Unit tests for Module 3: placement.js
process.env.DB_FILE = ':memory:';

import { describe, beforeEach, test } from 'node:test';
import Assert from 'node:assert/strict';

const H = await import('./helpers.js');
const placement = await import('../src/lib/scheduler/placement.js');

describe('PlacementTest', () => {

    let userId;
    let deadline;

    // @BeforeMethod
    beforeEach(function setUp() {
        userId = H.createUser();
        deadline = H.dayAhead(5);
    });

    // @Test
    test('testSuggestSlots', () => {
        const result = placement.suggestSlots(userId, { minutes: 60, deadline, limit: 3 });
        Assert.equal(result.length, 3);
    });

    // @Test
    test('testSplitPlan', () => {
        const result = placement.splitPlan(userId, { minutes: 240, deadline, piece: 60 });
        const total = result.chunks.reduce((sum, c) => sum + c.minutes, 0);
        Assert.equal(total, 240);
    });

    // @Test
    test('testSplitPlanPastDeadline', () => {
        const result = placement.splitPlan(userId, { minutes: 60, deadline: H.dayAhead(-3) });
        Assert.equal(result.possible, false);
    });
});
