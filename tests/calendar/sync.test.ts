import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventForTask, planExport, planImport, markExported, statusEventBody, type CalEvent } from '../../src/calendar/sync';
import { parseSystemEvent } from '../../src/bridge/protocol';
import { createTask, completeTask } from '../../src/game/actions';
import { applyChanges, type GameState, type Outcome } from '../../src/game/state';
import { hunterRank, playerProgress, statLevel } from '../../src/game/levels';
import { makeCtx, makeState, withTotals } from '../game/fixtures';

const run = (s: GameState, o: Outcome) => applyChanges(s, o.changes);

test('System quests are never exported to «Quests»', () => {
  const ctx = makeCtx();
  let s = makeState();
  s = run(s, createTask(s, ctx, { kind: 'task', title: 'Из Системы', stat: 'DIS', rank: 'E', dueDay: '2026-11-05', source: 'system', calendarId: 'sys', calendarEventId: 'q1' }));
  s = run(s, completeTask(s, ctx, Object.keys(s.tasks)[0]));
  assert.deepEqual(planExport(s), []);
});

test('the status event carries level, XP, rank, stats and active penalties for today', () => {
  let s = withTotals(makeState(), 2800, { STR: 9, INT: 14 }); // level 10, rank D
  s = { ...s, penalties: { p1: { id: 'p1', forDay: '2026-11-02', targetDay: '2026-11-03', issuedAt: 0, severity: 'medium', score: 5, reasons: [], restrictions: ['Без YouTube'], activeUntil: Date.UTC(2026, 10, 3, 21), status: 'active' } } };
  const ev = statusEventBody(s, Date.UTC(2026, 10, 3, 9));
  assert.equal(ev.summary, '📊 Status');
  assert.deepEqual([ev.start, ev.end], [{ date: '2026-11-03' }, { date: '2026-11-04' }]);
  const r = parseSystemEvent({ id: 'st', ...ev });
  assert.equal(r?.kind, 'status');
  const b = r!.kind === 'status' ? r!.body : {};
  assert.equal(b.level, playerProgress(2800).level);
  assert.equal(b.rank, hunterRank(playerProgress(2800).level));
  assert.equal(b.xp, 2800);
  assert.equal(b.xpToNext, playerProgress(2800).needed - playerProgress(2800).into);
  assert.deepEqual(b.stats, { STR: statLevel(9), VIT: 1, INT: statLevel(14), MST: 1, DIS: 1, CHA: 1 });
  assert.equal((b.activePenalties as string[]).length, 1);
  assert.match((b.activePenalties as string[])[0], /Без YouTube/);
  assert.equal(b.updatedAt, '2026-11-03T09:00:00.000Z');
});

test('task without time → all-day event; with a range → timed event in Moscow time', () => {
  const ctx = makeCtx();
  let s = makeState();
  s = run(s, createTask(s, ctx, { kind: 'task', title: 'Уборка', stat: 'DIS', rank: 'C', dueDay: '2026-11-05' }));
  s = run(s, createTask(s, ctx, { kind: 'task', title: 'Зал', stat: 'STR', rank: 'B', dueDay: '2026-11-05', dueTime: '18:30' }));
  const [a, b] = Object.values(s.tasks);
  assert.deepEqual(eventForTask(a).start, { date: '2026-11-05' });
  assert.deepEqual(eventForTask(a).end, { date: '2026-11-06' });
  assert.deepEqual(eventForTask(b).start, { dateTime: '2026-11-05T18:30:00', timeZone: 'Europe/Moscow' });
  assert.deepEqual(eventForTask(b).end, { dateTime: '2026-11-05T19:30:00', timeZone: 'Europe/Moscow' });
});

test('export plan: insert new, patch changed, skip unchanged, ✅ after completion, delete pending', () => {
  const ctx = makeCtx();
  let s = makeState();
  s = run(s, createTask(s, ctx, { kind: 'task', title: 'Зал', stat: 'STR', rank: 'B', dueDay: '2026-11-03', dueTime: '18:00', endTime: '19:30' }));
  const t = Object.values(s.tasks)[0];
  assert.deepEqual(planExport(s).map((o) => o.op), ['insert']);
  s = run(s, markExported(s, ctx, t.id, 'ev-1', eventForTask(s.tasks[t.id])));
  assert.deepEqual(planExport(s), []);
  s = run(s, completeTask(s, ctx, t.id));
  const ops = planExport(s);
  assert.equal(ops[0].op, 'patch');
  assert.match(ops[0].event!.summary, /^✅ Зал/);
  s = { ...s, profile: { ...s.profile, settings: { ...s.profile.settings, calendar: { ...s.profile.settings.calendar, pendingDeletes: ['ev-9'] } } } };
  assert.ok(planExport(s).some((o) => o.op === 'delete' && o.eventId === 'ev-9'));
});

const ev = (p: Partial<CalEvent>): CalEvent => ({ id: 'e1', status: 'confirmed', summary: 'Пара: Базы данных', start: { dateTime: '2026-11-04T12:00:00+03:00' }, end: { dateTime: '2026-11-04T13:30:00+03:00' }, ...p });

test('import: calendar event becomes an INT task without penalty; no duplicates; updates and cancellations', () => {
  const ctx = makeCtx();
  let s = makeState();
  s = run(s, planImport(s, ctx, 'cal-1', [ev({})], false));
  let t = Object.values(s.tasks);
  assert.equal(t.length, 1);
  assert.equal(t[0].stat, 'INT'); assert.equal(t[0].rank, 'D'); assert.equal(t[0].penalize, false);
  assert.equal(t[0].source, 'calendar');
  assert.equal(t[0].dueDay, '2026-11-04'); assert.equal(t[0].dueTime, '12:00'); assert.equal(t[0].endTime, '13:30');
  s = run(s, planImport(s, ctx, 'cal-1', [ev({})], false));
  assert.equal(Object.values(s.tasks).length, 1);
  s = run(s, planImport(s, ctx, 'cal-1', [ev({ summary: 'Пара: БД (перенос)', start: { dateTime: '2026-11-04T14:00:00+03:00' }, end: { dateTime: '2026-11-04T15:30:00+03:00' } })], false));
  t = Object.values(s.tasks);
  assert.equal(t[0].title, 'Пара: БД (перенос)'); assert.equal(t[0].dueTime, '14:00');
  s = run(s, planImport(s, ctx, 'cal-1', [ev({ status: 'cancelled' })], false));
  assert.equal(Object.values(s.tasks).length, 0);
});

test('import never touches a completed task', () => {
  const ctx = makeCtx();
  let s = makeState();
  s = run(s, planImport(s, ctx, 'cal-1', [ev({})], true));
  const id = Object.keys(s.tasks)[0];
  s = run(s, completeTask(s, ctx, id));
  s = run(s, planImport(s, ctx, 'cal-1', [ev({ status: 'cancelled' })], true));
  assert.equal(s.tasks[id].status, 'done');
});

test('all-day imported event has no time', () => {
  const ctx = makeCtx();
  let s = makeState();
  s = run(s, planImport(s, ctx, 'cal-1', [ev({ start: { date: '2026-11-06' }, end: { date: '2026-11-07' }, summary: 'День рождения мамы' })], false));
  const t = Object.values(s.tasks)[0];
  assert.equal(t.dueDay, '2026-11-06'); assert.equal(t.dueTime, undefined); assert.equal(t.stat, 'CHA');
});
