import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSystemImport } from '../../src/bridge/importSystem';
import { formatSystemDescription } from '../../src/bridge/protocol';
import type { CalEvent } from '../../src/calendar/sync';
import { applyChanges, type GameState, type Outcome } from '../../src/game/state';
import { createHabit, createTask, completeTask, deleteTask, rescheduleTask, updateTask } from '../../src/game/actions';
import type { Task } from '../../src/game/types';
import { deleteGuide, restoreGuide, saveGuide } from '../../src/game/guides';
import { makeCtx, makeState } from '../game/fixtures';

const D = '2026-11-03';
const NIGHT = Date.UTC(2026, 10, 3, 22, 30); // 2026-11-04 01:30 MSK: the report comes after midnight
const CAL = 'system-cal';

const quest = (id: string, body: object, extra: Partial<CalEvent> = {}): CalEvent => ({
  id, summary: 'Лаба по ИСиТ', description: formatSystemDescription('quest', body, 'квест'),
  start: { dateTime: `${D}T10:00:00+03:00` }, end: { dateTime: `${D}T11:30:00+03:00` }, ...extra,
});
const record = (id: string, kind: 'report' | 'reply' | 'week' | 'month', body: object, day = D): CalEvent => ({
  id, summary: kind, description: formatSystemDescription(kind, body), start: { date: day }, end: { date: day },
});
const report = (extra: object = {}) => record('rep', 'report', { n: 7, date: D, scores: { total: 4 }, ...extra });

const isEmpty = (o: Outcome) => !o.changes.profile && Object.values(o.changes.put).every((v) => !v?.length) && Object.values(o.changes.remove).every((v) => !v?.length);
const sys = (s: GameState) => Object.values(s.tasks).filter((t) => t.source === 'system');

function run(s: GameState, events: CalEvent[], ctx = makeCtx(NIGHT)) {
  const o = planSystemImport(s, ctx, CAL, events);
  return { o, s: applyChanges(s, o.changes) };
}

test('a new quest becomes a System task; the same event again changes nothing', () => {
  const ctx = makeCtx(NIGHT);
  const a = run(makeState(), [quest('q1', { stat: 'INT', rank: 'C', status: 'open' })], ctx);
  const [t] = sys(a.s);
  assert.equal(t.title, 'Лаба по ИСиТ');
  assert.deepEqual([t.stat, t.rank, t.points, t.dueDay, t.dueTime, t.endTime], ['INT', 'C', 3, D, '10:00', '11:30']);
  assert.deepEqual([t.calendarId, t.calendarEventId, t.status], [CAL, 'q1', 'open']);
  assert.ok(isEmpty(planSystemImport(a.s, ctx, CAL, [quest('q1', { stat: 'INT', rank: 'C', status: 'open' })])));
});

test('a quest keeps its checklist (an old «penalize» flag does no harm); a renamed open quest is updated', () => {
  const ctx = makeCtx(NIGHT);
  const a = run(makeState(), [quest('q1', { stat: 'DIS', rank: 'E', status: 'open', penalize: false, checklist: ['пол', 'стол'] })], ctx);
  const [t] = sys(a.s);
  assert.deepEqual(t.checklist?.map((c) => [c.text, c.done]), [['пол', false], ['стол', false]]);
  const b = run(a.s, [quest('q1', { stat: 'DIS', rank: 'E', status: 'open' }, { summary: 'Уборка 15 минут', start: { date: D }, end: { date: '2026-11-04' } })], ctx);
  const [u] = sys(b.s);
  assert.deepEqual([u.id, u.title, u.dueTime], [t.id, 'Уборка 15 минут', undefined]);
});

test('a cancelled quest removes an open task but keeps a done one', () => {
  const ctx = makeCtx(NIGHT);
  const a = run(makeState(), [quest('q1', { stat: 'INT', rank: 'C', status: 'open' }), quest('q2', { stat: 'STR', rank: 'D', status: 'open' })], ctx);
  const done = sys(a.s).find((t) => t.calendarEventId === 'q2')!;
  const s1 = applyChanges(a.s, completeTask(a.s, ctx, done.id).changes);
  const b = run(s1, [{ id: 'q1', status: 'cancelled' }, { id: 'q2', status: 'cancelled' }], ctx);
  assert.deepEqual(sys(b.s).map((t) => t.calendarEventId), ['q2']);
});

