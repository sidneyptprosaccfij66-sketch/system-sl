// Day plan as a feed by time: one QuestRow per timed task. The «now» line stands at the current time:
// inside the running card at the share of it that has passed, in the gap between cards while nothing runs.
// It glides down with the clock and does not blink.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Task } from '../../game/types';
import { QuestRow } from './QuestRow';
import { nowOffset } from './nowLine';

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const STEP_MS = 15_000;

/** Minutes since local midnight, with seconds as a fraction (so the line moves within a minute). */
export function nowMinutes(at: number, tz = 'Europe/Moscow'): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute') + get('second') / 60;
}

/** Index of the row that is current: the running one, else the next one; -1 when the day is over. */
export function nowIndex(tasks: Pick<Task, 'dueTime' | 'endTime'>[], now: number): number {
  const running = tasks.findIndex((t) => toMin(t.dueTime!) <= now && now < toMin(t.endTime ?? t.dueTime!) + (t.endTime ? 0 : 60));
  if (running >= 0) return running;
  return tasks.findIndex((t) => toMin(t.dueTime!) > now);
}

export function DayTimeline({ tasks, onToggle, onOpen, clock = Date.now }: { tasks: Task[]; onToggle: (t: Task, el: HTMLElement | null) => void; onOpen?: (t: Task) => void; clock?: () => number }) {
  const [now, setNow] = useState(() => nowMinutes(clock()));
  const [y, setY] = useState<number | null>(null);
  const [, relayout] = useState(0);
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(() => setNow(nowMinutes(clock())), STEP_MS); return () => clearInterval(t); }, [clock]);
  useEffect(() => {
    const el = feed.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => relayout((n) => n + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tasks.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const sorted = [...tasks].sort((a, b) => a.dueTime!.localeCompare(b.dueTime!) || a.createdAt - b.createdAt);
  useLayoutEffect(() => {
    const rows = feed.current ? [...feed.current.querySelectorAll<HTMLElement>(':scope > .quest-row')] : [];
    setY(nowOffset(rows.map((el, i) => ({
      top: el.offsetTop, height: el.offsetHeight,
      start: toMin(sorted[i].dueTime!), end: sorted[i].endTime ? toMin(sorted[i].endTime!) : undefined,
    })), now));
  }); // every render: cards may change height or order

  if (!tasks.length) return null;
  const cur = nowIndex(sorted, now);
  return (
    <div className="plan-feed" lang="ru" ref={feed}>
      <span className="plan-rail" aria-hidden="true" />
      {sorted.map((t, i) => (
        <QuestRow key={t.id} task={t} now={i === cur} onToggle={(el) => onToggle(t, el)} onOpen={onOpen ? () => onOpen(t) : undefined} />
      ))}
      {y !== null && <div className="now-line" aria-hidden="true" style={{ transform: `translateY(${y}px)` }}><span /></div>}
    </div>
  );
}
