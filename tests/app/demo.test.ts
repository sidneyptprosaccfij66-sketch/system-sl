import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState, readDemoParams } from '../../src/app/demo';
import { levelFromXp } from '../../src/game/levels';

test('demo state is a realistic level-12 player with today tasks', () => {
  const now = Date.UTC(2026, 10, 3, 9);
  const s = createDemoState(now, true);
  assert.equal(levelFromXp(s.profile.totals.xp), 12);
  assert.equal(Object.keys(s.habits).length, 5);
  const water = Object.values(s.habits).find((h) => h.title === 'Вода');
  assert.equal(water?.target, 6);
  assert.equal(water?.stat, 'VIT');
  assert.ok(Object.values(s.tasks).some((t) => t.dueTime && t.endTime));
  assert.equal(Object.values(s.penalties)[0].status, 'active');
});

test('demo has history reports for 2–5 December 2026 (no awards)', () => {
  const s = createDemoState(Date.UTC(2026, 11, 6, 9));
  const days = Object.keys(s.reports).sort();
  assert.deepEqual(days, ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  assert.deepEqual(days.map((d) => s.reports[d].scores.total), [4, 4, 3, 3]);
  assert.deepEqual(days.map((d) => s.reports[d].n), [2, 3, 4, 5]);
  assert.ok(days.every((d) => s.reports[d].backfill && s.reports[d].sourceEventId));
  assert.equal(days.reduce((a, d) => a + s.reports[d].sleep!.hours, 0) / 4, 8.75);
});

test('demo params', () => {
  assert.deepEqual(readDemoParams('?demo=1&penalty=1'), { demo: true, fresh: false, penalty: true, now: undefined });
  assert.equal(readDemoParams('?demo=1&now=2026-11-04T09:30:00Z').now, Date.UTC(2026, 10, 4, 9, 30));
});
