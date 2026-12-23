// Daily quest: habit checks, full-set bonus and 7-day streaks (spec §4.2).
import type { DayKey, DayRecord, GameEvent } from './types';
import { type Ctx, type GameState, type Outcome, GameError, applyChanges, emptyChanges, mergeOutcomes, todayKey } from './state';
import { award, revert, toOutcome } from './awards';
import { addDays } from './time';
import { NotFoundError } from './actions';

export const DAILY_BONUS = 3;
export const STREAK_BONUS = 5;
export const STREAK_EVERY = 7;

export const newDayRecord = (day: DayKey): DayRecord => ({ day, habitsDone: [], sick: false, evaluated: false, habitLedger: {}, streakLedger: {} });
export const activeHabits = (s: GameState) => Object.values(s.habits).filter((h) => h.active).sort((a, b) => a.order - b.order);

/** The morning review: these tasks stay for today. */
export function reviewTasks(s: GameState, ctx: Ctx, ids: string[]): Outcome {
  const day = todayKey(s, ctx.now), rec = s.days[day] ?? newDayRecord(day), c = emptyChanges();
  c.put.days = [{ ...rec, reviewed: [...new Set([...(rec.reviewed ?? []), ...ids])] }];
  return { changes: c, events: [] };
}

/** Consecutive days ending at `day` with the habit done; sick days are skipped (neither break nor count). */
export function streakLength(s: GameState, habitId: string, day: DayKey): number {
  let n = 0;
  for (let d = day; d >= s.profile.firstDay; d = addDays(d, -1)) {
    const rec = s.days[d];
    if (rec?.sick) continue;
    if (!rec?.habitsDone.includes(habitId)) break;
    if (d !== day && rec.streaks?.[habitId] !== undefined) return n + rec.streaks[habitId];
    n++;
  }
  return n;
}

export function toggleHabit(s: GameState, ctx: Ctx, habitId: string, day: DayKey): Outcome {
  const habit = s.habits[habitId];
  if (!habit) throw new NotFoundError('Привычка');
  const today = todayKey(s, ctx.now);
  const rec0 = s.days[day] ?? newDayRecord(day);
  if (day > today) throw new GameError('FUTURE_DAY', 'Этот день ещё не наступил');
  if (day < today && rec0.evaluated) throw new GameError('DAY_CLOSED', 'Этот день уже подведён');

  let cur = s;
  let rec: DayRecord = { ...rec0, habitLedger: { ...rec0.habitLedger }, streakLedger: { ...rec0.streakLedger }, habitsDone: [...rec0.habitsDone] };
  let acc: Outcome = { changes: emptyChanges(), events: [] };
  const step = (o: Outcome) => { cur = applyChanges(cur, o.changes); acc = mergeOutcomes(acc, o); };

  if (rec.habitsDone.includes(habitId)) {
    for (const id of [rec.habitLedger[habitId], rec.streakLedger[habitId], rec.bonusLedgerId]) if (id && cur.ledger[id]) step(toOutcome(cur, revert(cur, ctx, id)));
    delete rec.habitLedger[habitId];
    delete rec.streakLedger[habitId];
    delete rec.bonusLedgerId;
    if (rec.streaks) { rec.streaks = { ...rec.streaks }; delete rec.streaks[habitId]; }
    rec.habitsDone = rec.habitsDone.filter((h) => h !== habitId);
  } else {
    const r = award(cur, ctx, { kind: 'habit', stat: habit.stat, basePoints: habit.points, refId: habitId });
    step(toOutcome(cur, r));
    rec.habitLedger[habitId] = r.entry.id;
    rec.habitsDone.push(habitId);
    cur = applyChanges(cur, { put: { days: [rec] }, remove: {} });

    const len = streakLength(cur, habitId, day);
    rec.streaks = { ...rec.streaks, [habitId]: len };
    if (len > 0 && len % STREAK_EVERY === 0) {
      const sr = award(cur, ctx, { kind: 'streak', stat: habit.stat, basePoints: STREAK_BONUS, refId: `${habitId}:${day}` });
      step(toOutcome(cur, sr));
      rec.streakLedger[habitId] = sr.entry.id;
      acc.events.push({ type: 'STREAK', habitTitle: habit.title, days: len, stat: habit.stat, points: sr.entry.points } satisfies GameEvent);
    }
    const all = activeHabits(cur);
    if (!rec.bonusLedgerId && all.length > 0 && all.every((h) => rec.habitsDone.includes(h.id))) {
      const br = award(cur, ctx, { kind: 'daily_bonus', stat: 'DIS', basePoints: DAILY_BONUS, refId: `daily:${day}` });
      step(toOutcome(cur, br));
      rec.bonusLedgerId = br.entry.id;
      acc.events.push({ type: 'DAILY_QUEST_COMPLETED' });
    }
  }
  acc.changes.put.days = [rec];
  return acc;
}

/** A day's daily quest is closed when the full-set bonus was awarded for it. */
const questClosed = (rec: DayRecord | undefined): boolean => Boolean(rec?.bonusLedgerId);

/**
 * Days in a row with the daily quest closed, ending at `day`. An unclosed `day`
 * itself (today, still in progress) does not break the run; an unclosed earlier
 * day does. Sick days are skipped: they neither break nor count.
 */
export function dailyQuestStreak(s: GameState, day: DayKey): number {
  let n = 0;
  for (let d = day; d >= s.profile.firstDay; d = addDays(d, -1)) {
    const rec = s.days[d];
    if (rec?.sick) continue;
    if (questClosed(rec)) { n++; continue; }
    if (d === day) continue;
    break;
  }
  return n;
}

/**
 * Adds or removes one unit of a counted habit (e.g. a glass of water).
 * Reaching `target` checks the habit (awarding it once); dropping below it
 * unchecks the habit and reverts the award. The count stays within 0…target.
 */
export function stepHabitCount(s: GameState, ctx: Ctx, habitId: string, day: DayKey, delta: 1 | -1): Outcome {
  const habit = s.habits[habitId];
  if (!habit) throw new NotFoundError('Привычка');
  const target = habit.target ?? 1;
  const rec0 = s.days[day] ?? newDayRecord(day);
  const before = rec0.counts?.[habitId] ?? 0;
  const after = Math.max(0, Math.min(target, before + delta));
  if (after === before) return { changes: emptyChanges(), events: [] };

  const done = rec0.habitsDone.includes(habitId);
  const flip = (after >= target && !done) || (after < target && done);
  const base: Outcome = flip ? toggleHabit(s, ctx, habitId, day) : { changes: emptyChanges(), events: [] };
  const rec = (base.changes.put.days?.find((r) => r.day === day)) ?? rec0;
  const next: DayRecord = { ...rec, counts: { ...rec.counts, [habitId]: after } };
  return mergeOutcomes(base, { changes: { put: { days: [next] }, remove: {} }, events: [] });
}
