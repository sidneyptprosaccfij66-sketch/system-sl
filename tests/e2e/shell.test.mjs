import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, menu, nav, openMore } from './app-helpers.mjs';

for (const [width, height] of [[320, 568], [390, 844], [430, 932], [1440, 900]]) {
  test(`the menu opens every page from its top; nothing is wider than the screen at ${width}px`, () => withApp('', async ({ page }) => {
    for (const [name, hash] of [['Навыки', '#/skills'], ['Сегодня', '#/today'], ['Отчёты', '#/reports'], ['Задания', '#/tasks'], ['Статус', '#/status']]) {
      const screen = await nav(page, name);
      assert.equal(await page.evaluate(() => location.hash), hash);
      assert.equal(await page.evaluate(() => scrollY), 0);
      assert.equal(await menu(page).locator('[aria-current=page]').textContent(), name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${name}`);
      await screen.getByRole('main').waitFor();
      await page.mouse.wheel(0, 600);
    }
    for (const sub of ['guides', 'more', 'more/bank', 'more/journal', 'more/settings']) {
      await page.evaluate((r) => { location.hash = `#/${r}`; }, sub);
      await page.locator(`[data-section="${sub}"]`).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${sub}`);
    }
  }, { viewport: { width, height } }));
}

test('the menu has five buttons, each at least 44 px high, and floats above the bottom', () => withApp('', async ({ page }) => {
  const buttons = menu(page).getByRole('button');
  assert.deepEqual(await buttons.allTextContents(), ['Статус', 'Сегодня', 'Задания', 'Отчёты', 'Навыки']);
  for (const h of await buttons.evaluateAll((all) => all.map((b) => b.offsetHeight))) assert.ok(h >= 44);
  assert.equal(await menu(page).evaluate((el) => Math.round(innerHeight - el.getBoundingClientRect().bottom)), 12);
}));

test('back in the browser returns to the previous page', () => withApp('', async ({ page }) => {
  await nav(page, 'Сегодня');
  await nav(page, 'Навыки');
  await page.goBack();
  await page.locator('[data-section="today"]').waitFor();
}));

test('the profile button opens «Ещё»; settings open as a separate page with a way back', () => withApp('', async ({ page }) => {
  const more = await openMore(page);
  assert.equal(await menu(page).locator('[aria-current=page]').count(), 0);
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
