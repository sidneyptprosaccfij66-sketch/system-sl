import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoState } from '../../src/app/demo';
import { deleteTask, rescheduleTask, restoreTask } from '../../src/game/actions';
import { applyChanges, type GameState } from '../../src/game/state';
import { addDays } from '../../src/game/time';
import type { Report, Task } from '../../src/game/types';
import { reviewTasks } from '../../src/game/daily';
import { links, practice, reminders, statPoints, toReview } from '../../src/game/insights';

const at = (time: string, day = '2026-12-06') => Date.parse(`${day}T${time}:00+03:00`);
const ctx = (now: number) => ({ now, newId: () => 'x', rng: () => 0.5 });
const demo = (edit: (t: Task) => Partial<Task> = () => ({})): GameState => {
  const s = createDemoState(at('08:30'));
  return { ...s, tasks: Object.fromEntries(Object.entries(s.tasks).map(([id, t]) => [id, { ...t, createdAt: at('20:00', '2026-12-05'), ...edit(t) }])) };
};
const titles = (list: Task[]) => list.map((t) => t.title.split(':')[0]);

test('the review asks about open tasks of today until noon', () => {
  const s = demo();
  assert.deepEqual(titles(toReview(s, at('08:30'))), ['Лаба по ИСиТ', 'Тренировка', 'Позвонить родителям', 'Разобрать стол и вынести мусор']);
  assert.equal(toReview(s, at('11:59')).length, 4);
  assert.equal(toReview(s, at('12:00')).length, 0);
  const lab = toReview(s, at('08:30'))[0];
  const seen = applyChanges(s, reviewTasks(s, ctx(at('08:30')), [lab.id]).changes);
  assert.equal(toReview(seen, at('08:30')).length, 3);
});
test('the review skips what was added today by hand, but not quests of the System', () => {
  assert.equal(toReview(demo(() => ({ createdAt: at('08:00') })), at('08:30')).length, 0);
  assert.equal(toReview(demo((t) => ({ createdAt: at('08:00'), source: t.source === 'manual' ? 'system' : t.source })), at('08:30')).length, 4);
});
test('what was looked at is kept in the record of the day, next to its habits', () => {
  const s = demo(), c = ctx(at('08:30')), [a, b] = toReview(s, c.now), before = s.days['2026-12-06'];
  let next = applyChanges(s, reviewTasks(s, c, [a.id]).changes);
  next = applyChanges(next, reviewTasks(next, c, [a.id, b.id]).changes);
  assert.deepEqual(next.days['2026-12-06'], { ...before, reviewed: [a.id, b.id] });
  // Put off to tomorrow, it is asked about again tomorrow.
  const moved = applyChanges(next, rescheduleTask(next, c, a.id, '2026-12-07').changes);
  assert.deepEqual(toReview(moved, at('08:30', '2026-12-07')).map((t) => t.id), [a.id]);
});
test('a deleted task comes back as it was, together with its calendar event', () => {
  for (const source of ['manual', 'calendar', 'system'] as const) {
    const s = demo((t) => ({ source, calendarEventId: `ev-${t.id}`, calendarSig: 'sig' })), task = Object.values(s.tasks)[0], c = ctx(at('08:30'));
    const gone = applyChanges(s, deleteTask(s, c, task.id).changes);
    assert.equal(gone.tasks[task.id], undefined);
    const back = applyChanges(gone, restoreTask(gone, c, task).changes), cal = back.profile.settings.calendar;
    assert.deepEqual(back.tasks[task.id], task);
    assert.deepEqual([...(cal.pendingDeletes ?? []), ...(cal.dismissed ?? [])], []);
  }
});
test('an event already deleted in Google is created anew', () => {
  const s = demo((t) => ({ calendarEventId: `ev-${t.id}`, calendarSig: 'sig' })), task = Object.values(s.tasks)[0], c = ctx(at('08:30'));
  const gone = applyChanges(s, deleteTask(s, c, task.id).changes);
  gone.profile.settings.calendar.pendingDeletes = [];
  const back = applyChanges(gone, restoreTask(gone, c, task).changes).tasks[task.id];
  assert.equal(back.calendarEventId, undefined);
  assert.equal(back.calendarSig, undefined);
});
test('practice counts finished tasks of the skill', () => {
  const s = demo((t) => (t.stat === 'INT' ? { skillId: 'en', status: 'done', completedAt: at('19:00', '2026-12-04') } : {}));
  assert.deepEqual(practice(s, 'en'), { count: 3, last: '2026-12-04' });
  assert.deepEqual(practice(s, 'other'), { count: 0, last: undefined });
});
test('reminders: ten minutes before a task', () => {
  const s = demo();
  assert.deepEqual(reminders(s, at('17:49')), []);
  assert.deepEqual(reminders(s, at('17:50')).map((r) => [r.task.title.slice(0, 10), r.minutes]), [['Тренировка', 10]]);
  assert.deepEqual(reminders(s, at('18:00')), []);
});
test('points by stat keep the order and include what was taken back', () => {
  const s = demo(), e = { at: 0, day: '2026-12-06', kind: 'task' as const, xp: 0, multiplier: 1 as const };
  s.ledger = { a: { ...e, id: 'a', stat: 'INT', points: 5 }, b: { ...e, id: 'b', stat: 'INT', points: -2 }, c: { ...e, id: 'c', stat: 'STR', points: 9, day: '2026-11-01' } };
  assert.deepEqual(statPoints(s, '2026-11-30', '2026-12-06').map(([, n]) => n), [0, 0, 3, 0, 0, 0]);
});

