import { completeTask, uncompleteTask } from '../../game/actions';
import type { Task } from '../../game/types';
import { useEngine } from '../../app/store';
import { flyToStat } from '../fx/flyToStat';

/** Completes or un-completes a task; its points fly to the stat. */
export function useToggleTask() {
  const engine = useEngine();
  return (t: Task, el: Element | null) => {
    if (t.status === 'done') { void engine.run((s, c) => uncompleteTask(s, c, t.id)); return; }
    void flyToStat(el, t.stat, `+${t.points} ${t.stat}`);
    void engine.run((s, c) => completeTask(s, c, t.id));
  };
}
