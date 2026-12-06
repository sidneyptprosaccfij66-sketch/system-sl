import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.mjs';

async function withProto(opts, fn) {
  const app = await openApp({ dir: 'dist-proto', ...opts });
  try {
    await app.page.goto(`${app.url}/index.html`);
    await fn(app);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
}

test('completing a task shows QUEST COMPLETED window that closes by itself', () => withProto({}, async ({ page }) => {
  await page.getByRole('button', { name: 'Выполнить задание' }).click();
  const win = page.locator('[role=status]', { hasText: 'QUEST COMPLETED' });
  await win.waitFor({ state: 'visible', timeout: 3000 });
  await win.waitFor({ state: 'detached', timeout: 12000 });
}));

test('level up opens the LEVEL UP window; «Продолжить» closes it', () => withProto({}, async ({ page }) => {
  await page.getByRole('button', { name: 'Level up' }).click();
  const win = page.getByRole('dialog', { name: /LEVEL UP/ });
  await win.getByText('LEVEL UP', { exact: true }).waitFor({ timeout: 3000 });
  await win.getByRole('heading', { name: /^Уровень \d+$/ }).waitFor();
  await win.getByText(/^Ранг [EDCBAS]/).waitFor();
  await win.getByText('Всего XP').waitFor();
  await win.getByText(/^До уровня \d+$/).waitFor();
  const badge = win.locator('.lvl-badge');
  assert.equal(await badge.evaluate((el) => el.offsetWidth), 230); // layout size; the pop-in scales it .92 → 1
  await page.waitForTimeout(3500); // the window waits for the player, it does not close by itself
  const go = win.getByRole('button', { name: 'Продолжить' });
  const b = await go.boundingBox();
  assert.ok(b.height >= 44);
  await go.click();
  await win.waitFor({ state: 'detached', timeout: 3000 });
}));

test('rank up uses the same window with the new crest in the centre', () => withProto({}, async ({ page }) => {
  await page.getByRole('button', { name: 'Rank up' }).click();
  const win = page.getByRole('dialog', { name: /RANK UP/ });
  await win.getByRole('img', { name: /^Ранг [EDCBAS]$/ }).waitFor({ timeout: 3000 });
  await win.getByRole('button', { name: 'Продолжить' }).click();
  await win.waitFor({ state: 'detached', timeout: 3000 });
}));

test('penalty plays the PENALTY scene', () => withProto({}, async ({ page }) => {
  await page.getByRole('button', { name: 'Штраф' }).click();
  await page.locator('.scene-penalty', { hasText: 'PENALTY' }).waitFor({ timeout: 3000 });
}));

test('reduced motion still shows the same messages', () => withProto({ reducedMotion: 'reduce' }, async ({ page }) => {
  await page.getByRole('button', { name: 'Выполнить задание' }).click();
  await page.locator('[role=status]', { hasText: 'QUEST COMPLETED' }).waitFor({ timeout: 3000 });
  await page.getByRole('button', { name: 'Level up' }).click();
  await page.getByRole('dialog', { name: /LEVEL UP/ }).waitFor({ timeout: 6000 });
}));

test('prototype has no horizontal scroll on phone width', () => withProto({}, async ({ page }) => {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.ok(ok);
}));
