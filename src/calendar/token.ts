// Google Calendar access token: kept for its hour (also across reloads) so the app can sync without asking again.
// 'silent' only reuses a live token and never opens Google (a window opened without a tap is blocked anyway);
// 'tap' (after a button press) asks Google without the consent screen and with the signed-in account as a hint,
// so the window closes by itself when access was granted before.
export class NeedsConsentError extends Error {}

export type TokenMode = 'silent' | 'tap';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
interface Saved { token: string; until: number; who?: string }

export interface TokenDeps {
  storage: Store | null;
  now: () => number;
  request: (prompt: string, hint?: string) => Promise<{ token: string; expiresIn: number }>;
}

const KEY = 'system.calendarToken';
const MARGIN_MS = 60_000;

export function createTokenSource({ storage, now, request }: TokenDeps) {
  let mem: Saved | null = null;
  let pending: Promise<string> | null = null;

  const read = (): Saved | null => {
    if (mem) return mem;
    try { mem = JSON.parse(storage?.getItem(KEY) ?? 'null'); } catch { mem = null; }
    return mem;
  };
  const live = (hint?: string): string | null => {
    const s = read();
    if (!s || s.until <= now() + MARGIN_MS) return null;
    if (hint && s.who && s.who !== hint) return null;
    return s.token;
  };
  const forget = () => { mem = null; try { storage?.removeItem(KEY); } catch { /* private mode */ } };

  return {
    /** True when a sync can run now without opening Google. */
    hasLive: (hint?: string) => live(hint) !== null,
    async get(mode: TokenMode, hint?: string): Promise<string> {
      const t = live(hint);
      if (t) return t;
      if (mode === 'silent') throw new NeedsConsentError('silent');
      pending ??= request('', hint).then(({ token, expiresIn }) => {
        mem = { token, until: now() + expiresIn * 1000, who: hint };
        try { storage?.setItem(KEY, JSON.stringify(mem)); } catch { /* private mode */ }
        return token;
      }).finally(() => { pending = null; });
      return pending;
    },
    forget,
  };
}
export type TokenSource = ReturnType<typeof createTokenSource>;
