import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePending, markSick, canCloseDay, dayDeadline, SickLimitError } from '../../src/game/evaluate';
import { completeTask, createTask, createHabit } from '../../src/game/actions';
import { applyChanges, type GameState, type Outcome } from '../../src/game/state';
import type { Rank, Report } from '../../src/game/types';
import { planSystemImport } from '../../src/bridge/importSystem';
import { formatSystemDescription } from '../../src/bridge/protocol';
import type { CalEvent } from '../../src/calendar/sync';
import { makeCtx, makeState } from './fixtures';

const run = (s: GameState, o: Outcome) => applyChanges(s, o.changes);
const at = (y: number, mo: number, d: number, hMsk: number, mi = 0) => Date.UTC(y, mo - 1, d, hMsk - 3, mi);

function withTasks(ranks: Rank[], day = '2026-11-03') {
  const ctx = makeCtx(at(2026, 11, 3, 10));
  let s = makeState();
  for (const r of ranks) s = run(s, createTask(s, ctx, { kind: 'task', title: `Задача ${r}`, stat: 'DIS', rank: r, dueDay: day }));
  return { s, ctx };
}

// ---- Closing the day by the evening report or the next-day 18:00 deadline (bridge spec §6) ----
const D = '2026-12-06';
const rep = (over: Partial<Report> = {}): Report => ({ n: 7, date: D, day: D, scores: { total: 4 }, sourceEventId: 'rep', ...over });
function decDay(ranks: Rank[]) {
  const ctx = makeCtx(at(2026, 12, 6, 10));
  let s = makeState({ firstDay: D, createdAt: at(2026, 12, 6, 10) });
  ranks.forEach((r, i) => { s = run(s, createTask(s, ctx, { kind: 'task', title: `Задача ${r}`, stat: 'DIS', rank: r, dueDay: D, source: 'system', calendarEventId: `q${i}` })); });
  return { s, ctx };
}

test('dayDeadline is 18:00 Moscow time of the next day', () => {
  assert.equal(dayDeadline(D, 'Europe/Moscow'), at(2026, 12, 7, 18));
});

test('at 02:00 with no report the day stays open and its tasks can still be ticked', () => {
  let { s, ctx } = decDay(['B']);
  ctx.setNow(at(2026, 12, 7, 2));
  s = run(s, evaluatePending(s, ctx));
  assert.equal(s.days[D]?.evaluated ?? false, false);
  assert.equal(s.profile.lastEvaluatedDay, undefined);
  assert.equal(Object.values(s.tasks)[0].status, 'open');
  assert.equal(canCloseDay(s, D, ctx.now), false);
});

test('a report closes the day at once: the rest is failed and nothing is taken away', () => {
  let { s, ctx } = decDay(['B', 'B']);
  s = { ...s, reports: { [D]: rep() } };
  ctx.setNow(at(2026, 12, 7, 2));
  assert.equal(canCloseDay(s, D, ctx.now), true);
  s = run(s, evaluatePending(s, ctx));
  assert.equal(s.days[D].evaluated, true);
  assert.equal(s.days[D].evaluatedBy, 'report');
  assert.equal(s.profile.lastEvaluatedDay, D);
  assert.ok(Object.values(s.tasks).every((t) => t.status === 'failed'));
  assert.equal(s.profile.totals.xp, 0);
  assert.deepEqual(s.ledger, {});
});

test('an unreadable record does not close the day', () => {
  let { s, ctx } = decDay(['B']);
  s = { ...s, reports: { [D]: rep({ parseError: 'тело не читается как JSON', raw: 'SYSTEM:report v1\n{' }) } };
  ctx.setNow(at(2026, 12, 7, 2));
  s = run(s, evaluatePending(s, ctx));
  assert.equal(s.days[D]?.evaluated ?? false, false);
});

test('with no report the day closes at 18:00 the next day', () => {
  let { s, ctx } = decDay(['E']);
  ctx.setNow(at(2026, 12, 7, 17, 59));
  assert.equal(run(s, evaluatePending(s, ctx)).days[D]?.evaluated ?? false, false);
  ctx.setNow(at(2026, 12, 7, 18));
  s = run(s, evaluatePending(s, ctx));
  assert.equal(s.days[D].evaluatedBy, 'deadline');
  assert.equal(Object.values(s.tasks)[0].status, 'failed');
});

test('a history (backfill) report closes its day and leaves its tasks alone', () => {
  let { s, ctx } = decDay(['S']);
  s = { ...s, reports: { [D]: rep({ backfill: true }) } };
  ctx.setNow(at(2026, 12, 7, 2));
  s = run(s, evaluatePending(s, ctx));
  assert.equal(s.days[D].evaluatedBy, 'report');
  assert.equal(Object.values(s.tasks)[0].status, 'open');
});

