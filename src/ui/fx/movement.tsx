// Movement of the screens: cards tilting in, numbers rolling, scales filling up.
// The curves and the choreography follow the Liquid Glass Insights Dashboard (21st.dev, @automateflows),
// written for the Web Animations API instead of GSAP. Everything is over in about a second.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { Task } from '../../game/types';
import { prefersReducedMotion } from './motion';

export const QUART_OUT = 'cubic-bezier(.165, .84, .44, 1)'; // GSAP power3.out
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Place in a row of things that appear one after another; read by theme/screens.css as --i. */
export const order = (i: number) => ({ '--i': i }) as CSSProperties;

// Below the fold nothing is played until it is scrolled into view (and out from under the menu).
const waiting = new Map<Element, () => void>();
let watcher: IntersectionObserver | undefined;
function whenSeen(el: Element, run: () => void): () => void {
  watcher ??= new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { const play = waiting.get(e.target); forget(e.target); play?.(); }
  }, { rootMargin: '0px 0px -72px' });
  waiting.set(el, run);
  watcher.observe(el);
  return () => forget(el);
}
function forget(el: Element) { waiting.delete(el); watcher?.unobserve(el); }

/** The numbers the user saw last, by id: coming back to a screen rolls only those that have changed since. */
const lastNumber = new Map<string, number>();

