// The current time in the day plan.
import type { Task } from '../../game/types';

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

/** Minutes since local midnight, with seconds as a fraction. */
export function nowMinutes(at: number, tz = 'Europe/Moscow'): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') * 60 + get('minute') + get('second') / 60;
}

/** Index of the task that is current: the running one, else the next one; -1 when the day is over. */
export function nowIndex(tasks: Pick<Task, 'dueTime' | 'endTime'>[], now: number): number {
  const running = tasks.findIndex((t) => toMin(t.dueTime!) <= now && now < toMin(t.endTime ?? t.dueTime!) + (t.endTime ? 0 : 60));
  if (running >= 0) return running;
  return tasks.findIndex((t) => toMin(t.dueTime!) > now);
}
