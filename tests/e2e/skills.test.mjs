import { test } from 'node:test';
import { withApp, nav, newTask, waitWindow } from './app-helpers.mjs';

test('locked skill shows its threshold; passing a trial levels up', () => withApp('', async ({ page }) => {
  const skills = await nav(page, 'Навыки');
  await skills.getByText('Откроется при CHA 3').waitFor();
  await skills.getByRole('button', { name: /Подтягивания/ }).click();
  await skills.getByRole('button', { name: 'Испытание пройдено' }).click();
  await skills.getByRole('button', { name: 'Да, прошёл' }).click();
  await waitWindow(page, 'SKILL LEVEL UP');
  await skills.getByRole('button', { name: /Подтягивания.*3\/5/ }).waitFor();
}));

test('custom skill can be created', () => withApp('', async ({ page }) => {
  const skills = await nav(page, 'Навыки');
  await skills.getByRole('button', { name: 'Новый навык' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Название').fill('Жонглирование');
  await d.getByLabel('Испытания, по одному в строке').fill('3 мяча\n4 мяча\n5 мячей');
  await d.getByRole('button', { name: 'Сохранить' }).click();
  await skills.getByRole('button', { name: /Жонглирование.*0\/3/ }).waitFor();
}));

test('a finished task of a skill counts as its practice', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const form = await newTask(page, 'Подтягивания в зале');
  await form.getByText('Навык и заметка').click();
  await form.getByLabel('Навык (практика)').selectOption({ label: 'Подтягивания' });
  await form.getByRole('button', { name: 'Добавить', exact: true }).click();
  await today.getByRole('checkbox', { name: 'Подтягивания в зале' }).click();
  const skills = await nav(page, 'Навыки');
  await skills.getByText('1 занятие, последнее сегодня').waitFor();
}));
