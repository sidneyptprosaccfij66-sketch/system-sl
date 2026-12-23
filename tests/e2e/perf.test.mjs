// Guards for rendering cost: nothing moves on its own, glass is only on two pages, lite graphics has none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, openMore } from './app-helpers.mjs';

const blurred = (page) => page.evaluate(() => [...document.querySelectorAll('.card')].filter((el) => getComputedStyle(el).backdropFilter !== 'none').length);

test('no page has an endless animation', () => withApp('', async ({ page }) => {
  for (const name of ['Статус', 'Сегодня', 'Задания', 'Отчёты', 'Навыки']) {
    await nav(page, name);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).length), 0, name);
  }
}));

test('glass is on Status and Reports; pages with lists are white', () => withApp('', async ({ page }) => {
  for (const [name, glass] of [['Статус', true], ['Сегодня', false], ['Задания', false], ['Отчёты', true], ['Навыки', false]]) {
    await nav(page, name);
    assert.equal((await blurred(page)) > 0, glass, name);
    assert.equal(await page.locator('.n-backdrop').count(), glass ? 1 : 0, name);
  }
}));

test('lite graphics takes the glass and every blur away and is remembered', () => withApp('', async ({ page }) => {
  await (await openMore(page)).getByRole('link', { name: /Настройки/ }).click();
  const lite = page.getByRole('switch', { name: 'Облегчённая графика' });
  await lite.click();
  await page.reload();
  await page.locator('[data-app-ready]').waitFor();
  assert.equal(await lite.getAttribute('aria-checked'), 'true');
  await nav(page, 'Статус');
  assert.equal(await blurred(page), 0);
  assert.equal(await page.locator('.n-backdrop').count(), 0);
  assert.equal(await page.locator('.n-menu').evaluate((el) => getComputedStyle(el).backdropFilter), 'none');
}));
