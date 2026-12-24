// Import plan for the «System» calendar (bridge spec §4.4). Pure: returns one Outcome.
// - quest  → a task with source 'system' (new, updated while open, removed when cancelled and still open).
//            A day or time changed in the app is kept until Claude moves the event itself;
// - report → reports[day]; its marks, habitsDone and bonus go through the normal game actions,
//            so XP is counted by the app's engine only. A task counts as done if it was ticked in the app
//            OR in the report; a report never undoes a tick. A `failed` mark leaves an open task for the
//            day close, which fails it;
// - reply  → attached to reports[day].reply; week / month → periods;
// - guide  → a guide («памятка»), made once and changed only when its event changes;
// - invalid → reports[day] with parseError and the raw text, unless a readable report for that day exists.
// Importing the same events again changes nothing.
import type { CalEvent } from '../calendar/sync';
import { eventWhen } from '../calendar/sync';
import { applyChanges, emptyChanges, emptyOutcome, GameError, mergeOutcomes, type Ctx, type GameState, type Outcome } from '../game/state';
import { completeTask, createTask } from '../game/actions';
import { saveGuide } from '../game/guides';
import { activeHabits, toggleHabit } from '../game/daily';
import { RANK_POINTS } from '../game/ranks';
import type { PeriodSummary, Report, Task } from '../game/types';
import { parseSystemEvent, type SystemRecord } from './protocol';

const ORDER: Record<SystemRecord['kind'], number> = { quest: 0, report: 1, invalid: 2, reply: 3, week: 4, month: 4, guide: 5, status: 9 };

/** JSON with sorted keys, so records compare by content. */
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
}
const clean = <T extends object>(o: T): T => JSON.parse(JSON.stringify(o));
type When = Pick<Task, 'dueDay' | 'dueTime' | 'endTime'>;
const whenKey = (w: When) => [w.dueDay, w.dueTime, w.endTime].join(' ').trim();
/** Was the open quest moved in the app, while its event stayed where it was? */
function movedInApp(t: Task, event: When): boolean {
  if (t.calendarWhen !== undefined) return t.calendarWhen === whenKey(event);
  return !t.dueDay || t.dueDay > event.dueDay!; // imported before calendarWhen was kept: a later day was chosen in the app
}
const bonusId = (eventId: string, title: string) => `${eventId}#bonus:${title.trim().toLowerCase()}`;

