import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeState } from './fixtures';
import { DEMO_REPORTS } from '../../src/app/demo';
import { reportStats, monthTotals } from '../../src/game/reportStats';
import type { GameState } from '../../src/game/state';
import type { LedgerEntry, Report } from '../../src/game/types';

const withReports = (rs: Report[]): GameState => ({ ...makeState(), reports: Object.fromEntries(rs.map((r) => [r.day, r])) });
const entry = (id: string, day: string, xp: number): LedgerEntry => ({ id, at: 0, day, kind: 'task', stat: 'INT', points: xp, xp, multiplier: 1 });

test('reports of 2–5 December: count, sleep, day total, best and worst day', () => {
  const r = reportStats(withReports(DEMO_REPORTS), '2026-12-01', '2026-12-31');
  assert.equal(r.count, 4);
  assert.equal(r.avgSleep, 8.75);
  assert.equal(r.avgTotal, 3.5);
  assert.equal(r.streak, 4);
  assert.equal(r.best, '2026-12-02');
  assert.equal(r.worst, '2026-12-04');
});

test('the streak counts back from the last report and stops at a gap', () => {
  const gap = DEMO_REPORTS.filter((x) => x.day !== '2026-12-03');
  assert.equal(reportStats(withReports(gap), '2026-12-01', '2026-12-31').streak, 2);
  assert.equal(reportStats(withReports(DEMO_REPORTS), '2026-12-01', '2026-12-03').streak, 2);
});

test('unreadable records are not counted; an empty period has no averages', () => {
  const bad: Report = { n: 6, date: '2026-12-06', day: '2026-12-06', scores: {}, sourceEventId: 'x', parseError: 'JSON', raw: 'SYSTEM:report v1\n{' };
  const r = reportStats(withReports([...DEMO_REPORTS, bad]), '2026-12-01', '2026-12-31');
  assert.equal(r.count, 4);
  assert.equal(r.streak, 4);
  const empty = reportStats(withReports(DEMO_REPORTS), '2026-11-01', '2026-11-30');
  assert.deepEqual(empty, { count: 0, streak: 0, avgSleep: null, avgTotal: null, xp: 0 });
});

test('xp sums the ledger inside the period, reverts included', () => {
  const s = { ...withReports(DEMO_REPORTS), ledger: { a: entry('a', '2026-12-02', 10), b: entry('b', '2026-12-03', -4), c: entry('c', '2026-11-30', 7) } };
  assert.equal(reportStats(s, '2026-12-01', '2026-12-31').xp, 6);
});

test('monthTotals gives the average day total per month of a year', () => {
  const m = monthTotals(withReports(DEMO_REPORTS), 2026);
  assert.equal(m.length, 12);
  assert.equal(m[11], 3.5);
  assert.equal(m[0], null);
});