const reports = (n: number, mark: (i: number, slept: boolean) => number): GameState => {
  const s = demo();
  s.reports = Object.fromEntries(Array.from({ length: n }, (_, i): [string, Report] => {
    const day = addDays('2026-12-05', -i), slept = i % 2 === 0, m = mark(i, slept);
    return [day, { n: n - i, date: day, day, sourceEventId: day, sleep: { bed: '00:00', wake: '08:00', hours: slept ? 8.5 : 6.5, score: 5 }, scores: { productivity: m, energy: 5, mood: 'ровное' } }];
  }));
  return s;
};
const wave = (i: number) => (i * 7) % 3; // 0…2, the same on both sides
test('links need a month of reports', () => {
  assert.deepEqual(links(reports(27, (i, ok) => wave(i) + (ok ? 5 : 3)), '2026-12-06'), { count: 27, found: [] });
});
test('a clear difference is found, its size and side are right', () => {
  const [link, ...rest] = links(reports(36, (i, ok) => wave(i) + (ok ? 5 : 3)), '2026-12-06').found;
  assert.deepEqual(rest, []);
  assert.deepEqual([link.when, link.what, Math.round(link.diff)], ['После 8 часов сна', 'продуктивность', 2]);
  assert.ok(links(reports(36, (i, ok) => wave(i) + (ok ? 3 : 5)), '2026-12-06').found[0].diff < 0);
});
test('noise is not a link', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let found = 0;
  for (let i = 0; i < 200; i++) found += links(reports(40, () => 1 + Math.floor(random() * 10)), '2026-12-06').found.length;
  assert.ok(found <= 4, `${found} of 200`);
});
test('a report with a sleep mark but no hours takes no side in the «8 часов сна» link', () => {
  const build = (extra: number) => {
    const s = demo();
    const rs = Array.from({ length: 30 + extra }, (_, i) => {
      const day = addDays('2026-12-06', -i), slept = i % 2 === 0;
      return [day, i < 30
        ? { n: 1, date: day, day, sourceEventId: day, sleep: { bed: '00:00', wake: '08:00', hours: slept ? 8.5 : 6.5, score: 5 }, scores: { energy: slept ? 7 : 4 } }
        : { n: 1, date: day, day, sourceEventId: day, sleep: { hours: null, score: 3 }, scores: { energy: 10 } }];
    });
    return links({ ...s, reports: Object.fromEntries(rs) }, '2026-12-06').found;
  };
  assert.equal(build(0).length, 1);
  assert.deepEqual(build(20), build(0));
});
