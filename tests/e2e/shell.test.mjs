import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, openMore } from './app-helpers.mjs';

for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`menu scrolls the feed to each section; nothing overflows at ${vp.width}px`, () => withApp('', async ({ page }) => {
    for (const [name, hash] of [['Навыки', '#/skills'], ['Сегодня', '#/today'], ['Отчёты', '#/reports'], ['Задания', '#/tasks'], ['Статус', '#/status']]) {
      const sec = await nav(page, name);
      await page.waitForFunction((h) => location.hash === h, hash);
      await page.waitForFunction((el) => Math.abs(el.getBoundingClientRect().top) < 120, await sec.elementHandle());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${name}`);
    }
  }, vp));
}

test('the tab bar has five glass tabs, 64 px high and 16 px above the bottom', () => withApp('', async ({ page }) => {
  const bar = page.getByRole('navigation', { name: 'Разделы' });
  const labels = await bar.getByRole('link').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  assert.deepEqual(labels, ['Статус', 'Сегодня', 'Задания', 'Отчёты', 'Навыки']);
  const m = await bar.evaluate((el) => {
    const b = el.getBoundingClientRect();
    const icon = el.querySelector('svg');
    return { h: b.height, bottom: innerHeight - b.bottom, icon: icon.getBoundingClientRect().width, stroke: icon.getAttribute('stroke-width') };
  });
  assert.equal(Math.round(m.h), 64);
  assert.equal(Math.round(m.bottom), 16);
  assert.equal(Math.round(m.icon), 20);
  assert.equal(m.stroke, '1.6');
}));

test('reports has a placeholder until the first evening report', () => withApp('', async ({ page }) => {
  const reports = await nav(page, 'Отчёты');
  await reports.getByText('Отчёты появятся после первого вечернего отчёта').waitFor();
  await page.waitForTimeout(400); // let the scroll spy settle
  const link = page.getByRole('navigation', { name: 'Разделы' }).getByRole('link', { name: 'Отчёты', exact: true });
  assert.equal(await link.getAttribute('aria-current'), 'page');
  assert.equal(await page.evaluate(() => location.hash), '#/reports');
}));

test('scrolling the feed highlights the current section in the menu', () => withApp('', async ({ page }) => {
  await page.locator('[data-section="skills"]').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('[data-section="skills"]').scrollIntoView({ block: 'start' }));
  const link = page.getByRole('navigation', { name: 'Разделы' }).getByRole('link', { name: 'Навыки', exact: true });
  await page.waitForFunction((el) => el.getAttribute('aria-current') === 'page', await link.elementHandle());
}));

test('the profile button opens «Ещё»; settings open as a separate page with a way back', () => withApp('', async ({ page }) => {
  const more = await openMore(page);
  await page.waitForFunction(() => location.hash === '#/more');
  await more.getByRole('link', { name: /Настройки/ }).click();
  await page.getByRole('heading', { name: 'Настройки' }).waitFor();
  await page.getByRole('link', { name: 'Назад' }).click();
  await page.getByRole('heading', { name: 'Ещё' }).waitFor();
  await page.getByRole('link', { name: 'Назад' }).click();
  await page.locator('[data-section="status"]').waitFor();
}));

test('first sign-in asks to accept the System', () => withApp('&fresh=1', async ({ page }) => {
  await page.getByText('Will you accept?').waitFor();
  await page.getByRole('button', { name: 'Принять' }).click();
  await page.getByRole('heading', { name: /^Привет, / }).waitFor();
}));
