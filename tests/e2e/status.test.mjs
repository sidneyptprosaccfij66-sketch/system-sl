// Status (Главная): greeting, week strip, XP ring with rank and streak tiles, stat cards, daily quest card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp } from './app-helpers.mjs';

const status = (page) => page.locator('[data-section="status"]');

test('greeting, date with day number, week Mon–Sun with today highlighted', () => withApp('', async ({ page }) => {
  const sec = status(page);
  await sec.getByRole('heading', { name: 'Привет, Никита' }).waitFor();
  assert.match(await sec.locator('.hello-date').textContent(), /3 ноября, день \d+/);
  const days = await sec.locator('.week-strip .wd-name').allTextContents();
  assert.deepEqual(days, ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']);
  assert.equal(await sec.locator('.week-strip [aria-current="date"] .wd-name').textContent(), 'Вт');
}));

test('XP ring links to the level and the rank and streak tiles stay clear of the circle', () => withApp('', async ({ page }) => {
  const sec = status(page);
  const ring = sec.getByRole('link', { name: /Уровень \d+, \d+ из \d+ XP/ });
  await ring.waitFor();
  const rb = await ring.boundingBox();
  const cx = rb.x + rb.width / 2, cy = rb.y + rb.height / 2, r = rb.width * 110 / 236;
  const rank = sec.locator('.hero-tile', { hasText: 'Ранг D' });
  const streak = sec.locator('.hero-tile', { hasText: 'Серия:' });
  assert.match(await streak.textContent(), /4 дня/);
  for (const tile of [rank, streak]) {
    const b = await tile.boundingBox();
    const nx = Math.max(b.x, Math.min(cx, b.x + b.width));
    const ny = Math.max(b.y, Math.min(cy, b.y + b.height));
    assert.ok(Math.hypot(nx - cx, ny - cy) > r, 'tile does not overlap the ring');
  }
}));

test('six stat cards keep data-stat / data-points; daily quest card leads to Today', () => withApp('', async ({ page }) => {
  const sec = status(page);
  assert.equal(await sec.locator('[data-stat][data-points]').count(), 6);
  const dq = sec.getByRole('link', { name: /Daily Quest/ });
  assert.match(await dq.textContent(), /\d+ \/ \d+/);
  await dq.click();
  await page.waitForFunction(() => location.hash === '#/today');
}));
