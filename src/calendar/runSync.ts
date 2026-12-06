// Executes a calendar sync: export tasks to "Quests", import selected calendars, then the bridge:
// read the «System» calendar (quests, reports, summaries from Claude) and publish the status snapshot there.
import type { Engine } from '../app/engine';
import { updateProfile } from '../game/actions';
import { todayKey } from '../game/state';
import { addDays, localTime } from '../game/time';
import type { CalendarSettings } from '../game/types';
import { planSystemImport } from '../bridge/importSystem';
import { TZ, clearPendingDeletes, markExported, planExport, planImport, statusEventBody } from './sync';
import type { CalendarApi } from './api';

/** Read window of the «System» calendar: late and batched reports still arrive. */
export const SYSTEM_PAST_DAYS = 45;
export const SYSTEM_FUTURE_DAYS = 14;

const saveCalendar = (engine: Engine, patch: Partial<CalendarSettings>) =>
  engine.run((s, c) => updateProfile(s, c, { settings: { calendar: { ...s.profile.settings.calendar, ...patch } } }));

async function ensureCalendar(engine: Engine, api: CalendarApi, summary: string, key: 'questsCalendarId' | 'systemCalendarId'): Promise<string> {
  const cal = engine.getState()!.profile.settings.calendar;
  if (cal[key]) return cal[key]!;
  const existing = (await api.listCalendars()).find((c) => c.summary === summary && c.accessRole === 'owner');
  const id = existing?.id ?? (await api.createCalendar(summary));
  await saveCalendar(engine, { connected: true, [key]: id });
  return id;
}
export const ensureQuestsCalendar = (engine: Engine, api: CalendarApi) => ensureCalendar(engine, api, 'Quests', 'questsCalendarId');
/** The bridge calendar «System»: Claude writes into it, the app reads it (created on first sync). */
export const ensureSystemCalendar = (engine: Engine, api: CalendarApi) => ensureCalendar(engine, api, 'System', 'systemCalendarId');

/** Runs every operation independently; returns human-readable failures (empty = all good). */
export async function runSync(engine: Engine, api: CalendarApi): Promise<string[]> {
  const failures: string[] = [];
  const attempt = async (what: string, fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { failures.push(`${what}: ${e instanceof Error ? e.message : String(e)}`); }
  };
  const questsId = await ensureQuestsCalendar(engine, api);
  const deleted: string[] = [];
  for (const op of planExport(engine.getState()!)) {
    const title = op.taskId ? engine.getState()!.tasks[op.taskId]?.title ?? op.taskId : op.op === 'delete' ? op.eventId : '';
    if (op.op === 'insert') {
      await attempt(title, async () => {
        const r = await api.insertEvent(questsId, op.event);
        await engine.run((s, c) => markExported(s, c, op.taskId, r.id, op.event));
      });
    } else if (op.op === 'patch') {
      await attempt(title, async () => {
        await api.patchEvent(questsId, op.eventId, op.event);
        await engine.run((s, c) => markExported(s, c, op.taskId, op.eventId, op.event));
      });
    } else {
      await attempt(title, async () => {
        await api.deleteEvent(questsId, op.eventId);
        if (op.taskId) await engine.run((s, c) => markExported(s, c, op.taskId!, undefined));
        else deleted.push(op.eventId);
      });
    }
  }
  if (deleted.length) await engine.run((s, c) => clearPendingDeletes(s, c, deleted));
  const now = engine.now();
  const timeMin = new Date(now).toISOString();
  const timeMax = new Date(now + 14 * 86400e3).toISOString();
  for (const imp of engine.getState()!.profile.settings.calendar.imports) {
    await attempt(imp.name, async () => {
      const events = await api.listEvents(imp.calendarId, timeMin, timeMax);
      await engine.run((s, c) => planImport(s, c, imp.calendarId, events, imp.penalize));
    });
  }
  await attempt('System', async () => {
    const systemId = await ensureSystemCalendar(engine, api);
    const today = todayKey(engine.getState()!, now);
    const from = new Date(localTime(addDays(today, -SYSTEM_PAST_DAYS), '00:00', TZ)).toISOString();
    const to = new Date(localTime(addDays(today, SYSTEM_FUTURE_DAYS + 1), '00:00', TZ)).toISOString();
    const events = await api.listEvents(systemId, from, to);
    await engine.run((s, c) => planSystemImport(s, c, systemId, events));
    await engine.tick(); // a report that just arrived closes its day (and may issue the penalty)
    await publishStatus(engine, api, systemId);
  });
  await saveCalendar(engine, { lastSyncAt: now });
  return failures;
}

/** Inserts the status event once, then patches it (moving it to today); re-inserts it if it was deleted. */
async function publishStatus(engine: Engine, api: CalendarApi, systemId: string): Promise<void> {
  const body = statusEventBody(engine.getState()!, engine.now());
  const known = engine.getState()!.profile.settings.calendar.statusEventId;
  if (known) {
    try { await api.patchEvent(systemId, known, body); return; } catch (e) { if (!/ 404| 410/.test(String(e))) throw e; }
  }
  const r = await api.insertEvent(systemId, body);
  await saveCalendar(engine, { statusEventId: r.id });
}
