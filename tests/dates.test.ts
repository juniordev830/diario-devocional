import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthDays } from '../src/dates.ts';

test('calendar uses the stored four-digit year instead of offsetting years before 100', () => {
  for (const [month, total] of [
    ['0000-02', 29], ['0004-02', 29], ['0099-02', 28],
    ['0100-02', 28], ['2000-02', 29], ['2100-02', 28], ['9999-12', 31],
  ] as const) {
    const days = monthDays(month);
    assert.equal(days[0], month + '-01');
    assert.equal(days.length, total);
    assert.equal(days.at(-1), month + '-' + total);
  }
});