/** The cards on screen tilt up one after another each time `key` changes. */
export function useEntrance(root: RefObject<HTMLElement | null>, key: string, { onMount = true } = {}) {
  const played = useRef(onMount ? null : key);
  useLayoutEffect(() => {
    if (played.current === key) return;
    played.current = key;
    if (!root.current || prefersReducedMotion()) return;
    const page = root.current.querySelector('main') ?? root.current;
    const parts = [...page.children].flatMap((el) => (el.classList.contains('n-panel') ? [...el.children] : [el]));
    const shown = parts.map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ el, box }) => box.height && box.bottom > 0 && box.top < innerHeight && !el.matches('.glassSwitch, .n-period'));
    let card = 0;
    for (const { el, box } of shown) {
      if (el.matches('.n-head')) {
        if (onMount) el.animate([{ transform: 'translateY(-10px)', opacity: 0 }, {}], { duration: 420, easing: QUART_OUT });
        continue;
      }
      // Perspective grows with the card, so a tall one does not get wider than the screen.
      const far = `perspective(${Math.round(Math.max(900, box.height * 5))}px)`;
      el.animate([
        { transformOrigin: '50% 0', transform: `${far} translateY(40px) rotateX(16deg) scale(.96)`, opacity: 0 },
        { transformOrigin: '50% 0', transform: `${far} translateY(0) rotateX(0) scale(1)`, opacity: 1 },
      ], { duration: 640, delay: card++ * 55, easing: QUART_OUT, fill: 'backwards' });
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A number that rolls to its value: from 0 the first time, then from what was shown before. */
export function Num({ value, id, digits = 0, format = (n) => n.toLocaleString('ru-RU') }: { value: number; id?: string; digits?: number; format?: (n: number) => string }) {
  const box = useRef<HTMLSpanElement>(null);
  const shown = useRef(id ? lastNumber.get(id) ?? 0 : 0);
  useLayoutEffect(() => {
    const el = box.current!, from = shown.current, step = 10 ** digits;
    const put = (v: number) => { shown.current = v; el.textContent = format(v); };
    const done = () => { put(value); el.style.minWidth = ''; if (id) lastNumber.set(id, value); };
    if (from === value || prefersReducedMotion()) { done(); return; }
    // Keeps its final width while rolling, so the words next to it stand still.
    el.style.minWidth = '';
    el.textContent = format(value);
    el.style.minWidth = `${el.offsetWidth}px`;
    put(from);
    let frame = 0;
    const cancel = whenSeen(el, () => {
      const start = performance.now();
      const tick = (now: number) => {
        const t = clamp((now - start) / 1000, 0, 1);
        if (t === 1) { done(); return; }
        put(Math.round((from + (value - from) * (1 - (1 - t) ** 4)) * step) / step);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    return () => { cancel(); cancelAnimationFrame(frame); };
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><span className="sr-only">{format(value)}</span><span ref={box} className="n-num" aria-hidden="true" /></>;
}

const FILL_MS = 750, FILL_DELAY_MS = 120;
/** When the edge of a filling scale gets to `share` of its way: fast at first, slower at the end. */
export const fillDelay = (share: number) => FILL_DELAY_MS + FILL_MS * (1 - Math.sqrt(1 - share));

/** Ticks of a scale fill up one after another each time its screen opens, later from what was shown. */
export function useTickFill(root: RefObject<HTMLElement | null>, fills: number[]) {
  const shown = useRef<number[]>(undefined);
  useLayoutEffect(() => {
    const before = shown.current ?? [];
    const share = before.reduce((a, b) => a + b, 0) / (before.length || 1);
    const from = before.length === fills.length ? before : fills.map((_, i) => clamp(share * fills.length - i, 0, 1));
    const done = () => { shown.current = fills; };
    const bars = [...root.current!.children].map((tick) => tick.querySelector(':scope > b')); // none in water ticks
    const moving = fills.flatMap((to, i) => (bars[i] && Math.abs(to - from[i]) > 0.001 ? [i] : []));
    if (!moving.length || prefersReducedMotion()) { done(); return; }
    if (fills[moving[0]] < from[moving[0]]) moving.reverse(); // emptying starts at the edge
    const n = moving.length;
    const runs = moving.map((i, k) => {
      const run = bars[i]!.animate([{ transform: `scaleX(${from[i]})` }, { transform: `scaleX(${fills[i]})` }], {
        duration: clamp((FILL_MS / n) * 1.6, 120, 420), delay: fillDelay(k / n), easing: n > 4 ? 'linear' : QUART_OUT, fill: 'backwards',
      });
      run.pause();
      return run;
    });
    const cancel = whenSeen(root.current!, () => { done(); runs.forEach((run) => run.play()); });
    return () => { cancel(); runs.forEach((run) => run.cancel()); };
  }, [fills.join()]); // eslint-disable-line react-hooks/exhaustive-deps
}

const MOVE: KeyframeAnimationOptions = { duration: 480, easing: QUART_OUT, fill: 'backwards' };
/** Remembers where things are (outer ones first). Called after the change, the result slides them over from there. */
export function keepPlaces(things: Element[]): () => void {
  const top = (el: Element) => el.getBoundingClientRect().top;
  const before = things.map(top);
  // A microtask later every layout effect of the change has run, and nothing is painted yet.
  return () => queueMicrotask(() => {
    if (!prefersReducedMotion()) things.forEach((el, i) => {
      const by = el.isConnected ? before[i] - top(el) : 0;
      if (Math.abs(by) > 1) el.animate([{ transform: `translateY(${by}px)` }, {}], MOVE);
    });
  });
}

const rowHeight = (row: HTMLElement): Keyframe[] => [{ height: 0, minHeight: 0, paddingBlock: 0, opacity: 0 }, { height: `${row.offsetHeight}px`, minHeight: 0, opacity: 1 }];
/** A new row opens up in its list (`grow`), or only fades in where another one has just left. */
export function rowIn(row: HTMLElement | null | undefined, grow: boolean) {
  if (!row || prefersReducedMotion()) return;
  if (!grow) { row.animate([{ transform: 'translateY(10px)', opacity: 0 }, {}], MOVE); return; }
  row.style.overflow = 'hidden';
  row.animate(rowHeight(row), MOVE).finished.catch(() => {}).then(() => { row.style.overflow = ''; });
}

/** Folds a row away, or its whole card when it is the last one. Run the result once the row is gone. */
async function rowOut(row: HTMLElement): Promise<() => void> {
  const section = row.closest('section')!;
  const last = [...row.parentElement!.children].every((x) => x === row || (x as HTMLElement).inert);
  const neighbour = (row.nextElementSibling ?? row.previousElementSibling)?.querySelector<HTMLElement>('button');
  const focused = row.contains(document.activeElement);
  row.inert = true;
  let run: Animation | undefined;
  if (!prefersReducedMotion()) {
    row.style.overflow = 'hidden';
    run = last
      ? section.animate([{}, { transform: 'scale(.94)', opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' })
      : row.animate(rowHeight(row).reverse(), { duration: 320, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' });
    await run.finished.catch(() => {});
  }
  const below: Element[] = [];
  if (last) for (let next = section.nextElementSibling; next; next = next.nextElementSibling) below.push(next);
  const slide = keepPlaces(below);
  return () => { run?.cancel(); row.inert = false; row.style.overflow = ''; slide(); if (focused) neighbour?.focus({ preventScroll: true }); };
}

/** Folds the row away, makes the change that removes it, lets the rest close up. `all`: its card leaves as a whole. */
export async function leave(row: HTMLElement, change: () => void, all = false) {
  if (all) for (const x of row.parentElement!.children) (x as HTMLElement).inert = true;
  const after = await rowOut(row);
  flushSync(change);
  after();
}

const LINGER_MS = 600;
/** Ticking a task moves it to another list. It stays in this one until the mark is seen, then folds away. */
export function useLinger(tasks: Record<string, Task>) {
  const [held, hold] = useState<Record<string, Task>>({}); // as they were before the tap
  const latest = useRef(tasks);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const gone = useRef<(() => void)[]>([]);
  useLayoutEffect(() => { latest.current = tasks; }, [tasks]);
  useLayoutEffect(() => { gone.current.splice(0).forEach((run) => run()); }, [held]);
  const settle = () => { timers.current.forEach(clearTimeout); timers.current.clear(); hold({}); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Call on every tap; `task` is the row's task as `place` gave it. */
  const linger = (task: Task, el: Element) => {
    const row = el.closest<HTMLElement>('.n-rows > li')!;
    hold((all) => ({ ...all, [task.id]: task }));
    clearTimeout(timers.current.get(task.id));
    timers.current.set(task.id, setTimeout(async () => {
      const moved = (latest.current[task.id]?.status === 'done') !== (task.status === 'done'); // else ticked back
      if (moved && row.isConnected) gone.current.push(await rowOut(row));
      hold(({ [task.id]: _, ...rest }) => rest);
    }, LINGER_MS));
  };
  return { /** The task by which a row keeps its place. */ place: (t: Task) => held[t.id] ?? t, linger, settle };
}
