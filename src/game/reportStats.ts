// Numbers for the «Отчёты» screen: counts and averages over the evening reports of a period.
import type { GameState } from './state';
import type { DayKey, Report } from './types';
import { addDays } from './time';

export interface ReportStats {
  /** Readable reports in the period (records with `parseError` are not counted). */
  count: number;
  /** Consecutive days with a report, counted back from the last report of the period. */
  streak: number;
  avgSleep: number | null;
  avgTotal: number | null;
  best?: DayKey;
  worst?: DayKey;
  /** XP earned in the period (ledger, reverts included). */
  xp: number;
}

export const isReadable = (r: Report | undefined): r is Report => !!r && !r.parseError;

const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Readable reports with `from <= day <= to`, oldest first. */
export function reportsIn(s: GameState, from: DayKey, to: DayKey): Report[] {
  return Object.values(s.reports).filter((r) => isReadable(r) && r.day >= from && r.day <= to).sort((a, b) => (a.day < b.day ? -1 : 1));
}

export function reportStats(s: GameState, from: DayKey, to: DayKey): ReportStats {
  const rs = reportsIn(s, from, to);
  const xp = Object.values(s.ledger).filter((e) => e.day >= from && e.day <= to).reduce((sum, e) => sum + e.xp, 0);
  let streak = 0;
  if (rs.length) {
    for (let d = rs[rs.length - 1].day; d >= from && isReadable(s.reports[d]); d = addDays(d, -1)) streak++;
  }
  const out: ReportStats = {
    count: rs.length,
    streak,
    avgSleep: mean(rs.map((r) => r.sleep?.hours).filter(num)),
    avgTotal: mean(rs.map((r) => r.scores?.total).filter(num)),
    xp,
  };
  for (const r of rs) {
    const t = r.scores?.total;
    if (!num(t)) continue;
    if (out.best === undefined || t > s.reports[out.best].scores.total!) out.best = r.day;
    if (out.worst === undefined || t < s.reports[out.worst].scores.total!) out.worst = r.day;
  }
  return out;
}

/** Average day total of each month of `year` (index 0 = January), `null` when the month has no totals. */
export function monthTotals(s: GameState, year: number): (number | null)[] {
  return Array.from({ length: 12 }, (_, i) => {
    const m = `${year}-${String(i + 1).padStart(2, '0')}`;
    return reportStats(s, `${m}-01`, `${m}-31`).avgTotal;
  });
}
