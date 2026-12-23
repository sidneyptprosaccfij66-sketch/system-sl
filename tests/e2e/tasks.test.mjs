import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, newTask, saved, waitWindow } from './app-helpers.mjs';

test('main quest with steps: progress and completion', () => withApp('', async ({ page }) => {
  const tasks = await nav(page, 'Задания');
  const d = await newTask(page, 'Пробежать 10 км', 'Квест');
  await d.getByRole('radio', { name: 'Сюжетный' }).click();
  await d.getByLabel('Условие победы').fill('10 км без остановки');
  for (const step of ['Купить кроссовки', 'Пробежать 5 км']) {
    await d.getByLabel('Новый шаг').fill(step);
    await d.getByRole('button', { name: 'Добавить шаг' }).click();
  }
  await d.getByRole('button', { name: 'Добавить', exact: true }).click();
  await tasks.getByRole('tab', { name: 'Квесты' }).click();
  const quest = tasks.getByRole('listitem').filter({ hasText: 'Пробежать 10 км' }).first();
  await quest.getByText('0 из 2').waitFor();
  await quest.getByRole('button', { name: /Пробежать 10 км/ }).click();
  await quest.getByText('10 км без остановки').waitFor();
  await quest.getByRole('checkbox', { name: 'Купить кроссовки' }).click();
  await quest.getByText('1 из 2').waitFor();
  assert.equal(await quest.getByRole('button', { name: 'Завершить квест' }).count(), 0);
  await quest.getByRole('checkbox', { name: 'Пробежать 5 км' }).click();
  await quest.getByRole('button', { name: 'Завершить квест' }).click();
  await waitWindow(page, 'QUEST COMPLETED');
}));

test('a fourth main quest is refused', () => withApp('', async ({ page }) => {
  await nav(page, 'Задания');
  for (const t of ['Цель 2', 'Цель 3', 'Цель 4']) {
    const d = await newTask(page, t, 'Квест');
    await d.getByRole('radio', { name: 'Сюжетный' }).click();
    await d.getByRole('button', { name: 'Добавить', exact: true }).click();
    if (t !== 'Цель 4') await d.waitFor({ state: 'detached' });
  }
  await waitWindow(page, 'Не больше 3 сюжетных квестов');
}));

test('the date and time are locked after 12:00 on the due day', () => withApp('&now=2026-11-03T09:30:00Z', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  await today.getByRole('button', { name: 'Открыть: Разобрать стол и вынести мусор' }).click();
  const d = page.getByRole('dialog');
  await d.getByText('после 12:00 в день дедлайна перенос закрыт').waitFor();
  assert.equal(await d.getByRole('button', { name: 'Перенести на завтра' }).count(), 0);
  assert.equal(await d.getByRole('radio', { name: 'Завтра' }).count(), 0);
}));

test('a deleted task can be brought back exactly as it was', () => withApp('', async ({ page }) => {
  const tasks = await nav(page, 'Задания');
  await tasks.getByRole('button', { name: 'Открыть: Обновить портфолио' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Удалить', exact: true }).click();
  await waitWindow(page, 'Удалено');
  assert.equal(Object.values((await saved(page)).tasks).some((t) => t.title === 'Обновить портфолио'), false);
  await page.getByRole('button', { name: 'Вернуть' }).click();
  await tasks.getByRole('button', { name: 'Открыть: Обновить портфолио' }).waitFor();
  await page.reload();
  await tasks.getByRole('button', { name: 'Открыть: Обновить портфолио' }).waitFor();
}));

test('«Все» is the default tab: quests, dated and undated tasks; today is only a link', () => withApp('', async ({ page }) => {
  const tasks = await nav(page, 'Задания');
  assert.equal(await tasks.getByRole('tab', { name: 'Все' }).getAttribute('aria-selected'), 'true');
  await tasks.getByText('Сдать сессию без долгов').waitFor();
  await tasks.getByRole('button', { name: 'Открыть: Обновить портфолио' }).waitFor();
  await tasks.getByRole('button', { name: 'Открыть: Записаться к стоматологу' }).waitFor();
  assert.equal(await tasks.getByText('Позвонить родителям').count(), 0);
  await tasks.getByRole('tab', { name: 'Без даты' }).click();
  await tasks.getByText('Сдать сессию без долгов').waitFor({ state: 'detached' });
  await tasks.getByRole('tab', { name: 'Все' }).click();
  await tasks.getByRole('link', { name: /На сегодня/ }).click();
  await page.locator('[data-section="today"]').waitFor();
}));

test('a ticked task moves to «Готово»', () => withApp('', async ({ page }) => {
  const tasks = await nav(page, 'Задания');
  await tasks.getByRole('checkbox', { name: 'Записаться к стоматологу' }).click();
  await tasks.getByRole('checkbox', { name: 'Записаться к стоматологу' }).waitFor({ state: 'detached' });
  await tasks.getByRole('tab', { name: 'Готово' }).click();
  await tasks.getByRole('checkbox', { name: 'Записаться к стоматологу', checked: true }).waitFor();
}));
