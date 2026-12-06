import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startAutoSync, AUTO_SYNC_EVERY_MS, AUTO_SYNC_GAP_MS } from '../../src/calendar/autoSync';
import { NeedsConsentError } from '../../src/calendar/token';

const tick = () => new Promise((r) => setTimeout(r, 0));

function setup(opts: { token?: boolean; lastSyncAt?: number; connected?: boolean } = {}) {
  const clock = { t: 10_000_000 };
  let lastSyncAt = opts.lastSyncAt;
  let hasToken = opts.token ?? true;
  const synced: string[] = [];
  let visible: (() => void) | null = null;
  let timer: { cb: () => void; ms: number } | null = null;
  let release: (() => void) | null = null;
  let hold = false;
  const stop = startAutoSync({
    now: () => clock.t,
    isConnected: () => opts.connected ?? true,
    lastSyncAt: () => lastSyncAt,
    silentToken: async () => { if (!hasToken) throw new NeedsConsentError('silent'); return 'tok'; },
    sync: async (token) => {
      synced.push(token);
      if (hold) await new Promise<void>((r) => { release = r; });
      lastSyncAt = clock.t;
    },
    onVisible: (cb) => { visible = cb; return () => { visible = null; }; },
    every: (cb, ms) => { timer = { cb, ms }; return () => { timer = null; }; },
  });
  return {
    clock, synced, stop,
    setToken: (v: boolean) => { hasToken = v; },
    show: () => visible?.(),
    fire: () => timer?.cb(),
    timer: () => timer,
    hold: (v: boolean) => { hold = v; },
    release: () => release?.(),
  };
}

test('opening the app syncs on its own when a live token is stored', async () => {
  const s = setup();
  await tick();
  assert.deepEqual(s.synced, ['tok']);
});

test('without a live token nothing syncs and no Google window opens', async () => {
  const s = setup({ token: false });
  await tick();
  s.show(); s.fire();
  await tick();
  assert.deepEqual(s.synced, []);
});

test('coming back to the app syncs again after a pause, but not right after a sync', async () => {
  const s = setup();
  await tick();
  s.show();
  await tick();
  assert.equal(s.synced.length, 1);
  s.clock.t += AUTO_SYNC_GAP_MS + 1;
  s.show();
  await tick();
  assert.equal(s.synced.length, 2);
});

test('while the app stays open it syncs on a timer', async () => {
  const s = setup();
  await tick();
  assert.equal(s.timer()?.ms, AUTO_SYNC_EVERY_MS);
  s.clock.t += AUTO_SYNC_EVERY_MS;
  s.fire();
  await tick();
  assert.equal(s.synced.length, 2);
});

test('triggers during a running sync do not start a second one', async () => {
  const s = setup();
  s.hold(true);
  await tick();
  s.clock.t += AUTO_SYNC_GAP_MS + 1;
  s.show(); s.fire();
  await tick();
  assert.equal(s.synced.length, 1);
  s.release();
});

test('a calendar that is not connected is left alone; stop removes the listeners', async () => {
  const off = setup({ connected: false });
  await tick();
  assert.deepEqual(off.synced, []);
  const on = setup();
  on.stop();
  assert.equal(on.timer(), null);
});
