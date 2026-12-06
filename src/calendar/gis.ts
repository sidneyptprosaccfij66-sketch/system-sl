// Google Identity Services token client (runs in the browser, no server) and the app-wide calendar sync.
import type { Engine } from '../app/engine';
import { createCalendarApi } from './api';
import { runSync } from './runSync';
import { createTokenSource, NeedsConsentError, type TokenMode, type TokenSource } from './token';

export { NeedsConsentError };

export const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
].join(' ');

declare global { interface Window { google?: any } }

let scriptLoad: Promise<void> | null = null;
/** Loads the Google sign-in script; called early so a tap opens Google at once (Safari blocks late windows). */
export function preloadGis(): Promise<void> {
  scriptLoad ??= new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = 'https://accounts.google.com/gsi/client';
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => { scriptLoad = null; reject(new Error('Не удалось загрузить вход Google')); };
    document.head.appendChild(el);
  });
  return scriptLoad;
}

function gisRequest(clientId: string) {
  return async (prompt: string, hint?: string) => {
    await preloadGis();
    return new Promise<{ token: string; expiresIn: number }>((resolve, reject) => {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: CALENDAR_SCOPES,
        login_hint: hint,
        callback: (r: any) => {
          if (r.error || !r.access_token) { reject(new NeedsConsentError(r.error ?? 'no token')); return; }
          resolve({ token: r.access_token, expiresIn: Number(r.expires_in ?? 3600) });
        },
        error_callback: (e: any) => reject(new NeedsConsentError(e?.type ?? 'popup')),
      });
      client.requestAccessToken({ prompt });
    });
  };
}

const safeStorage = (): Storage | null => { try { return window.localStorage; } catch { return null; } };

let account: string | undefined;
let source: TokenSource | null = null;
/** The signed-in Google account: Google gets it as a hint and does not ask to pick an account. */
export function setCalendarAccount(email: string | null | undefined) { account = email ?? undefined; }

function tokens(clientId: string): TokenSource {
  source ??= createTokenSource({ storage: safeStorage(), now: Date.now, request: gisRequest(clientId) });
  return source;
}

export const getCalendarToken = (clientId: string, mode: TokenMode) => tokens(clientId).get(mode, account);
export const hasLiveCalendarToken = (clientId: string) => tokens(clientId).hasLive(account);

/** Calls the Calendar API with a token; a token Google rejects (401) is dropped so the next tap asks again. */
export async function withCalendar<T>(clientId: string, mode: TokenMode, fn: (api: ReturnType<typeof createCalendarApi>) => Promise<T>): Promise<T> {
  const api = createCalendarApi(await getCalendarToken(clientId, mode));
  try { return await fn(api); }
  catch (e) { if (/Calendar API 401/.test(String(e))) tokens(clientId).forget(); throw e; }
}

/** Full sync; returns the human-readable failures (empty = all good). */
export async function syncCalendar(engine: Engine, clientId: string, mode: TokenMode): Promise<string[]> {
  const failures = await withCalendar(clientId, mode, (api) => runSync(engine, api));
  if (failures.some((f) => /Calendar API 401/.test(f))) tokens(clientId).forget();
  return failures;
}
