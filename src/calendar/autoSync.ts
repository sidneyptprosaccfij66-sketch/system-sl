// Background calendar sync: on app start, when the app comes back to the screen and on a timer,
// as long as a live token is stored. It never opens Google itself — that needs a tap.
export const AUTO_SYNC_EVERY_MS = 10 * 60_000;
/** Coming back to the app syncs only when the last sync is older than this. */
export const AUTO_SYNC_GAP_MS = 2 * 60_000;

export interface AutoSyncDeps {
  now: () => number;
  isConnected: () => boolean;
  lastSyncAt: () => number | undefined;
  silentToken: () => Promise<string>;
  sync: (token: string) => Promise<unknown>;
  onVisible: (cb: () => void) => () => void;
  every: (cb: () => void, ms: number) => () => void;
}

export function startAutoSync(d: AutoSyncDeps): () => void {
  let running = false;
  const maybe = async (force: boolean) => {
    if (running || !d.isConnected()) return;
    const last = d.lastSyncAt();
    if (!force && last !== undefined && d.now() - last < AUTO_SYNC_GAP_MS) return;
    running = true;
    try { await d.sync(await d.silentToken()); } catch { /* no live token or offline: wait for the next trigger */ } finally { running = false; }
  };
  void maybe(true);
  const offVisible = d.onVisible(() => void maybe(false));
  const offTimer = d.every(() => void maybe(false), AUTO_SYNC_EVERY_MS);
  return () => { offVisible(); offTimer(); };
}
