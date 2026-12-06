// Rank crest: shown on the status screen; endless effects stop in lite mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.mjs';

async function open(query, fn) {
  const app = await openApp();
  try {
    await app.page.goto(`${app.url}/index.html?demo=1&now=2026-11-03T09:00:00Z${query}`);
    await app.page.locator('[data-app-ready]').waitFor({ timeout: 8000 });
    await fn(app.page);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
}

test('the demo player (level 12) has the D crest on the status screen', () => open('', async (page) => {
  const crest = page.locator('[data-section="status"]').getByRole('img', { name: 'Ранг D' }).first();
  await crest.waitFor();
  assert.ok(await crest.isVisible());
  assert.equal(await crest.evaluate((el) => el.classList.contains('crest')), true);
}));

test('an A crest has a running edge that lite mode keeps still', async () => {
  await open('&level=55', async (page) => {
    await page.getByRole('img', { name: 'Ранг A' }).first().waitFor();
    const spin = page.locator('.crest .spin').first();
    assert.notEqual(await spin.evaluate((el) => getComputedStyle(el).animationName), 'none');
  });
  await open('&level=55&lite=1', async (page) => {
    const spin = page.locator('.crest .spin').first();
    await spin.waitFor({ state: 'attached' });
    assert.equal(await spin.evaluate((el) => getComputedStyle(el).animationName), 'none');
  });
});
