import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, newTask } from './app-helpers.mjs';

test('time is set on a 24-hour wheel; the end keeps the length', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const form = await newTask(page, 'Созвон с куратором');
  await form.getByRole('button', { name: 'Указать время' }).click();
  const hours = form.getByRole('spinbutton', { name: /часы/i }).or(form.getByRole('slider', { name: /часы/i })).first();
  await hours.focus();
  for (let i = 0; i < 24 && !(await form.getByRole('radio', { name: 'Начало 21:' }).count()); i++) await page.keyboard.press('ArrowUp');
  const start = await form.getByRole('radio', { name: /^Начало 21:/ }).textContent();
  const [h, m] = start.match(/\d\d:\d\d/)[0].split(':');
  assert.equal(h, '21');
  await form.getByRole('radio', { name: `Конец 22:${m}` }).waitFor();
  await form.getByRole('button', { name: 'Добавить', exact: true }).click();
  const row = today.getByRole('listitem').filter({ hasText: 'Созвон с куратором' });
  assert.equal(await row.locator('.n-time').textContent(), `21:${m}22:${m}`);
}));
