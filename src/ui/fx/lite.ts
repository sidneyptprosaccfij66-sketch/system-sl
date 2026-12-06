// "Облегчённая графика": a per-device switch (localStorage) for weak phones.
// Turns off glass blur (cards become solid), drifting background glows and endless
// ambient animations; one-off effects (system windows, level-up) stay.
// `?lite=1` in the address turns it on for this page load (tests, quick checks).
const KEY = 'system.lite';
export const LITE_EVENT = 'system-lite';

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
