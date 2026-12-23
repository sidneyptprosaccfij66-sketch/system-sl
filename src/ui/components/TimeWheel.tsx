// 24-hour time wheel. Adapted from <TimeWheel /> by React Bits (reactbits.dev):
// same gestures and look, but the spring is written here, so the `motion` package is not needed.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { buzz } from '../fx/haptics';
import { prefersReducedMotion } from '../fx/motion';
import './TimeWheel.css';

const ROWS = 5, ROW = 40;
const INERTIA = 0.15; // seconds of drag velocity carried into the release
const OMEGA = 18, DAMPING = 0.86; // the spring settles in about a third of a second
const wrap = (n: number, count: number) => ((n % count) + count) % count;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi));
const pad = (n: number) => String(n).padStart(2, '0');

export function TimeWheel({ value, onChange, minuteStep = 5, label }: { value: string; onChange: (time: string) => void; minuteStep?: number; label: string }) {
  const [hour, minute] = value.split(':').map(Number);
  return (
    <div role="group" aria-label={label} className="time-wheel" style={{ height: ROW * ROWS + 12 }}>
      <div className="tw-selection" style={{ height: ROW }} />
      <Wheel label="Часы" count={24} step={1} index={hour} onChange={(h) => onChange(`${pad(h)}:${pad(minute)}`)} />
      <span aria-hidden="true" className="tw-colon">:</span>
      <Wheel label="Минуты" count={Math.ceil(60 / minuteStep)} step={minuteStep} index={Math.round(minute / minuteStep)} onChange={(m) => onChange(`${pad(hour)}:${pad(m * minuteStep)}`)} />
    </div>
  );
}

interface Drag { id: number; start: number; last: number; from: number; at: number; velocity: number }

function Wheel({ label, index, count, step, onChange }: { label: string; index: number; count: number; step: number; onChange: (index: number) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const position = useRef(index); // in rows, not wrapped: 25 is «01» one turn later
  const frame = useRef(0);
  const drag = useRef<Drag | null>(null);
  const wheel = useRef({ sum: 0, at: 0 });
  const [center, setCenter] = useState(index);

  const paint = () => {
    for (const el of root.current?.children ?? []) {
      const away = Number((el as HTMLElement).dataset.slot) - position.current;
      const angle = clamp(away / (ROWS * 0.49), -1.6, 1.6);
      (el as HTMLElement).style.transform = `translateY(${Math.sin(angle) * ROW * ROWS * 0.49}px) scale(${0.81 + 0.19 * Math.cos(angle)}) rotateX(${-angle * 47}deg)`;
      (el as HTMLElement).style.opacity = String(Math.max(0, 1 - Math.abs(away) / (ROWS / 2 + 0.4)) ** 1.6);
    }
  };
  const place = (at: number) => {
    if (Math.round(at) !== Math.round(position.current) && drag.current) buzz(4);
    position.current = at;
    setCenter(Math.round(at));
    paint();
  };
  /** The nearest turn of the wheel that shows `n`. */
  const target = (n: number) => position.current + wrap(n - position.current + count / 2, count) - count / 2;
  const snap = (to: number) => {
    cancelAnimationFrame(frame.current);
    if (prefersReducedMotion() || Math.abs(to - position.current) < 0.001) { place(to); return; }
    let velocity = 0, last = performance.now();
    const tick = (now: number) => {
      let left = clamp((now - last) / 1000, 0, 0.1), at = position.current;
      last = now;
      for (; left > 0; left -= 1 / 240) {
        const dt = Math.min(left, 1 / 240);
        velocity += (OMEGA * OMEGA * (to - at) - 2 * DAMPING * OMEGA * velocity) * dt;
        at += velocity * dt;
      }
      const calm = Math.abs(to - at) < 0.002 && Math.abs(velocity) < 0.05;
      place(calm ? to : at);
      if (!calm) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };
  const choose = (n: number) => {
    const next = wrap(Math.round(n), count);
    if (next === index) snap(target(index));
    else onChange(next);
  };

  useLayoutEffect(() => { if (!drag.current) snap(target(index)); }, [index, count]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(paint);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => {
    const el = root.current!;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || !e.deltaY || drag.current) return;
      e.preventDefault();
      const w = wheel.current;
      if (e.timeStamp - w.at > 130) w.sum = 0;
      w.at = e.timeStamp;
      w.sum += e.deltaY * (e.deltaMode === 0 ? 1 : ROW);
      if (Math.abs(w.sum) >= ROW * 0.65) { choose(index + Math.sign(w.sum)); w.sum = 0; }
    };
    el.addEventListener('wheel', onWheel, { passive: false }); // React listens passively and could not stop the page
    return () => el.removeEventListener('wheel', onWheel);
  });

  const keyDown = (e: KeyboardEvent) => {
    const to = ({ ArrowDown: index - 1, ArrowUp: index + 1, PageDown: index - 5, PageUp: index + 5, Home: 0, End: count - 1 } as Record<string, number>)[e.key];
    if (to === undefined) return;
    e.preventDefault();
    choose(to);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnimationFrame(frame.current);
    drag.current = { id: e.pointerId, start: e.clientY, last: e.clientY, from: position.current, at: e.timeStamp, velocity: 0 };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    const interval = Math.max(8, e.timeStamp - d.at);
    d.velocity = interval > 90 ? 0 : d.velocity * 0.45 + (((d.last - e.clientY) / ROW) * 1000 / interval) * 0.55;
    d.at = e.timeStamp;
    d.last = e.clientY;
    place(d.from + (d.start - e.clientY) / ROW);
  };
  const end = (e: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    drag.current = null;
    if (cancelled) { snap(target(index)); return; }
    if (Math.abs(d.start - e.clientY) < 4) { // a tap picks the row under the finger
      const rect = e.currentTarget.getBoundingClientRect();
      choose(d.from + (e.clientY - rect.top - rect.height / 2) / ROW);
      return;
    }
    const most = Math.min(count / 2 - 0.1, 7);
    choose(position.current + (prefersReducedMotion() || e.timeStamp - d.at > 85 ? 0 : clamp(d.velocity * INERTIA, -most, most)));
  };

  return (
    <div ref={root} className="tw-column" role="spinbutton" tabIndex={0} aria-label={label}
      aria-valuemin={0} aria-valuemax={(count - 1) * step} aria-valuenow={index * step} aria-valuetext={pad(index * step)}
      onKeyDown={keyDown} onPointerDown={down} onPointerMove={move} onPointerUp={(e) => end(e)} onLostPointerCapture={(e) => end(e, true)}>
      {Array.from({ length: ROWS + 4 }, (_, i) => {
        const slot = center + i - Math.floor(ROWS / 2) - 2;
        return <span key={slot} data-slot={slot} aria-hidden="true" className="tw-digit" style={{ height: ROW, marginTop: -ROW / 2 }}>{pad(wrap(slot, count) * step)}</span>;
      })}
    </div>
  );
}