test('an empty day is closed', () => {
  const ctx = makeCtx(at(2026, 11, 4, 18));
  const s0 = makeState();
  const s = run(s0, evaluatePending(s0, ctx));
  assert.equal(s.profile.lastEvaluatedDay, '2026-11-03');
  assert.equal(s.days['2026-11-03'].evaluated, true);
});

test('sick day → its task is failed too', () => {
  let { s, ctx } = withTasks(['A']);
  s = run(s, markSick(s, ctx, '2026-11-03'));
  ctx.setNow(at(2026, 11, 4, 18));
  s = run(s, evaluatePending(s, ctx));
  assert.equal(Object.values(s.tasks)[0].status, 'failed');
});

test('three missed days are evaluated once each; a second run does nothing', () => {
  const ctx = makeCtx(at(2026, 11, 3, 10));
  let s = makeState();
  s = run(s, createHabit(s, ctx, { title: 'Отжимания', stat: 'STR' }));
  ctx.setNow(at(2026, 11, 6, 18));
  s = run(s, evaluatePending(s, ctx));
  assert.deepEqual(Object.values(s.days).filter((d) => d.evaluated).map((d) => d.day).sort(), ['2026-11-03', '2026-11-04', '2026-11-05']);
  const again = evaluatePending(s, ctx);
  assert.deepEqual(again.events, []);
  assert.equal(run(s, again).profile.lastEvaluatedDay, '2026-11-05');
});

test('a missed day has no consequences: no events, no losses, the next task gives everything', () => {
  let { s, ctx } = withTasks(['S', 'S', 'E']);
  s = run(s, createHabit(s, ctx, { title: 'Отжимания', stat: 'STR' }));
  ctx.setNow(at(2026, 11, 4, 18));
  const o = evaluatePending(s, ctx);
  assert.deepEqual(o.events, []);
  s = run(s, o);
  assert.ok(Object.values(s.tasks).every((t) => t.status === 'failed'));
  ctx.setNow(at(2026, 11, 9, 18));
  s = run(s, evaluatePending(s, ctx));
  assert.deepEqual(s.ledger, {});
  s = run(s, completeTask(s, ctx, Object.values(s.tasks).find((t) => t.rank === 'S')!.id));
  assert.deepEqual([s.profile.totals.xp, s.profile.totals.stats.DIS], [130, 13]);
});

test('a report that comes after the deadline still counts what was done', () => {
  let { s, ctx } = decDay(['B', 'E']);
  ctx.setNow(at(2026, 12, 7, 18));
  s = run(s, evaluatePending(s, ctx));
  ctx.setNow(at(2026, 12, 7, 23));
  const report: CalEvent = { id: 'rep', summary: 'Отчёт', description: formatSystemDescription('report', { n: 7, date: D, scores: {}, marks: { q0: 'done' } }), start: { date: D }, end: { date: '2026-12-07' } };
  s = run(s, planSystemImport(s, ctx, 'sys', [report]));
  assert.deepEqual(Object.values(s.tasks).map((t) => t.status), ['done', 'failed']);
  assert.equal(s.profile.totals.xp, 50);
});

test('third sick day in a month is refused', () => {
  const ctx = makeCtx(at(2026, 11, 3, 10));
  let s = makeState();
  s = run(s, markSick(s, ctx, '2026-11-03'));
  ctx.setNow(at(2026, 11, 4, 10));
  s = { ...s, days: { ...s.days, '2026-11-03': { ...s.days['2026-11-03'], evaluated: true } } };
  s = run(s, markSick(s, ctx, '2026-11-04'));
  ctx.setNow(at(2026, 11, 5, 10));
  assert.throws(() => markSick(s, ctx, '2026-11-05'), SickLimitError);
});

test('switching dayEndHour 0 → 22 neither repeats nor skips a day', () => {
  const ctx = makeCtx(at(2026, 11, 4, 18));
  let s = makeState();
  s = run(s, evaluatePending(s, ctx));
  assert.equal(s.profile.lastEvaluatedDay, '2026-11-03');
  s = { ...s, profile: { ...s.profile, settings: { ...s.profile.settings, dayEndHour: 22 } } };
  ctx.setNow(at(2026, 11, 5, 19)); // with h=22 today is still 2026-11-05; 2026-11-04 passed its 18:00 deadline
  s = run(s, evaluatePending(s, ctx));
  assert.equal(s.profile.lastEvaluatedDay, '2026-11-04');
  assert.equal(Object.values(s.days).filter((d) => d.evaluated).length, 2);
});
