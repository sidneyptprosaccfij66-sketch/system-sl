// Day plan as a feed by time: one QuestRow per timed task; the glowing «now» line sits on the
// current block (or the next one coming up). It pulses slowly — the screen's one endless animation.
import { useEffect, useState } from 'react';
import type { Task } from '../../game/types';
import { QuestRow } from './QuestRow';

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

export function nowMinutes(at: number, tz = 'Europe/Moscow'): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

/** Index of the row that gets the «now» line: the running one, else the next one; -1 when the day is over. */
export function nowIndex(tasks: Pick<Task, 'dueTime' | 'endTime'>[], now: number): number {
  const running = tasks.findIndex((t) => toMin(t.dueTime!) <= now && now < toMin(t.endTime ?? t.dueTime!) + (t.endTime ? 0 : 60));
  if (running >= 0) return running;
  return tasks.findIndex((t) => toMin(t.dueTime!) > now);
}

export function DayTimeline({ tasks, onToggle, onOpen, clock = Date.now }: { tasks: Task[]; onToggle: (t: Task, el: HTMLElement | null) => void; onOpen?: (t: Task) => void; clock?: () => number }) {
  const [now, setNow] = useState(() => nowMinutes(clock()));
  useEffect(() => { const t = setInterval(() => setNow(nowMinutes(clock())), 60_000); return () => clearInterval(t); }, [clock]);
  if (!tasks.length) return null;
  const sorted = [...tasks].sort((a, b) => a.dueTime!.localeCompare(b.dueTime!) || a.createdAt - b.createdAt);
  const cur = nowIndex(sorted, now);
  return (
    <div className="plan-feed" lang="ru">
      <span className="plan-rail" aria-hidden="true" />
      {sorted.map((t, i) => (
        <QuestRow key={t.id} task={t} now={i === cur} onToggle={(el) => onToggle(t, el)} onOpen={onOpen ? () => onOpen(t) : undefined} />
      ))}
    </div>
  );
}