test('a System quest deleted in the app does not come back', () => {
  const ctx = makeCtx(NIGHT);
  const ev = quest('q1', { stat: 'INT', rank: 'C', status: 'open' });
  const a = run(makeState(), [ev], ctx);
  const s1 = applyChanges(a.s, deleteTask(a.s, ctx, sys(a.s)[0].id).changes);
  assert.ok(isEmpty(planSystemImport(s1, ctx, CAL, [ev])));
});

test('a quest written as done is completed once', () => {
  const ctx = makeCtx(NIGHT);
  const a = run(makeState(), [quest('q1', { stat: 'INT', rank: 'C', status: 'done' })], ctx);
  assert.equal(sys(a.s)[0].status, 'done');
  assert.equal(a.s.profile.totals.xp, 30);
  assert.ok(isEmpty(planSystemImport(a.s, ctx, CAL, [quest('q1', { stat: 'INT', rank: 'C', status: 'done' })])));
});

test('a report is stored; its done mark closes the quest and gives XP once over two syncs', () => {
  const ctx = makeCtx(NIGHT);
  const events = [quest('q1', { stat: 'INT', rank: 'C', status: 'open' }), report({ marks: { q1: 'done' } })];
  const a = run(makeState(), events, ctx);
  assert.equal(a.s.reports[D].n, 7);
  assert.equal(a.s.reports[D].sourceEventId, 'rep');
  assert.equal(sys(a.s)[0].status, 'done');
  assert.equal(a.s.profile.totals.xp, 30);
  assert.equal(a.o.events.filter((e) => e.type === 'QUEST_COMPLETED').length, 1);
  const b = run(a.s, events, ctx);
  assert.ok(isEmpty(b.o));
  assert.equal(b.s.profile.totals.xp, 30);
});

test('a failed mark never undoes a task done in the app; an open one is left for the day close', () => {
  const ctx = makeCtx(NIGHT);
  const a = run(makeState(), [quest('q1', { stat: 'INT', rank: 'C', status: 'open' }), quest('q2', { stat: 'STR', rank: 'D', status: 'open' })], ctx);
  const t1 = sys(a.s).find((t) => t.calendarEventId === 'q1')!;
  const s1 = applyChanges(a.s, completeTask(a.s, ctx, t1.id).changes);
  const b = run(s1, [report({ marks: { q1: 'failed', q2: 'failed' } })], ctx);
  assert.equal(b.s.tasks[t1.id].status, 'done');
  assert.equal(b.s.profile.totals.xp, 30);
  assert.equal(sys(b.s).find((t) => t.calendarEventId === 'q2')!.status, 'open'); // the day close fails it
});

test('marks for unknown quests are ignored without an error', () => {
  const a = run(makeState(), [report({ marks: { nope: 'done', gone: 'failed' } })]);
  assert.equal(a.s.reports[D].n, 7);
  assert.equal(a.s.profile.totals.xp, 0);
});

test('habitsDone ticks a Daily Quest habit by name, ignoring case', () => {
  const ctx = makeCtx(NIGHT);
  let s = makeState();
  s = applyChanges(s, createHabit(s, ctx, { title: 'Вода', stat: 'VIT', points: 2 }).changes);
  s = applyChanges(s, createHabit(s, ctx, { title: 'Зарядка', stat: 'STR', points: 2 }).changes);
  const water = Object.values(s.habits).find((h) => h.title === 'Вода')!;
  const ev = report({ habitsDone: ['вода', 'неизвестная'] });
  const a = run(s, [ev], ctx);
  assert.deepEqual(a.s.days[D].habitsDone, [water.id]);
  assert.ok(isEmpty(planSystemImport(a.s, ctx, CAL, [ev])));
});

test('a bonus becomes a done task of that day, once', () => {
  const ctx = makeCtx(NIGHT);
  const ev = report({ bonus: [{ title: 'Сдал зачёт', stat: 'INT', rank: 'B' }] });
  const a = run(makeState(), [ev], ctx);
  const [t] = sys(a.s);
  assert.deepEqual([t.title, t.status, t.dueDay, t.stat, t.points], ['Сдал зачёт', 'done', D, 'INT', 5]);
  assert.equal(a.s.profile.totals.xp, 50);
  const b = run(a.s, [ev], ctx);
  assert.ok(isEmpty(b.o));
});

