// The task that runs now, or the next one. When it is ticked off, the card first shows that it is done
// and only then gives way to the next task, or leaves. `onSwap` is called just before that:
// the plan below takes the old task back and slides into its new place.
import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '../../app/store';
import type { Task } from '../../game/types';
import { useToggleTask } from './useToggleTask';
import { prefersReducedMotion } from '../fx/motion';
import { QUART_OUT } from '../fx/movement';
import { GuideLink } from './GuideLink';
import { Check, duration, endOf, minutesOf, reward } from './parts';

const DONE_MS = 750; // long enough to see the mark, the crossed-out title and the full bar

export function FocusCard({ task, now, onOpen, onSwap }: { task?: Task; now: number; onOpen: (task: Task) => void; onSwap: (id?: string) => void }) {
  const { tasks } = useGame();
  const toggle = useToggleTask();
  const [shown, show] = useState(task); // on screen, a moment behind `task`
  const same = shown?.id === task?.id;
  if (same && shown !== task) show(task); // edited
  const done = !same && !!shown && tasks[shown.id]?.status === 'done';
  const card = useRef<HTMLElement>(null);
  const left = useRef<{ height: number; focused: boolean } | 'nothing' | null>(null);

  // Out: wait on the finished task, then lift its text away.
  useLayoutEffect(() => {
    if (same) return;
    const el = card.current;
    const swap = () => { onSwap(task?.id); show(task); };
    if (!el) { left.current = 'nothing'; swap(); return; }
    let runs: Animation[] = [];
    const timer = setTimeout(() => {
      if (prefersReducedMotion()) { swap(); return; }
      const opts: KeyframeAnimationOptions = { duration: 220, easing: 'ease-in', fill: 'forwards' };
      runs = task
        ? [...el.children].map((part) => part.animate([{}, { transform: 'translateY(-12px)', opacity: 0 }], opts))
        : [el.animate([{}, { transform: 'scale(.94)', opacity: 0 }], opts)];
      runs[0].finished.then(() => {
        left.current = { height: el.offsetHeight, focused: el.contains(document.activeElement) };
        swap();
      }, () => {});
    }, done ? DONE_MS : 0);
    return () => { clearTimeout(timer); runs.forEach((run) => run.cancel()); };
  }, [shown?.id, task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // In: the next task rises into the same card.
  useLayoutEffect(() => {
    const was = left.current, el = card.current;
    left.current = null;
    if (!was || !el || prefersReducedMotion()) return;
    const opts: KeyframeAnimationOptions = { duration: 480, easing: QUART_OUT, fill: 'backwards' };
    if (was === 'nothing') { el.animate([{ transform: 'scale(.94)', opacity: 0 }, {}], opts); return; }
    if (el.offsetHeight !== was.height) el.animate([{ height: `${was.height}px` }, { height: `${el.offsetHeight}px` }], opts);
    [...el.children].forEach((part, i) => part.animate([{ transform: 'translateY(16px)', opacity: 0 }, {}], { ...opts, delay: i * 45 }));
    if (was.focused) el.querySelector<HTMLElement>('.n-check')?.focus({ preventScroll: true });
  }, [shown?.id]);

  if (!shown) return null;
  const from = minutesOf(shown.dueTime!), to = minutesOf(endOf(shown));
  const running = from <= now;
  return (
    <section ref={card} className={done ? 'card n-focus is-done' : 'card n-focus'} aria-label={done ? 'Выполнено' : running ? 'Сейчас' : 'Далее'}>
      <Fragment key={shown.id}>
        <p className={running || done ? 'n-live' : 'n-dim'}>{done ? 'Выполнено' : running ? `Сейчас, до ${endOf(shown)}` : `Далее в ${shown.dueTime}`}</p>
        <div className="n-focus-row">
          <button className="n-focus-title" aria-label={`Открыть: ${shown.title}`} onClick={() => { if (same) onOpen(shown); }}><span>{shown.title}</span></button>
          <GuideLink title={shown.title} />
          <Check done={done} label={shown.title} onToggle={(el) => { if (same) toggle(shown, el); }} />
        </div>
        {running && <div className="n-elapsed" aria-hidden="true"><span style={{ transform: `scaleX(${done ? 1 : Math.min(1, (now - from) / (to - from))})` }} /></div>}
        <p className="n-between n-dim">
          <span>{done ? (task ? `Далее в ${task.dueTime}` : '\u00a0') : running ? `Осталось ${duration(to - now)}` : `Через ${duration(from - now)}`}</span><span>{reward(shown)}</span>
        </p>
      </Fragment>
    </section>
  );
}
