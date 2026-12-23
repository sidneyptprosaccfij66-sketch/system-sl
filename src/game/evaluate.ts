// Closing past days: what was not done is marked as failed. Nothing is taken away for it.
import type { DayKey, Task } from './types';
import { type Ctx, type GameState, type Outcome, GameError, applyChanges, emptyChanges, emptyOutcome, mergeOutcomes, todayKey } from './state';
import { addDays, daysBetween, localTime, monthOf } from './time';
import { newDayRecord } from './daily';

export class SickLimitError extends GameError { constructor(n: number) { super('SICK_LIMIT', `Больничных в этом месяце больше нет (лимит ${n})`); } }

/** Without an evening report, day D is closed at this moment: 18:00 of D+1 (bridge spec §6). */
export const DAY_DEADLINE = '18:00';
export const dayDeadline = (day: DayKey, tz: string): number => localTime(addDays(day, 1), DAY_DEADLINE, tz);

/** A readable report for the day has arrived (an unreadable record does not count). */
export const hasReport = (s: GameState, day: DayKey): boolean => Boolean(s.reports?.[day] && !s.reports[day].parseError);

/** Day D can be closed now: it already is, its report is in, or the next-day deadline has passed. */
export function canCloseDay(s: GameState, day: DayKey, now: number): boolean {
  return Boolean(s.days[day]?.evaluated) || hasReport(s, day) || now >= dayDeadline(day, s.profile.settings.timezone);
}

/**
 * Closes past days in order. A day closes when its evening report is in, or at 18:00 the next day;
 * the first day that cannot close yet stops the loop (lastEvaluatedDay stays before it), so its tasks
 * remain open and can still be ticked. A history (backfill) report closes its day and leaves its tasks alone.
 */
export function evaluatePending(s: GameState, ctx: Ctx): Outcome {
  const today = todayKey(s, ctx.now);
  const start = s.profile.lastEvaluatedDay ? addDays(s.profile.lastEvaluatedDay, 1) : s.profile.firstDay;
  let cur = s;
  let acc = emptyOutcome();
  const step = (o: Outcome) => { cur = applyChanges(cur, o.changes); acc = mergeOutcomes(acc, o); };
  for (const day of daysBetween(start, today)) {
    if (!canCloseDay(cur, day, ctx.now)) break;
    if (!cur.days[day]?.evaluated) {
      const byReport = hasReport(cur, day);
      const history = byReport && cur.reports[day].backfill === true;
      const c = emptyChanges();
      c.put.tasks = history ? [] : Object.values(cur.tasks).filter((t) => t.dueDay === day && t.status === 'open').map((t): Task => ({ ...t, status: 'failed' }));
      c.put.days = [{ ...(cur.days[day] ?? newDayRecord(day)), evaluated: true, evaluatedBy: byReport ? 'report' : 'deadline' }];
      step({ changes: c, events: [] });
    }
    step({ changes: { ...emptyChanges(), profile: { ...cur.profile, lastEvaluatedDay: day } }, events: [] });
  }
  return acc;
}

export function sickDaysUsed(s: GameState, month: string): number {
  return Object.values(s.days).filter((d) => d.sick && monthOf(d.day) === month).length;
}

/** Toggles a sick day for a not-yet-evaluated day within the monthly limit. */
export function markSick(s: GameState, ctx: Ctx, day: DayKey): Outcome {
  const rec = s.days[day] ?? newDayRecord(day);
  if (rec.evaluated) throw new GameError('DAY_CLOSED', 'Этот день уже подведён');
  if (day > todayKey(s, ctx.now)) throw new GameError('FUTURE_DAY', 'Больничный можно взять только на сегодня');
  const limit = s.profile.settings.sickDaysPerMonth;
  if (!rec.sick && sickDaysUsed(s, monthOf(day)) >= limit) throw new SickLimitError(limit);
  const c = emptyChanges();
  c.put.days = [{ ...rec, sick: !rec.sick }];
  return { changes: c, events: [] };
}
