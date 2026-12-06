import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTokenSource, NeedsConsentError } from '../../src/calendar/token';

function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}
function setup(t0 = 1_000_000) {
  const clock = { t: t0 };
  const storage = memStorage();
  const calls: { prompt: string; hint?: string }[] = [];
  const request = async (prompt: string, hint?: string) => { calls.push({ prompt, hint }); return { token: `tok${calls.length}`, expiresIn: 3600 }; };
  const make = () => createTokenSource({ storage, now: () => clock.t, request });
  return { clock, storage, calls, make };
}

test('a tap asks Google without the consent screen and with the signed-in account as a hint', async () => {
  const { calls, make } = setup();
  assert.equal(await make().get('tap', 'me@example.com'), 'tok1');
  assert.deepEqual(calls, [{ prompt: '', hint: 'me@example.com' }]);
});

test('the token survives a page reload until it expires', async () => {
  const { clock, calls, make } = setup();
  await make().get('tap', 'me@example.com');
  clock.t += 30 * 60_000;
  assert.equal(await make().get('silent', 'me@example.com'), 'tok1'); // a fresh module instance = a reload
  assert.equal(await make().get('tap', 'me@example.com'), 'tok1');
  assert.equal(calls.length, 1);
});

test('silent mode never opens Google: without a live token it fails', async () => {
  const { clock, calls, make } = setup();
  await assert.rejects(make().get('silent', 'me@example.com'), NeedsConsentError);
  await make().get('tap', 'me@example.com');
  clock.t += 3600_000 - 30_000; // less than a minute left
  await assert.rejects(make().get('silent', 'me@example.com'), NeedsConsentError);
  assert.equal(calls.length, 1);
});

test('a token of another account is not reused', async () => {
  const { calls, make } = setup();
  await make().get('tap', 'me@example.com');
  await assert.rejects(make().get('silent', 'other@example.com'), NeedsConsentError);
  assert.equal(await make().get('tap', 'other@example.com'), 'tok2');
  assert.equal(calls.length, 2);
});

test('two taps at once open Google once', async () => {
  const { calls, make } = setup();
  const src = make();
  const [a, b] = await Promise.all([src.get('tap'), src.get('tap')]);
  assert.equal(a, b);
  assert.equal(calls.length, 1);
});

test('forget drops a rejected token', async () => {
  const { storage, make } = setup();
  const src = make();
  await src.get('tap');
  src.forget();
  assert.equal(storage.m.size, 0);
  await assert.rejects(src.get('silent'), NeedsConsentError);
});
