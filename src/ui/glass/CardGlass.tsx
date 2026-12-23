// Glass cards: what lies behind them, and the bend of its edges. The material is in theme/screens.css.
// After Liquid Glass Expandable Sidebar (MIT, Troy Lorents / Automate Flows).
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Folds of white paper, drawn once. Clear glass over an even background would not be seen. */
export function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!, ctx = canvas.getContext('2d')!;
    const { width: w, height: h } = canvas, image = ctx.createImageData(w, h);
    for (let row = 0, at = 0; row < h; row++) for (let col = 0; col < w; col++, at += 4) {
      const x = col / w, y = (row / h) * 2.1;
      const p = x * 0.75 + y * 1.35 + 0.2 * Math.sin(x * 3.1 + y * 1.7) + 0.14 * Math.sin(y * 4.3 - x * 2.2 + 1);
      const t = p - Math.floor(p);
      // A fold gets lighter for most of its width, then drops into the shadow of the next one.
      const light = smooth(0, 0.8, t) * (1 - smooth(0.93, 1, t));
      image.data.set([0, 1, 2].map(() => 203 + 39 * light), at);
      image.data[at + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, []);
  return <canvas ref={ref} className="n-backdrop" width={260} height={546} aria-hidden="true" />;
}

const CARDS = '.card';
const SVG = 'http://www.w3.org/2000/svg';
const EDGE = 18, BEND = 28; // px: how wide the bent edge is, how far it moves the picture

/** Where each point of the glass takes its picture from: red is sideways, green is up and down. */
function lensMap(width: number, height: number, radius: number) {
  const map = document.createElement('canvas');
  map.width = Math.ceil(width / 2); map.height = Math.ceil(height / 2);
  const ctx = map.getContext('2d')!;
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, map.width, map.height);
  const image = ctx.getImageData(0, 0, map.width, map.height);
  for (let row = 0; row < map.height; row++) for (let col = 0; col < map.width; col++) {
    const x = col * 2 + 1 - width / 2, y = row * 2 + 1 - height / 2;
    const dx = Math.abs(x) - width / 2 + radius, dy = Math.abs(y) - height / 2 + radius;
    const depth = radius - (dx > 0 && dy > 0 ? Math.hypot(dx, dy) : Math.max(dx, dy));
    if (depth <= 0) continue;
    if (depth >= EDGE) { if (dy < 0) col = Math.max(col, map.width - col - 1); continue; } // the flat middle
    const bend = Math.sin((depth / EDGE) * Math.PI) * 110;
    const [nx, ny] = dx > 0 && dy > 0 ? [dx / Math.hypot(dx, dy), dy / Math.hypot(dx, dy)] : dx > dy ? [1, 0] : [0, 1];
    const at = (row * map.width + col) * 4;
    image.data[at] = 128 + Math.sign(x) * nx * bend;
    image.data[at + 1] = 128 + Math.sign(y) * ny * bend;
  }
  ctx.putImageData(image, 0, 0);
  return map.toDataURL();
}

/** Bends the edges of the cards. Only Chromium can do it; elsewhere the glass stays blurred and lit. */
export function useCardLens(root: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const page = root.current;
    if (!on || !page || !/Chrome\//.test(navigator.userAgent) || !CSS.supports('backdrop-filter', 'url(#a)')) return;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'n-lenses');
    svg.setAttribute('aria-hidden', 'true');
    page.append(svg);
    const lenses = new Map<string, Promise<string>>(); // one for every size of a card
    const lens = (w: number, h: number, r: number) => {
      const key = `${w}-${h}-${r}`;
      let ready = lenses.get(key);
      if (!ready) lenses.set(key, ready = (async () => {
        const href = lensMap(w, h, r), id = `n-lens-${key}`;
        const image = new Image();
        image.src = href;
        await image.decode();
        svg.insertAdjacentHTML('beforeend', `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage href="${href}" width="100%" height="100%" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${BEND}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
        return `url(#${id})`;
      })());
      return ready;
    };
    // A card that is folding a row away keeps its old lens, stretched, until it stands still.
    const timers = new Map<Element, number>();
    const fit = async (card: HTMLElement) => {
      timers.delete(card);
      const w = card.offsetWidth, h = card.offsetHeight;
      if (!w || !h || !card.isConnected) return;
      const url = await lens(w, h, parseFloat(getComputedStyle(card).borderTopLeftRadius)).catch(() => '');
      if (url && card.offsetHeight === h && card.offsetWidth === w) card.style.setProperty('--n-lens', url);
    };
    const sizes = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        clearTimeout(timers.get(target));
        timers.set(target, window.setTimeout(() => void fit(target as HTMLElement), 120));
      }
    });
    const watch = () => page.querySelectorAll(CARDS).forEach((card) => sizes.observe(card));
    const added = new MutationObserver((list) => {
      if (list.some((m) => [...m.addedNodes].some((n) => n instanceof HTMLElement))) watch();
    });
    added.observe(page, { childList: true, subtree: true });
    watch();
    return () => {
      added.disconnect(); sizes.disconnect(); timers.forEach((t) => clearTimeout(t));
      page.querySelectorAll<HTMLElement>(CARDS).forEach((card) => card.style.removeProperty('--n-lens'));
      svg.remove();
    };
  }, [root, on]);
}