test('a backfill report is stored as history: no tasks, awards or habit ticks', () => {
  const ctx = makeCtx(NIGHT);
  let s = makeState();
  s = applyChanges(s, createHabit(s, ctx, { title: 'Вода', stat: 'VIT', points: 2 }).changes);
  s = applyChanges(s, createTask(s, ctx, { kind: 'task', title: 'X', stat: 'INT', rank: 'C', dueDay: D, source: 'system', calendarEventId: 'q1' }).changes);
  const a = run(s, [report({ backfill: true, marks: { q1: 'done' }, habitsDone: ['Вода'], bonus: [{ title: 'Б', stat: 'STR', rank: 'E' }] })], ctx);
  assert.equal(a.s.reports[D].backfill, true);
  assert.equal(Object.keys(a.s.ledger).length, 0);
  assert.equal(Object.keys(a.s.tasks).length, 1);
  assert.equal(a.s.days[D], undefined);
});

test('a long System reply comes as its own record and is attached to the day report', () => {
  const text = '[System] '.repeat(1000);
  const a = run(makeState(), [record('rp', 'reply', { text }), report()]);
  assert.equal(a.s.reports[D].reply, text);
  const b = run(a.s, [report({ scores: { total: 5 } }), record('rp', 'reply', { text })]);
  assert.equal(b.s.reports[D].reply, text); // a re-sent report keeps the reply
  assert.equal(b.s.reports[D].scores.total, 5);
});

test('week and month summaries go to periods', () => {
  const a = run(makeState(), [
    record('w', 'week', { from: '2026-10-26', to: '2026-11-01', text: 'Неделя 1', highlights: ['сон'] }, '2026-11-01'),
    record('m', 'month', { from: '2026-10-01', to: '2026-10-31', text: 'Октябрь' }, '2026-10-31'),
  ]);
  assert.equal(a.s.periods['week-2026-10-26'].text, 'Неделя 1');
  assert.equal(a.s.periods['month-2026-10'].text, 'Октябрь');
  assert.equal(a.s.periods['month-2026-10'].sourceEventId, 'm');
});

test('an unreadable record shows in the day report with its raw text; the rest is imported', () => {
  const broken: CalEvent = { id: 'bad', summary: '📋 Отчёт', description: 'SYSTEM:report v1\n{"n":7,"date":"2026-11-03","story":"обре', start: { date: D }, end: { date: D } };
  const a = run(makeState(), [broken, quest('q1', { stat: 'INT', rank: 'C', status: 'open' })]);
  assert.match(a.s.reports[D].parseError!, /JSON/);
  assert.equal(a.s.reports[D].raw, broken.description);
  assert.equal(sys(a.s).length, 1);
  const b = run(a.s, [report(), broken]);
  assert.equal(b.s.reports[D].parseError, undefined); // a readable report wins over the broken one
  assert.equal(b.s.reports[D].n, 7);
});

test('events that are not from the System are skipped', () => {
  const a = run(makeState(), [{ id: 'x', summary: 'Встреча', description: 'обычное событие', start: { date: D }, end: { date: D } }]);
  assert.ok(isEmpty(a.o));
});

/* ---------- A quest moved in the app ---------- */
const MORNING = makeCtx(Date.UTC(2026, 10, 3, 6, 0)); // 2026-11-03 09:00 MSK, moving is still allowed
const only = (s: GameState) => { const [t, ...more] = sys(s); assert.equal(more.length, 0); return t; };
const when = (s: GameState) => { const { dueDay, dueTime, endTime } = only(s); return [dueDay, dueTime, endTime]; };
const at = (from: string, to: string, day = D): Partial<CalEvent> => ({ start: { dateTime: `${day}T${from}:00+03:00` }, end: { dateTime: `${day}T${to}:00+03:00` } });
const body = { stat: 'INT', rank: 'C', status: 'open' };

test('a quest put off in the app stays there after the next syncs', () => {
  const events = [quest('q1', body, at('10:00', '11:30'))];
  let s = run(makeState(), events, MORNING).s;
  s = applyChanges(s, rescheduleTask(s, MORNING, only(s).id, '2026-11-04').changes);
  for (let i = 0; i < 2; i++) s = run(s, events, MORNING).s;
  assert.deepEqual(when(s), ['2026-11-04', '10:00', '11:30']);
});

