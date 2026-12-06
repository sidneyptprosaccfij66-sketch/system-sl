import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../../src/app/engine';
import { createMemoryStore, createMemoryRepo } from '../../src/data/memoryRepo';
import { createTask, updateProfile } from '../../src/game/actions';
import { runSync } from '../../src/calendar/runSync';
import { formatSystemDescription } from '../../src/bridge/protocol';
import type { CalendarApi, CalendarListItem } from '../../src/calendar/api';
import type { CalEvent, EventBody } from '../../src/calendar/sync';

test('one failing calendar call does not stop the rest of the sync', async () => {
  let n = 0;
  const e = createEngine(createMemoryRepo(createMemoryStore()), { clock: () => Date.UTC(2026, 10, 3, 9), rng: () => 0.5, newId: () => `i${++n}` });
  await e.boot('Никита');
  await e.run((s, c) => updateProfile(s, c, { settings: { calendar: { connected: true, questsCalendarId: 'q', systemCalendarId: 'sys', imports: [{ calendarId: 'uni', name: 'Пары', penalize: false }] } } }));
  await e.run((s, c) => createTask(s, c, { kind: 'task', title: 'Плохое', stat: 'DIS', rank: 'D', dueDay: '2026-11-03' }));
  await e.run((s, c) => createTask(s, c, { kind: 'task', title: 'Хорошее', stat: 'DIS', rank: 'D', dueDay: '2026-11-04' }));
  const inserted: string[] = [];
  const api = {
    listCalendars: async () => [],
    createCalendar: async () => 'q',
    listEvents: async (cal: string) => cal === 'uni' ? [{ id: 'ev', status: 'confirmed', summary: 'Пара: БД', start: { dateTime: '2026-11-04T12:00:00+03:00' }, end: { dateTime: '2026-11-04T13:30:00+03:00' } }] : [],
    insertEvent: async (_c: string, ev: { summary: string }) => { if (ev.summary === 'Плохое') throw new Error('Calendar API 400'); inserted.push(ev.summary); return { id: `id-${ev.summary}` }; },
    patchEvent: async () => ({ id: 'x' }),
    deleteEvent: async () => {},
  } as unknown as CalendarApi;
  const failures = await runSync(e, api);
  assert.deepEqual(inserted, ['Хорошее', '📊 Status']);
  assert.equal(failures.length, 1);
  assert.ok(Object.values(e.getState()!.tasks).some((t) => t.source === 'calendar' && t.title === 'Пара: БД'));
  assert.ok(e.getState()!.profile.settings.calendar.lastSyncAt);
});

/** A fake Calendar API that remembers calendars and events. */
function fakeApi(systemEvents: CalEvent[] = []) {
  const calendars: CalendarListItem[] = [];
  const events = new Map<string, { cal: string; body: EventBody }>();
  const log = { created: [] as string[], lists: [] as { cal: string; timeMin: string; timeMax: string }[], inserted: [] as { cal: string; body: EventBody }[], patched: [] as { cal: string; id: string; body: EventBody }[] };
  let n = 0;
  const api = {
    listCalendars: async () => calendars,
    createCalendar: async (summary: string) => { const id = `cal-${summary}`; calendars.push({ id, summary, accessRole: 'owner' }); log.created.push(summary); return id; },
    listEvents: async (cal: string, timeMin: string, timeMax: string) => { log.lists.push({ cal, timeMin, timeMax }); return cal === 'cal-System' ? systemEvents : []; },
    insertEvent: async (cal: string, body: EventBody) => { const id = `ev${++n}`; events.set(id, { cal, body }); log.inserted.push({ cal, body }); return { id }; },
    patchEvent: async (cal: string, id: string, body: EventBody) => { if (!events.has(id)) throw new Error('Calendar API 404: not found'); events.set(id, { cal, body }); log.patched.push({ cal, id, body }); return { id }; },
    deleteEvent: async (_c: string, id: string) => { events.delete(id); },
  };
  return { api: api as unknown as CalendarApi, log, events, calendars };
}

async function engineAt(now: { t: number }) {
  let n = 0;
  const e = createEngine(createMemoryRepo(createMemoryStore()), { clock: () => now.t, rng: () => 0.5, newId: () => `i${++n}` });
  await e.boot('Никита');
  return e;
}

