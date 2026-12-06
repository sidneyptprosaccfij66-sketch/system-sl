import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.mjs';

async function load(reducedMotion) {
  const app = await openApp({ reducedMotion });
  await app.page.goto(`${app.url}/index.html?demo=1&now=2026-11-03T09:00:00Z`);
  await app.page.locator('[data-app-ready]').waitFor();
  return app;
}
const endless = (page) => page.evaluate(() => document.querySelector('[data-section="status"]').getAnimations({ subtree: true })
  .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length);

test('status screen boots with a one-off intro and then stays calm', async () => {
  const app = await load('no-preference');
  try {
    const lv = await app.page.locator('.hero-num').textContent();
    assert.notEqual(lv, '12', 'level counts up from zero on open');
    await app.page.waitForTimeout(2500);
    assert.equal(await app.page.locator('.hero-num').textContent(), '12');
    assert.equal(await endless(app.page), 0, 'no endless animation on the status screen');
  } finally { await app.close(); }
});

test('reduced motion: no animation, values shown at once', async () => {
  const app = await load('reduce');
  try {
    assert.equal(await app.page.locator('.hero-num').textContent(), '12');
    await app.page.waitForTimeout(300);
    assert.equal(await endless(app.page), 0);
  } finally { await app.close(); }
});
