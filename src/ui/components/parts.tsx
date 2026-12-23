// Shared pieces of the screens.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useEngine, useGame } from '../../app/store';
import { servePenalty } from '../../game/evaluate';
import { todayKey } from '../../game/state';
import type { DayKey, Rank, Task } from '../../game/types';
import { nowIndex, nowMinutes } from './nowTime';
import { clock, dateTime, dayMonth, plusMinutes } from './format';
import { penaltyDeadline } from '../../game/insights';
import { fillDelay, useTickFill } from '../fx/movement';
import { WaterBar } from './SloshGauge';

/** Game state plus the current day and Moscow minutes since midnight, refreshed every 15 s. */
export function useDay() {
  const engine = useEngine();
  const s = useGame();
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15_000); return () => clearInterval(t); }, []);
  return { engine, s, day: todayKey(s, engine.now()), now: nowMinutes(engine.now()) };
}

export function Head({ over, title, children }: { over?: string; title: string; children?: ReactNode }) {
  const { profile } = useGame();
  return (
    <header className="n-head">
      <div>{over && <p className="n-dim">{over}</p>}<h1>{title}</h1></div>
      {children}
      <a className="n-avatar" href="#/more" aria-label="Профиль">{profile.name.slice(0, 1).toUpperCase()}</a>
    </header>
  );
}

const MAX_TICKS = 40;
/** `value` of `total` as fills of separate ticks; long scales are squeezed into 40 ticks. */
export function tickFills(value: number, total: number, count = Math.min(total, MAX_TICKS)): number[] {
  const at = (value / total) * count;
  return Array.from({ length: count }, (_, i) => Math.max(0, Math.min(1, at - i)));
}
/** The motif of the design: a scale of ticks where one tick is one real unit (point, step, habit). */
export function Ticks({ fills, className = '', water }: { fills: number[]; className?: string; /** Which ticks fill up like water. */ water?: boolean[]; }) {
  const root = useRef<HTMLDivElement>(null);
  useTickFill(root, fills);
  return <div ref={root} className={`n-ticks ${className}`} aria-hidden="true">{fills.map((f, i) => water?.[i] ? <i key={i} className="is-water"><WaterBar share={f} delay={fillDelay(i / fills.length)} /></i> : <i key={i}><b style={{ transform: `scaleX(${f})` }} /></i>)}</div>;
}

const Tick = () => (
  <svg className="tick" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" pathLength={24} /></svg>
);
export function Check({ done, label, onToggle }: { done: boolean; label: string; onToggle: (el: Element) => void }) {
  // The mark is drawn when the user sets it, not when a ready list opens.
  const [old, setOld] = useState(done);
  if (old && !done) setOld(false);
  return (
    <button type="button" className="n-check" role="checkbox" aria-checked={done} aria-label={label} onClick={(e) => onToggle(e.currentTarget)}>
      <span className={done && !old ? 'is-fresh' : undefined}>{done && <Tick />}</span>
    </button>
  );
}

export const RankMark = ({ rank }: { rank: Rank }) => <span className="n-rank" data-rank={rank} role="img" aria-label={`Сложность ${rank}`}>{rank}</span>;
export const Chevron = () => <svg className="n-chevron" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>;
export const AddButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="n-add" aria-label={label} onClick={onClick}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
  </button>
);

export const reward = (t: Pick<Task, 'points' | 'stat'>) => `+${t.points} ${t.stat}`;
export const minutesOf = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const endOf = (t: Task) => t.endTime ?? plusMinutes(t.dueTime!, 60);
export function duration(minutes: number): string {
  const all = Math.max(1, Math.ceil(minutes)), h = Math.floor(all / 60), m = all % 60;
  return [h && `${h} ч`, m && `${m} мин`].filter(Boolean).join(' ');
}

/** The open timed task that runs now, or the next one today. */
export function focusTask(tasks: Record<string, Task>, day: DayKey, now: number): Task | undefined {
  const open = Object.values(tasks).filter((t) => t.dueDay === day && t.dueTime && t.status === 'open')
    .sort((a, b) => a.dueTime!.localeCompare(b.dueTime!) || a.createdAt - b.createdAt);
  return open[nowIndex(open, now)];
}

/** Active penalties. The only solid red surface in the app. */
export function PenaltyCard() {
  const { s, engine } = useDay();
  const now = engine.now();
  const active = Object.values(s.penalties).filter((p) => p.status === 'active').sort((a, b) => a.activeUntil - b.activeUntil);
  return <>{active.map((p) => {
    const over = now >= p.activeUntil;
    const until = p.activeUntil - now < 86400e3 ? clock(p.activeUntil) : dateTime(p.activeUntil);
    return (
      <section key={p.id} className="n-penalty" role="status" aria-label="Штраф">
        <p>{over ? 'Срок штрафа вышел' : `Штраф до ${until}`}</p>
        <h2>{p.restrictions.join(', ') || 'Без ограничений'}</h2>
        <p>За {dayMonth(p.forDay)}: {p.reasons.map((r) => r.title.toLowerCase()).join(', ')}. Награды ×0,5, пока штраф не отбыт.</p>
        {over && <p>Отметь до {dateTime(penaltyDeadline(p))}, иначе сгорит 20% прогресса уровня.</p>}
        {over && <button onClick={() => void engine.run((st, c) => servePenalty(st, c, p.id))}>Штраф отбыт</button>}
      </section>
    );
  })}</>;
}

export interface EditorTarget { task?: Task; kind: Task['kind'] }
/** What the task sheet shows: a new task or an existing one; null = closed. */
export type Editing = EditorTarget | null;
export const NEW_TASK: Editing = { kind: 'task' };
export const editTask = (task: Task): Editing => ({ task, kind: task.kind });
