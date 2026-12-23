import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, openMore } from './app-helpers.mjs';

test('idea bank filters by all selected tags; taking an idea creates a side quest', () => withApp('', async ({ page }) => {
  const more = await openMore(page);
  await more.getByRole('link', { name: /Банк/ }).click();
  await page.getByRole('button', { name: 'дом', exact: true }).click();
  await page.getByRole('button', { name: 'вкусное', exact: true }).click();
  const ideas = page.locator('[data-idea]');
  assert.equal(await ideas.count(), 2);
  await ideas.filter({ hasText: 'лимонад' }).getByRole('button', { name: 'Взять' }).click();
  await page.getByRole('link', { name: 'Назад' }).click();
  const tasks = await nav(page, 'Задания');
  await tasks.getByRole('tab', { name: 'Квесты' }).click();
  await tasks.getByText('Сделать домашний лимонад').waitFor();
}));

test('a habit added in settings appears in the daily quest', () => withApp('', async ({ page }) => {
  const more = await openMore(page);
  await more.getByRole('link', { name: /Настройки/ }).click();
  await page.getByLabel('Новая привычка').fill('Планка 2 минуты');
  await page.getByRole('button', { name: 'Добавить привычку' }).click();
  await page.getByRole('link', { name: 'Назад' }).click();
  const today = await nav(page, 'Сегодня');
  await today.getByRole('checkbox', { name: 'Планка 2 минуты' }).waitFor();
}));

test('a habit can count several times a day: new with a count, and an existing one switched to a counter', () => withApp('', async ({ page }) => {
  const more = await openMore(page);
  await more.getByRole('link', { name: /Настройки/ }).click();
  await page.getByLabel('Новая привычка').fill('Вода дома');
  await page.getByLabel('Раз за день', { exact: true }).selectOption('4');
  await page.getByRole('button', { name: 'Добавить привычку' }).click();
  await page.getByLabel('Раз за день: 20 страниц книги').selectOption('3');
  await page.getByRole('link', { name: 'Назад' }).click();
  const today = await nav(page, 'Сегодня');
  await today.getByRole('button', { name: 'Вода дома: добавить, сейчас 0 из 4' }).waitFor();
  await today.getByRole('button', { name: '20 страниц книги: добавить, сейчас 0 из 3' }).waitFor();
  assert.equal(await today.getByRole('checkbox', { name: '20 страниц книги' }).count(), 0);
}));

test('restriction switches persist after reload',() => withApp('', async ({ page }) => {
  const more = await openMore(page);
  await more.getByRole('link', { name: /Настройки/ }).click();
  const sw = page.getByRole('switch', { name: 'Без YouTube' });
  await sw.click();
  assert.equal(await sw.getAttribute('aria-checked'), 'false');
  await page.reload();
  await page.locator('[data-app-ready]').waitFor();
  assert.equal(await page.getByRole('switch', { name: 'Без YouTube' }).getAttribute('aria-checked'), 'false');
}));

test('journal lists a completed task', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const box = today.getByRole('checkbox', { name: 'Разобрать стол и вынести мусор' });
  await box.click();
  await page.waitForFunction((el) => el.getAttribute('aria-checked') === 'true', await box.elementHandle());
  const more = await openMore(page);
  await more.getByRole('link', { name: /Журнал/ }).click();
  await page.getByRole('listitem').filter({ hasText: 'Разобрать стол' }).getByText('+2 DIS').waitFor();
}));