test('a new time or no date chosen in the app stays too; the rest of the quest is still updated', () => {
  const events = [quest('q1', body, at('10:00', '11:30'))];
  const first = run(makeState(), events, MORNING).s;
  const later = applyChanges(first, updateTask(first, MORNING, only(first).id, { dueTime: '15:00', endTime: '16:00' }).changes);
  const s = run(later, [quest('q1', { ...body, rank: 'B' }, { ...at('10:00', '11:30'), summary: 'Другое название' })], MORNING).s;
  assert.deepEqual(when(s), [D, '15:00', '16:00']);
  assert.equal(only(s).title, 'Другое название');
  assert.equal(only(s).rank, 'B');
  const undated = applyChanges(first, rescheduleTask(first, MORNING, only(first).id, undefined).changes);
  assert.deepEqual(when(run(undated, events, MORNING).s), [undefined, undefined, undefined]);
});

test('when Claude moves the event itself, the quest follows it, also after a move in the app', () => {
  let s = run(makeState(), [quest('q1', body, at('10:00', '11:30'))], MORNING).s;
  s = applyChanges(s, rescheduleTask(s, MORNING, only(s).id, '2026-11-04').changes);
  const moved = [quest('q1', body, at('12:00', '13:00', '2026-11-05'))];
  s = run(s, moved, MORNING).s;
  assert.deepEqual(when(s), ['2026-11-05', '12:00', '13:00']);
  s = applyChanges(s, rescheduleTask(s, MORNING, only(s).id, '2026-11-06').changes);
  assert.deepEqual(when(run(s, moved, MORNING).s), ['2026-11-06', '12:00', '13:00']);
});

test('quests imported before this rule: a later day is a move in the app, anything else comes from the event', () => {
  const events = [quest('q1', body, at('10:00', '11:30'))];
  const old = (patch: Partial<Task>): GameState => {
    const s = run(makeState(), events, MORNING).s;
    const { calendarWhen: _, ...t } = { ...only(s), ...patch };
    return { ...s, tasks: { [t.id]: t } };
  };
  assert.deepEqual(when(run(old({ dueDay: '2026-11-04' }), events, MORNING).s), ['2026-11-04', '10:00', '11:30']);
  assert.deepEqual(when(run(old({ dueDay: '2026-11-02' }), events, MORNING).s), [D, '10:00', '11:30']);
});

const guide = (body: object, day = D): CalEvent => ({ id: 'g1', summary: 'Памятка', description: formatSystemDescription('guide', body, 'памятка'), start: { date: day }, end: { date: day } });
const CARE = { title: 'Уход', words: '', parts: [{ name: 'Утро', text: 'Умыться — водой\nКрем' }, { name: 'Правила', text: 'Не тереть', note: 'Меньше средств', info: true }] };

test('a guide from the calendar is made once; edits made in the app stay until the event itself changes', () => {
  const ctx = makeCtx(NIGHT);
  const a = run(makeState(), [guide(CARE)], ctx);
  const [g] = Object.values(a.s.guides);
  assert.deepEqual([g.title, g.parts.map((p) => [p.name, p.steps.length, p.info]), g.parts[0].steps[0].amount], ['Уход', [['Утро', 2, undefined], ['Правила', 1, true]], 'водой']);
  assert.ok(isEmpty(planSystemImport(a.s, ctx, CAL, [guide(CARE)])));
  const edited = applyChanges(a.s, saveGuide(a.s, ctx, g.id, { title: 'Мой уход', words: '', parts: [{ id: g.parts[0].id, name: 'Утро', days: [], text: 'Крем', note: '' }] }).changes);
  assert.ok(isEmpty(planSystemImport(edited, ctx, CAL, [guide(CARE)])));
  const b = run(a.s, [guide({ ...CARE, parts: [{ name: 'Утро', text: 'Умыться — водой\nКрем\nSPF' }] })], ctx);
  const [u] = Object.values(b.s.guides);
  assert.deepEqual([u.id, u.parts.length, u.parts[0].steps.slice(0, 2)], [g.id, 1, g.parts[0].steps]);
});

test('a guide deleted in the app does not come back with the next sync, an undo returns it; a broken one is shown as unreadable', () => {
  const ctx = makeCtx(NIGHT);
  const a = run(makeState(), [guide(CARE)], ctx).s, [g] = Object.values(a.guides);
  const gone = applyChanges(a, deleteGuide(a, ctx, g.id).changes);
  assert.ok(isEmpty(planSystemImport(gone, ctx, CAL, [guide(CARE)])));
  const back = applyChanges(gone, restoreGuide(gone, ctx, g, []).changes);
  assert.deepEqual([Object.keys(back.guides), back.profile.settings.calendar.dismissed], [[g.id], []]);
  assert.match(run(makeState(), [guide({ title: 'Уход', parts: [{ name: 'Утро' }] })], ctx).s.reports[D].parseError!, /parts/);
});
