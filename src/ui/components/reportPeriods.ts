// Period ranges of the «Отчёты» screen: Monday–Sunday weeks, calendar months and years.
import type { GameState } from '../../game/state';
import type { DayKey } from '../../game/types';
import { addDays, daysInMonth } from '../../game/time';
import { isReadable } from '../../game/reportStats';
import { weekStart } from './format';
import type { Period } from './PeriodTabs';

export interface Range { from: DayKey; to: DayKey }

export const monthStart = (day: DayKey): DayKey => `${day.slice(0, 7)}-01`;
export const monthEnd = (day: DayKey): DayKey => `${day.slice(0, 7)}-${String(daysInMonth(day)).padStart(2, '0')}`;

export function periodRange(p: Period, anchor: DayKey): Range {
  if (p === 'day') return { from: anchor, to: anchor };
  if (p === 'week') { const from = weekStart(anchor); return { from, to: addDays(from, 6) }; }
  if (p === 'month') return { from: monthStart(anchor), to: monthEnd(anchor) };
  return { from: `${anchor.slice(0, 4)}-01-01`, to: `${anchor.slice(0, 4)}-12-31` };
}

const shiftMonths = (day: DayKey, n: number): DayKey => {
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, '0')}-01`;
};

/** The anchor of the previous (`dir = -1`) or next (`dir = 1`) period. */
export function shiftPeriod(p: Period, anchor: DayKey, dir: 1 | -1): DayKey {
  if (p === 'day') return addDays(anchor, dir);
  if (p === 'week') return addDays(weekStart(anchor), 7 * dir);
  if (p === 'month') return shiftMonths(anchor, dir);
  return shiftMonths(anchor, 12 * dir);
}

/** Day of the first readable report, if any. */
export function firstReportDay(s: GameState): DayKey | undefined {
  let first: DayKey | undefined;
  for (const r of Object.values(s.reports)) if (isReadable(r) && (!first || r.day < first)) first = r.day;
  return first;
}

/** «Неделя N»: weeks are counted from the week of the first evening report; 0 = before it. */
export function weekNumber(s: GameState, day: DayKey): number {
  const first = firstReportDay(s);
  if (!first) return 0;
  const a = Date.parse(weekStart(first)), b = Date.parse(weekStart(day));
  return Math.max(0, Math.round((b - a) / (7 * 86400e3)) + 1);
}
