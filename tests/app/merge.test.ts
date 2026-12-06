import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyDayPatch, dayPatch } from '../../src/data/merge';
import type { DayRecord } from '../../src/game/types';

const day = (over: Partial<DayRecord> = {}): DayRecord => ({ day: '2026-12-06', habitsDone: [], sick: false, evaluated: false, habitLedger: {}, streakLedger: {}, ...over });

test('what closed the day travels as its own field and can be cleared', () => {
  const closed = day({ evaluated: true, evaluatedBy: 'report' });
  const p = dayPatch(day(), closed);
  assert.equal(p.set.evaluatedBy, 'report');
  const stored = applyDayPatch(day({ habitsDone: ['h1'] }), p);
  assert.equal(stored.evaluatedBy, 'report');
  assert.deepEqual(stored.habitsDone, ['h1']); // another device's habit stays
  const cleared = applyDayPatch(stored, dayPatch(closed, day({ evaluated: true })));
  assert.equal('evaluatedBy' in cleared, false);
});