test('sync creates the «System» calendar once and reads it from −45 to +14 days', async () => {
  const now = { t: Date.UTC(2026, 11, 6, 9) }; // 2026-12-06 12:00 MSK
  const e = await engineAt(now);
  const { api, log } = fakeApi();
  await runSync(e, api);
  await runSync(e, api);
  assert.deepEqual(log.created, ['Quests', 'System']);
  assert.equal(e.getState()!.profile.settings.calendar.systemCalendarId, 'cal-System');
  const read = log.lists.find((l) => l.cal === 'cal-System')!;
  assert.equal(read.timeMin, '2026-10-21T21:00:00.000Z'); // 2026-10-22 00:00 MSK
  assert.equal(read.timeMax, '2026-12-20T21:00:00.000Z'); // 2026-12-21 00:00 MSK (end of +14 days)
});

test('an existing «System» calendar is reused', async () => {
  const e = await engineAt({ t: Date.UTC(2026, 11, 6, 9) });
  const { api, log, calendars } = fakeApi();
  calendars.push({ id: 'mine', summary: 'System', accessRole: 'owner' });
  await runSync(e, api);
  assert.deepEqual(log.created, ['Quests']);
  assert.equal(e.getState()!.profile.settings.calendar.systemCalendarId, 'mine');
});

test('System events are imported into the game', async () => {
  const e = await engineAt({ t: Date.UTC(2026, 11, 6, 9) });
  const quest: CalEvent = { id: 'q1', summary: 'Уборка 15 минут', description: formatSystemDescription('quest', { stat: 'DIS', rank: 'E', status: 'open' }), start: { date: '2026-12-06' }, end: { date: '2026-12-07' } };
  const { api } = fakeApi([quest]);
  await runSync(e, api);
  const t = Object.values(e.getState()!.tasks).find((x) => x.source === 'system')!;
  assert.deepEqual([t.title, t.calendarId, t.dueDay], ['Уборка 15 минут', 'cal-System', '2026-12-06']);
});

test('a report that arrives at night closes its day during the sync', async () => {
  const now = { t: Date.UTC(2026, 11, 6, 9) }; // 2026-12-06 12:00 MSK
  const e = await engineAt(now);
  const quest: CalEvent = { id: 'q1', summary: 'Зал', description: formatSystemDescription('quest', { stat: 'STR', rank: 'B', status: 'open' }), start: { date: '2026-12-06' }, end: { date: '2026-12-07' } };
  const report: CalEvent = { id: 'r1', summary: '📋 Отчёт', description: formatSystemDescription('report', { n: 7, date: '2026-12-06', scores: { total: 5 } }), start: { date: '2026-12-06' }, end: { date: '2026-12-07' } };
  const { api } = fakeApi([quest, report]);
  now.t = Date.UTC(2026, 11, 6, 22, 30); // 2026-12-07 01:30 MSK
  await runSync(e, api);
  const s = e.getState()!;
  assert.equal(s.days['2026-12-06'].evaluatedBy, 'report');
  assert.equal(Object.values(s.tasks).find((t) => t.calendarEventId === 'q1')!.status, 'failed');
  assert.equal(Object.values(s.penalties).length, 1);
});

test('the status event is inserted, then patched, and moves to the new day', async () => {
  const now = { t: Date.UTC(2026, 11, 6, 9) };
  const e = await engineAt(now);
  const { api, log } = fakeApi();
  await runSync(e, api);
  const st = log.inserted.filter((i) => i.cal === 'cal-System');
  assert.equal(st.length, 1);
  assert.equal(st[0].body.summary, '📊 Status');
  assert.deepEqual(st[0].body.start, { date: '2026-12-06' });
  const id = e.getState()!.profile.settings.calendar.statusEventId!;
  assert.ok(id);
  now.t = Date.UTC(2026, 11, 7, 9);
  await runSync(e, api);
  assert.equal(log.inserted.filter((i) => i.cal === 'cal-System').length, 1);
  const last = log.patched.at(-1)!;
  assert.deepEqual([last.cal, last.id, last.body.start], ['cal-System', id, { date: '2026-12-07' }]);
});

test('a status event deleted in the calendar is inserted again', async () => {
  const e = await engineAt({ t: Date.UTC(2026, 11, 6, 9) });
  const { api, log, events } = fakeApi();
  await runSync(e, api);
  events.clear();
  await runSync(e, api);
  assert.equal(log.inserted.filter((i) => i.cal === 'cal-System').length, 2);
  assert.notEqual(e.getState()!.profile.settings.calendar.statusEventId, 'ev1');
});
