// What the screens tell about the game: the morning review, reminders, practice of skills, links in reports.
import { canReschedule } from './actions';
import { PENALTY_GRACE_MS } from './evaluate';
import { isReadable } from './reportStats';
import { type GameState, todayKey } from './state';
import { addDays, dayKeyOf, localTime } from './time';
import { type DayKey, type Penalty, type Report, STATS, type StatCode, type Task } from './types';

const zone = (s: GameState) => s.profile.settings.timezone;
const isToday = (s: GameState, at: number, now: number) => dayKeyOf(at, zone(s), s.profile.settings.dayEndHour) === todayKey(s, now);

/** Tasks of today that can still be put off and that the owner has not looked at. Events of other
    calendars are left out: Google decides their day. So is what was planned for today by hand today. */
export function toReview(s: GameState, now: number): Task[] {
  const day = todayKey(s, now), kept = new Set(s.days[day]?.reviewed);
  return Object.values(s.tasks)
    .filter((t) => t.dueDay === day && t.source !== 'calendar' && !kept.has(t.id) && canReschedule(s, now, t) && !(t.source === 'manual' && isToday(s, t.createdAt, now)))
    .sort((a, b) => (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99') || a.createdAt - b.createdAt);
}

/** Finished tasks that trained the skill. */
export function practice(s: GameState, skillId: string): { count: number; last?: DayKey } {
  const done = Object.values(s.tasks).filter((t) => t.skillId === skillId && t.status === 'done');
  const last = Math.max(...done.map((t) => t.completedAt ?? 0));
  return { count: done.length, last: last > 0 ? dayKeyOf(last, zone(s), s.profile.settings.dayEndHour) : undefined };
}

export const SOON_MIN = 10;
export type Reminder = { id: string } & ({ kind: 'task'; task: Task; minutes: number } | { kind: 'penalty'; penalty: Penalty });
/** The moment after which an unmarked penalty burns a part of the level. */
export const penaltyDeadline = (p: Penalty) => p.activeUntil + PENALTY_GRACE_MS;
export function reminders(s: GameState, now: number): Reminder[] {
  const day = todayKey(s, now);
  const soon = Object.values(s.tasks).flatMap((task): Reminder[] => {
    if (task.status !== 'open' || task.dueDay !== day || !task.dueTime) return [];
    const minutes = Math.ceil((localTime(day, task.dueTime, zone(s)) - now) / 60e3);
    return minutes > 0 && minutes <= SOON_MIN ? [{ id: `${task.id}@${day}T${task.dueTime}`, kind: 'task', task, minutes }] : [];
  });
  const over = Object.values(s.penalties).filter((p) => p.status === 'active' && now >= p.activeUntil && now < penaltyDeadline(p));
  return [...over.map((penalty): Reminder => ({ id: penalty.id, kind: 'penalty', penalty })), ...soon.sort((a, b) => a.id.localeCompare(b.id))];
}

/** Points of each stat earned from `from` to `to`; what was taken back is subtracted. */
export function statPoints(s: GameState, from: DayKey, to: DayKey): [StatCode, number][] {
  const sums = new Map<StatCode, number>(STATS.map((x) => [x, 0]));
  for (const e of Object.values(s.ledger)) if (e.day >= from && e.day <= to) sums.set(e.stat, sums.get(e.stat)! + e.points);
  return [...sums];
}

/* Links between a habit of the day and its marks. Few days make chance look like a rule, so a link is
   shown only from a month of reports, with enough days on both sides and a clear difference. */
export const LINK_REPORTS = 28, LINK_DAYS = 90;
const GROUP = 8, MIN_DIFF = 1, MIN_T = 3;
const FACTORS: [string, (r: Report, s: GameState) => boolean | undefined][] = [
  ['После 8 часов сна', (r) => (r.sleep ? r.sleep.hours >= 8 : undefined)],
  ['В дни с тренировкой', (r) => r.training?.done],
  ['Когда закрыт Daily Quest', (r, s) => (s.days[r.day]?.evaluated ? Boolean(s.days[r.day].bonusLedgerId) : undefined)],
];
const MARKS: [string, (r: Report) => unknown][] = [
  ['продуктивность', (r) => r.scores.productivity], ['энергия', (r) => r.scores.energy],
  ['настроение', (r) => r.scores.mood], ['самочувствие', (r) => r.scores.wellbeing],
];
export interface Link { when: string; what: string; diff: number }
const about = (xs: number[]) => { const mean = xs.reduce((a, b) => a + b, 0) / xs.length; return { mean, error: xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1) / xs.length }; };

/** The clearest link of each factor, over the 90 days that end on `to`. */
export function links(s: GameState, to: DayKey): { count: number; found: Link[] } {
  const from = addDays(to, 1 - LINK_DAYS);
  const rs = Object.values(s.reports).filter((r) => isReadable(r) && r.day >= from && r.day <= to);
  if (rs.length < LINK_REPORTS) return { count: rs.length, found: [] };
  const found = FACTORS.flatMap(([when, is]) => {
    const all = MARKS.flatMap(([what, of]) => {
      const side = (yes: boolean) => rs.filter((r) => is(r, s) === yes).map(of).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const a = side(true), b = side(false);
      if (a.length < GROUP || b.length < GROUP) return [];
      const x = about(a), y = about(b), diff = x.mean - y.mean, t = Math.abs(diff) / Math.sqrt(x.error + y.error || 1e-9);
      return Math.abs(diff) >= MIN_DIFF && t >= MIN_T ? [{ when, what, diff, t }] : [];
    });
    return all.sort((a, b) => b.t - a.t).slice(0, 1).map(({ t: _, ...link }) => link);
  });
  return { count: rs.length, found };
}