export function planSystemImport(s: GameState, ctx: Ctx, calendarId: string, events: CalEvent[]): Outcome {
  let cur = s;
  let acc = emptyOutcome();
  const step = (o: Outcome) => { cur = applyChanges(cur, o.changes); acc = mergeOutcomes(acc, o); };
  const put = (c: ReturnType<typeof emptyChanges>) => step({ changes: c, events: [] });
  const dismissed = new Set(s.profile.settings.calendar.dismissed ?? []);
  const taskByEvent = (eventId: string, system = true): Task | undefined =>
    Object.values(cur.tasks).find((t) => t.calendarEventId === eventId && (!system || t.source === 'system'));
  const complete = (t: Task | undefined) => { if (t && t.status !== 'done' && t.status !== 'archived') step(completeTask(cur, ctx, t.id)); };

  const byId = new Map(events.map((e) => [e.id, e]));
  const records: SystemRecord[] = [];
  for (const ev of events) {
    if (ev.status === 'cancelled') {
      const t = taskByEvent(ev.id);
      if (t && t.status === 'open') { const c = emptyChanges(); c.remove.tasks = [t.id]; put(c); }
      continue;
    }
    const r = parseSystemEvent(ev);
    if (r) records.push(r);
  }
  records.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);

  for (const r of records) {
    switch (r.kind) {
      case 'quest': {
        if (dismissed.has(r.eventId)) break;
        const w = eventWhen(byId.get(r.eventId)!);
        if (!w) break;
        const title = r.title || '(без названия)';
        const b = r.body;
        const existing = taskByEvent(r.eventId);
        if (!existing) {
          step(createTask(cur, ctx, {
            kind: 'task', title, stat: b.stat, rank: b.rank, ...w, source: 'system', calendarId, calendarEventId: r.eventId, calendarWhen: whenKey(w),
            checklist: b.checklist?.map((text, i) => ({ id: `c${i + 1}`, text, done: false })),
          }));
        } else if (existing.status === 'open') {
          const next: Task = { ...existing, title, stat: b.stat, rank: b.rank, points: RANK_POINTS[b.rank], calendarWhen: whenKey(w) };
          if (!movedInApp(existing, w)) {
            Object.assign(next, w);
            if (!w.dueTime) { delete next.dueTime; delete next.endTime; }
          }
          if (canon(next) !== canon(existing)) { const c = emptyChanges(); c.put.tasks = [next]; put(c); }
        }
        if (b.status === 'done') complete(taskByEvent(r.eventId));
        break;
      }
      case 'report': {
        const before = cur.reports[r.day];
        const report: Report = clean({ ...r.body, day: r.day, sourceEventId: r.eventId, reply: before && !before.parseError ? before.reply : undefined });
        if (canon(report) !== canon(before)) { const c = emptyChanges(); c.put.reports = [report]; put(c); }
        const b = r.body;
        if (b.backfill) break;
        for (const [eventId, mark] of Object.entries(b.marks ?? {})) {
          if (mark === 'done') complete(taskByEvent(eventId, false));
          // 'failed': an open task stays open until the day close fails it; a done one stays done.
        }
        const wanted = new Set((b.habitsDone ?? []).map((h) => h.trim().toLowerCase()));
        for (const h of activeHabits(cur)) {
          if (!wanted.has(h.title.trim().toLowerCase()) || cur.days[r.day]?.habitsDone.includes(h.id)) continue;
          try { step(toggleHabit(cur, ctx, h.id, r.day)); } catch (e) { if (!(e instanceof GameError)) throw e; /* day closed or in the future */ }
        }
        for (const bonus of b.bonus ?? []) {
          const id = bonusId(r.eventId, bonus.title);
          if (taskByEvent(id) || dismissed.has(id)) continue;
          step(createTask(cur, ctx, { kind: 'task', title: bonus.title, stat: bonus.stat, rank: bonus.rank, dueDay: r.day, source: 'system', calendarId, calendarEventId: id }));
          complete(taskByEvent(id));
        }
        break;
      }
      case 'invalid': {
        const before = cur.reports[r.day];
        if (before && !before.parseError) break;
        const report: Report = { n: 0, date: r.day, day: r.day, scores: {}, sourceEventId: r.eventId, parseError: r.reason, raw: r.raw };
        if (canon(report) !== canon(before)) { const c = emptyChanges(); c.put.reports = [report]; put(c); }
        break;
      }
      case 'reply': {
        const before = cur.reports[r.day];
        if (!before || before.parseError || before.reply === r.body.text) break; // waits for its report (next sync)
        const c = emptyChanges(); c.put.reports = [{ ...before, reply: r.body.text }]; put(c);
        break;
      }
      case 'week':
      case 'month': {
        const id = r.kind === 'week' ? `week-${r.body.from}` : `month-${r.body.from.slice(0, 7)}`;
        const period: PeriodSummary = clean({ ...r.body, id, sourceEventId: r.eventId });
        if (canon(period) !== canon(cur.periods[id])) { const c = emptyChanges(); c.put.periods = [period]; put(c); }
        break;
      }
      case 'guide': {
        const sig = canon(r.body), was = Object.values(cur.guides).find((g) => g.sourceEventId === r.eventId);
        if (dismissed.has(r.eventId) || was?.sourceSig === sig) break;
        const o = saveGuide(cur, ctx, was?.id ?? null, { title: r.body.title, words: r.body.words ?? '',
          parts: r.body.parts.map((p) => ({ id: was?.parts.find((x) => x.name === p.name.trim())?.id, name: p.name, days: p.days ?? [], text: p.text, note: p.note ?? '', info: p.info === true })) });
        o.changes.put.guides = o.changes.put.guides!.map((g) => ({ ...g, sourceEventId: r.eventId, sourceSig: sig }));
        step(o);
        break;
      }
      case 'status':
        break; // written by the app itself
    }
  }
  return acc;
}
