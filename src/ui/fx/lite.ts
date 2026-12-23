// «Облегчённая графика»: a per-device switch (localStorage) for weak phones.
// White cards instead of glass, no blur anywhere (html.lite in the styles).
// `?lite=1` in the address turns it on for this page load (tests, quick checks).
import { useSyncExternalStore } from 'react';

const KEY = 'system.lite';
const LITE_EVENT = 'system-lite';

export function isLite(): boolean {
  try {
    if (new URLSearchParams(location.search).get('lite') === '1') return true;
    return localStorage.getItem(KEY) === '1';
  } catch { return false; }
}

export function applyLite(on = isLite()): void {
  document.documentElement.classList.toggle('lite', on);
}

export function setLite(on: boolean): void {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* private mode: class only */ }
  applyLite(on);
  window.dispatchEvent(new Event(LITE_EVENT));
}

const watch = (run: () => void) => { window.addEventListener(LITE_EVENT, run); return () => window.removeEventListener(LITE_EVENT, run); };
export const useLite = () => useSyncExternalStore(watch, isLite);
