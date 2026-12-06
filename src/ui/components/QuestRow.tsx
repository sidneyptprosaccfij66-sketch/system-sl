// Day-plan row: time · stat bar · glass card with title (2 lines max) and a 30 px checkbox in a 44 px zone.
// Ticking shows «+3 INT» floating up over the checkbox.
import { useState, type CSSProperties } from 'react';
import type { Task } from '../../game/types';
import { Tick } from './HabitTile';

export function QuestRow({ task, now, onToggle, onOpen }: { task: Task; now: boolean; onToggle: (el: HTMLElement | null) => void; onOpen?: () => void }) {
  const done = task.status === 'done';
  const [gain, setGain] = useState(0);
  const range = task.endTime ? `${task.dueTime}–${task.endTime}` : `${task.dueTime}`;
  const reward = `+${task.points} ${task.stat}`;
  return (
    <div className={`quest-row tl-block${done ? ' is-done' : ''}${now ? ' is-now' : ''}`} data-quest-stat={task.stat}
      style={{ '--stat': `var(--${task.stat.toLowerCase()})` } as CSSProperties}>
      {now && <div className="now-line" aria-hidden="true"><span /></div>}
      <span className="quest-time num">{task.dueTime}</span>
      <span className="quest-bar" aria-hidden="true" />
      <div className="glass quest-card">
        <div className="quest-body">
          {onOpen
            ? <button type="button" className="quest-open" aria-label={`Открыть: ${task.title}`} onClick={onOpen}><span className="qr-title">{task.title}</span></button>
            : <span className="qr-title">{task.title}</span>}
          <span className="quest-meta">
            <span className="tl-time num">{range}</span>
            {task.source === 'calendar' && <span className="tl-cal" aria-label="Из Google Calendar">· календарь</span>}
            <span className="quest-reward">{reward}</span>
          </span>
        </div>
        <button type="button" className="quest-check" role="checkbox" aria-checked={done} aria-label={task.title}
          onClick={(e) => { if (!done) setGain((g) => g + 1); onToggle((e.currentTarget as HTMLElement).closest('.quest-row')); }}>
          <span className="quest-box">{done && <Tick size={16} />}</span>
          {gain > 0 && done && <span key={gain} className="quest-gain num" aria-hidden="true">{reward}</span>}
        </button>
      </div>
    </div>
  );
}
