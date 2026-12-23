// Short messages of the interface itself, with an action: «Вернуть» after a deletion, a reminder.
// Game events have their own queue in the engine and go first (Fx.tsx).
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { dateTime, plural } from '../components/format';
import { useRoute } from '../shell/router';
import { penaltyDeadline, reminders } from '../../game/insights';
import { useDay } from '../components/parts';

export interface Notice { id: string; small: string; text: string; action?: { label: string; run: () => void; /** Not offered on this screen: it leads there. */ to?: string }; danger?: boolean }
const NOTICE_MS = 6000; // enough to read it and reach the button

let queue: Notice[] = [];
const seen = new Set<string>();
const watchers = new Set<() => void>();
const set = (next: Notice[]) => { queue = next; watchers.forEach((run) => run()); };
/** An undo is offered at once and replaces the previous one; reminders wait for their turn. */
export const offerUndo = (small: string, text: string, run: () => void) =>
  set([{ id: `undo-${Date.now()}`, small, text, action: { label: 'Вернуть', run } }, ...queue.filter((n) => !n.id.startsWith('undo-'))]);
export const useNotice = () => useSyncExternalStore((run) => { watchers.add(run); return () => { watchers.delete(run); }; }, () => queue[0]);

export function NoticeToast({ notice }: { notice: Notice }) {
  const [held, hold] = useState(false); // the time stands still while the mouse moves over it or the keyboard is in it
  const left = useRef(NOTICE_MS);
  const route = useRoute();
  const action = notice.action?.to === route ? undefined : notice.action;
  const close = () => set(queue.filter((n) => n.id !== notice.id));
  useEffect(() => {
    if (held) return;
    const began = Date.now(), timer = setTimeout(close, left.current);
    return () => { clearTimeout(timer); left.current = Math.max(1500, left.current - (Date.now() - began)); };
  }, [held]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={notice.danger ? 'n-toast is-danger' : 'n-toast'} onPointerMove={() => hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
      <span role="status"><small>{notice.small}</small><b>{notice.text}</b></span>
      {action && <button onClick={() => { close(); action.run(); }}>{action.label}</button>}
    </div>
  );
}

/** Reminds while the app is open: a task is about to start, a finished penalty waits for its mark. */
export function Reminders() {
  const { s, engine } = useDay();
  const route = useRoute();
  const now = engine.now();
  const due = reminders(s, now).filter((r) => !seen.has(r.id) && !(r.kind === 'penalty' && (route === 'today' || route === 'status'))); // there the red card says it
  useEffect(() => {
    if (!due.length) return;
    due.forEach((r) => seen.add(r.id));
    const open = { label: 'Открыть', to: 'today', run: () => { location.hash = '#/today'; } };
    set([...queue, ...due.map((r): Notice => (r.kind === 'task'
      ? { id: r.id, small: `Через ${r.minutes} ${plural(r.minutes, ['минуту', 'минуты', 'минут'])}`, text: r.task.title, action: open }
      : { id: r.id, small: `Отметь до ${dateTime(penaltyDeadline(r.penalty))}`, text: 'Срок штрафа вышел', danger: true, action: open }))]);
  }, [due.map((r) => r.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
