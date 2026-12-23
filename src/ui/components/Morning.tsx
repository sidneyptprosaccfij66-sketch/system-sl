// The morning look at the day: what stays for today and what moves to tomorrow. After 12:00 the rules
// do not let a task of today be moved any more, so the card is there only until noon.
import type { Task } from '../../game/types';
import { plural } from './format';
import { reward } from './parts';

export function Morning({ tasks, onOpen, onKeep, onMove }: { tasks: Task[]; onOpen: (task: Task) => void; onKeep: (tasks: Task[], row: HTMLElement) => void; onMove: (task: Task, row: HTMLElement) => void }) {
  if (!tasks.length) return null;
  const rowOf = (el: Element) => el.closest<HTMLElement>('li')!;
  return (
    <section className="card n-morning">
      <h2>Разбор дня</h2>
      <p className="n-dim">{tasks.length} {plural(tasks.length, ['дело', 'дела', 'дел'])}, перенести можно до 12:00</p>
      <ul className="n-rows">{tasks.map((t) => (
        <li key={t.id}>
          <button className="n-open" aria-label={`Открыть: ${t.title}`} onClick={() => onOpen(t)}>
            <b>{t.title}</b><span>{[t.dueTime, reward(t)].filter(Boolean).join(' · ')}</span>
          </button>
          <span className="n-picks">
            <button aria-label={`Оставить: ${t.title}`} onClick={(e) => onKeep([t], rowOf(e.currentTarget))}>Оставить</button>
            <button aria-label={`Завтра: ${t.title}`} onClick={(e) => onMove(t, rowOf(e.currentTarget))}>Завтра</button>
          </span>
        </li>
      ))}</ul>
      {tasks.length > 1 && <div className="n-actions"><button className="btn" onClick={(e) => onKeep(tasks, e.currentTarget.closest('section')!.querySelector<HTMLElement>('li:last-child')!)}>Оставить все</button></div>}
    </section>
  );
}
