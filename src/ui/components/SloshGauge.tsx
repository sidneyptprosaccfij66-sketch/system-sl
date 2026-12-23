// Black water for a counted habit: a tank to fill by finger, and the same water lying on its side
// in the Daily Quest scale. Adapted from <SloshGauge /> by React Bits (reactbits.dev): the same physics
// and the same two waves, but drawn as SVG paths instead of WebGL, so the number and the marks turn white
// exactly along the wave. The original rolls for ever; here the water calms down and nothing is drawn.
import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { buzz } from '../fx/haptics';
import { prefersReducedMotion } from '../fx/motion';

const VISCOSITY = 0.35, TILT = 0.45, SPLASH = 0.2, STEP = 1 / 120;
const RISE = 0.9; // s: how long the water rises from empty when its screen opens
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Height of a wave above the level at u = 0…1 across the surface, in widths of the surface. */
type Wave = (u: number) => number;
interface Water { length: number; across: number; draw: (level: number, front: Wave, back: Wave) => void }

/** `delay` (ms) holds the first rise back. `measure` gives the size along the level and across the surface, and draws one frame. */
function useWater(root: RefObject<Element | null>, share: number, delay: number, measure: () => Water) {
  // x: level in %, v: its speed, slope / curl: tilt and bend of the surface, stir: how much it still rolls,
  // pull: where the finger holds the surface, from 1 (left) to -1 (right), rise: the first filling, over at 1.
  const sim = useRef({ x: prefersReducedMotion() ? share * 100 : 0, rise: -delay / 1000 / RISE, v: 0, to: share * 100, slope: 0, rate: 0, curl: 0, curlRate: 0, stir: 0, time: 0, last: 0, frame: 0, visible: false, held: false, pull: 0.84 });

  const paint = () => {
    const s = sim.current, { length, across, draw } = measure();
    const edge = clamp((Math.min(s.x, 100 - s.x) / 100) * length / (0.22 * across), 0, 1); // no wave at the very ends
    const lean = edge * clamp(s.slope * 0.15, -0.22, 0.22), kick = edge * clamp(s.curl * 0.24, -0.1, 0.1), swell = edge * 0.05 * s.stir;
    const one = (u: number) => Math.cos(u * Math.PI), two = (u: number) => Math.cos(2 * u * Math.PI), three = (u: number) => Math.cos(3 * u * Math.PI);
    const roll: Wave = (u) => Math.sin(s.time * 1.7 + 1.1) * one(u) + 0.57 * Math.sin(s.time * 2.43) * two(u);
    const drift: Wave = (u) => 0.27 * Math.cos(s.time * 3.11 + 0.4) * three(u);
    draw(s.x / 100,
      (u) => lean * one(u) + kick * two(u) + swell * (roll(u) + drift(u)) + 0.16 * lean * three(u),
      (u) => 0.52 * lean * one(u) - kick * three(u) - swell * (roll(u) - drift(u)));
  };
  const rest = () => {
    const s = sim.current;
    cancelAnimationFrame(s.frame);
    Object.assign(s, { x: s.to, v: 0, slope: 0, rate: 0, curl: 0, curlRate: 0, stir: 0, rise: 1, last: 0, frame: 0 });
  };
  const tick = (now: number) => {
    const s = sim.current;
    const passed = s.last ? clamp((now - s.last) / 1000, 0, 0.05) : STEP;
    s.last = now;
    s.time += passed;
    s.stir *= Math.exp(-passed * 0.75);
    s.rise = Math.min(1, s.rise + passed / RISE);
    const to = s.to * (1 - (1 - Math.max(0, s.rise)) ** 3);
    // Under a finger the water follows closely, after that it swings freely.
    const frequency = (s.held ? 44 : 23) - 13 * VISCOSITY, k = frequency * frequency, c = 2 * (s.held ? 0.84 : 0.68) * frequency;
    for (let n = Math.ceil(passed / STEP), h = passed / Math.max(n, 1); n > 0; n--) {
      s.v += (k * (to - s.x) - c * s.v) * h;
      const force = Math.tanh(s.v / 190) * TILT;
      s.curlRate += (390 * (force * (2 * s.pull * s.pull - 1) * (0.9 + SPLASH) - s.curl) - (10 + 8 * VISCOSITY) * s.curlRate) * h;
      s.curl += s.curlRate * h;
      s.rate += (192 * (force * 3.2 * s.pull - s.slope) - (6 + 8 * VISCOSITY) * s.rate) * h;
      s.slope += s.rate * h;
      s.x += s.v * h;
      if (s.x > 100 || s.x < 0) { s.x = clamp(s.x, 0, 100); s.v *= -SPLASH * 0.55; }
    }
    const calm = s.rise === 1 && s.stir < 0.02 && Math.abs(s.to - s.x) < 0.05 && Math.abs(s.v) < 2 && Math.abs(s.slope) < 0.005 && Math.abs(s.rate) < 0.05 && Math.abs(s.curl) < 0.004 && Math.abs(s.curlRate) < 0.05;
    if (calm) rest();
    else s.frame = requestAnimationFrame(tick);
    paint();
  };
  const wake = () => {
    const s = sim.current;
    if (!s.visible || prefersReducedMotion()) { rest(); paint(); return; }
    s.stir = 1;
    if (!s.frame) s.frame = requestAnimationFrame(tick);
  };
  /** Sends the water to a level; `at` is where the finger is across the surface, null = no finger. */
  const pour = (to: number, at: number | null = null) => {
    const s = sim.current;
    s.held = at !== null;
    if (s.held) s.rise = 1; // the finger does not wait
    s.pull = at === null ? 0.84 : Math.cos(Math.PI * at);
    s.to = clamp(to, 0, 1) * 100;
    wake();
  };

  useLayoutEffect(() => {
    if (sim.current.held) return;
    if (Math.abs(sim.current.to - share * 100) < 0.001) paint();
    else pour(share);
  }, [share]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // It sways once when it scrolls into view and stops when it is out of sight.
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === sim.current.visible) return;
      sim.current.visible = entry.isIntersecting;
      wake();
    });
    const sized = new ResizeObserver(paint);
    seen.observe(root.current!);
    sized.observe(root.current!);
    return () => { seen.disconnect(); sized.disconnect(); rest(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { pour, level: () => sim.current.to / 100 };
}

const W = 96, H = 104;
const BAND = 8; // px around the surface where a press takes hold of it and does not move it

export function SloshGauge({ count, goal, label, onPour, onDone }: {
  count: number; goal: number; label: string;
  /** Every new whole number under the finger. */ onPour: (count: number) => void;
  /** Released on this number; null = cancelled. */ onDone: (count: number | null) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const front = useRef<SVGPathElement>(null), back = useRef<SVGPathElement>(null), clip = useRef<SVGPathElement>(null);
  const grip = useRef<{ id: number; grab: number; from: number; sent: number } | null>(null);
  const { pour, level } = useWater(root, count / goal, 250, () => ({
    length: H, across: W,
    draw: (x, ahead, behind) => {
      const path = (wave: Wave) => {
        if (x <= 0) return '';
        let d = `M0 ${H}`;
        for (let at = 0; at <= W; at += 2) d += `L${at} ${(H * (1 - x) - W * wave(at / W)).toFixed(2)}`;
        return `${d}L${W} ${H}Z`;
      };
      const d = path(ahead);
      front.current?.setAttribute('d', d);
      clip.current?.setAttribute('d', d);
      back.current?.setAttribute('d', path(behind));
    },
  }));

  const place = (e: PointerEvent) => {
    const r = root.current!.getBoundingClientRect();
    return { at: clamp((e.clientX - r.left) / r.width, 0, 1), level: (r.bottom - e.clientY) / r.height };
  };
  const follow = (to: number, at: number) => {
    const g = grip.current!, next = Math.round(clamp(to, 0, 1) * goal);
    pour(to, at);
    if (next !== g.sent) { g.sent = next; buzz(4); onPour(next); }
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (grip.current || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = place(e), near = Math.abs(p.level - level()) * H <= BAND;
    grip.current = { id: e.pointerId, grab: near ? level() - p.level : 0, from: count, sent: count };
    if (!near) follow(p.level, p.at);
  };
  const move = (e: PointerEvent) => {
    const g = grip.current;
    if (g?.id !== e.pointerId) return;
    const p = place(e);
    follow(p.level + g.grab, p.at);
  };
  const finish = (keep: boolean) => {
    const g = grip.current;
    if (!g) return;
    grip.current = null;
    pour((keep ? g.sent : g.from) / goal);
    onDone(keep ? g.sent : null);
  };
  const keyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && grip.current) { e.stopPropagation(); finish(false); return; }
    const to = ({ ArrowUp: count + 1, ArrowRight: count + 1, ArrowDown: count - 1, ArrowLeft: count - 1, Home: 0, End: goal } as Record<string, number>)[e.key];
    if (to === undefined || grip.current) return;
    e.preventDefault();
    onDone(clamp(to, 0, goal));
  };

  // Drawn twice: dark on the glass and white under the water. One mark is one glass.
  const face = (
    <>
      {Array.from({ length: goal - 1 }, (_, i) => <line key={i} x1={W - 18} x2={W - 9} y1={(H * (i + 1)) / goal} y2={(H * (i + 1)) / goal} />)}
      <text x="11" y={H - 12}>{count}<tspan dx="4">{goal < 10 ? 'из ' : '/ '}{goal}</tspan></text>
    </>
  );
  return (
    <div ref={root} className="n-tank" role="slider" tabIndex={0} aria-orientation="vertical" aria-label={label}
      aria-valuemin={0} aria-valuemax={goal} aria-valuenow={count} aria-valuetext={`${count} из ${goal}`}
      onKeyDown={keyDown} onPointerDown={down} onPointerMove={move} onPointerUp={(e) => { if (grip.current?.id === e.pointerId) finish(true); }}
      onPointerCancel={() => finish(false)} onLostPointerCapture={() => finish(false)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
        <clipPath id={id}><path ref={clip} /></clipPath>
        <path ref={back} className="n-water-back" />
        <g>{face}</g>
        <path ref={front} className="n-water-front" />
        <g clipPath={`url(#${id})`} className="n-tank-under">{face}</g>
      </svg>
    </div>
  );
}

const REACH = 26; // px: the bar is only 14px high, so its waves are as long as in a 26px wide tank

/** The water of the tank turned on its side: one tick of the scale that fills from left to right. */
export function WaterBar({ share, delay }: { share: number; delay: number }) {
  const svg = useRef<SVGSVGElement>(null), front = useRef<SVGPathElement>(null), back = useRef<SVGPathElement>(null);
  useWater(svg, share, delay, () => {
    const { clientWidth: length = 0, clientHeight: height = 0 } = svg.current ?? {};
    return {
      length, across: REACH,
      draw: (x, ahead, behind) => {
        const path = (wave: Wave) => {
          if (x <= 0) return '';
          let d = 'M0 0';
          for (let y = 0; y <= height; y += 0.5) d += `L${(length * x + REACH * wave(y / height)).toFixed(2)} ${y}`;
          return `${d}L0 ${height}Z`;
        };
        front.current?.setAttribute('d', path(ahead));
        back.current?.setAttribute('d', path(behind));
      },
    };
  });
  return <svg ref={svg} className="n-water" aria-hidden="true"><path ref={back} className="n-water-back" /><path ref={front} className="n-water-front" /></svg>;
}
