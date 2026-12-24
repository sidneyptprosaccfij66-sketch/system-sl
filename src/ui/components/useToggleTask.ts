import { tickTask } from '../../game/guides';
import type { Task } from '../../game/types';
import { useEngine } from '../../app/store';
import { flyToStat } from '../fx/flyToStat';

/** Completes or un-completes a task (and its guide); its points fly to the stat. */
export function useToggleTask() {
  const engine = useEngine();
  return (t: Task, el: Element | null) => {
    if (t.status !== 'done') void flyToStat(el, t.stat, `+${t.points} ${t.stat}`);
    void engine.run((s, c) => tickTask(s, c, t.id));
  };
}
