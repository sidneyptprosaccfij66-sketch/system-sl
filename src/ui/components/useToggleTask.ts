import { completeTask, uncompleteTask } from '../../game/actions';
import type { Task } from '../../game/types';
import { useEngine } from '../../app/store';
import { flyToStat } from '../fx/flyToStat';

/** Completes or un-completes a task; its points fly to the stat. */
export function useToggleTask() {
  const engine = useEngine();
  return (t: Task, el: Element | null) => {
    if (t.status === 'done') { void engine.run((s, c) => uncompleteTask(s, c, t.id)); return; }
    const half = Object.values(engine.getState()!.penalties).some((p) => p.status === 'active');
    void flyToStat(el, t.stat, `+${half ? Math.max(1, Math.floor(t.points / 2)) : t.points} ${t.stat}`);
    void engine.run((s, c) => completeTask(s, c, t.id));
  };
}
