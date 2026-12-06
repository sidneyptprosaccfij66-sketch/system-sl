// Daily-quest habit tile (two per row): checkbox in the stat colour, the tick draws in 260 ms.
import { forwardRef, type CSSProperties } from 'react';
import type { Habit } from '../../game/types';

export const Tick = ({ size = 14 }: { size?: number }) => (
  <svg className="tick" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12l5 5 9-10" pathLength={24} />
  </svg>
);

export const HabitTile = forwardRef<HTMLButtonElement, { habit: Habit; done: boolean; onToggle: () => void }>(function HabitTile({ habit, done, onToggle }, ref) {
  return (
    <button ref={ref} type="button" className={`habit-tile tap${done ? ' is-on' : ''}`} role="checkbox" aria-checked={done} aria-label={habit.title}
      onClick={onToggle} style={{ '--stat': `var(--${habit.stat.toLowerCase()})` } as CSSProperties} data-stat-color={habit.stat}>
      <span className="habit-box">{done && <Tick />}</span>
      <span className="habit-title">{habit.title}</span>
    </button>
  );
});
