import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, newTask, saved, editSaved, waitWindow } from './app-helpers.mjs';

const intPoints = async (page) => (await saved(page)).profile.totals.stats.INT;
const EVENING = "for (const t of Object.values(s.tasks)) t.createdAt -= 86400e3;"; // planned the day before

test('a new task gets its stat from the name; ticking it gives points, unticking takes them back', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const form = await newTask(page, 'Лаба по матану');
  assert.equal(await form.getByRole('radio', { name: /^INT/ }).getAttribute('aria-checked'), 'true');
  await form.getByRole('radio', { name: 'Сложность C' }).click();
  await form.getByRole('button', { name: 'Добавить', exact: true }).click();
  const box = today.getByRole('checkbox', { name: 'Лаба по матану' });
  await box.waitFor();
  const before = await intPoints(page);
  await box.click();
  await waitWindow(page, 'QUEST COMPLETED');
  assert.equal(await intPoints(page), before + 3);
  await box.click();
  await page.waitForFunction((b) => JSON.parse(sessionStorage.getItem('system-demo-state')).profile.totals.stats.INT === b, before);
}));

test('closing every habit completes the daily quest', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  await today.getByRole('checkbox', { name: '20 страниц книги' }).click();
  await today.getByRole('checkbox', { name: 'Без сладкого после 18:00' }).click();
  for (let i = 0; i < 3; i++) await today.getByRole('button', { name: `Вода: добавить, сейчас ${3 + i} из 6` }).click();
  await waitWindow(page, 'DAILY QUEST COMPLETED');
}));

test('no habits → hint to add them', () => withApp('&fresh=1', async ({ page }) => {
  await page.getByRole('button', { name: 'Принять' }).click();
  const today = await nav(page, 'Сегодня');
  await today.getByText('Добавь привычки в Настройках').waitFor();
}));

test('an overdue task can still be done for its points; nothing in the app speaks of penalties', () => withApp('', async ({ page }) => {
  await editSaved(page, "const t = Object.values(s.tasks).find((x) => x.title === 'Позвонить родителям'); t.dueDay = '2026-11-02'; t.status = 'failed'; s.penalties = { p1: { id: 'p1', status: 'active', restrictions: ['Без YouTube'], reasons: [], activeUntil: 0 } };");
  const today = await nav(page, 'Сегодня');
  const card = today.locator('.is-alert');
  await card.getByText('Просрочено').waitFor();
  const before = (await saved(page)).profile.totals.xp;
  await card.getByRole('checkbox', { name: 'Позвонить родителям' }).click();
  await waitWindow(page, 'QUEST COMPLETED');
  assert.equal((await saved(page)).profile.totals.xp, before + 10);
  for (const hash of ['status', 'today', 'tasks', 'reports', 'skills', 'guides', 'more', 'more/bank', 'more/journal', 'more/settings']) {
    await page.evaluate((h) => { location.hash = '#/' + h; }, hash);
    await page.locator(`[data-section="${hash}"]`).waitFor();
    assert.doesNotMatch(await page.locator('body').innerText(), /штраф|наказани|без youtube/i, hash);
  }
}));

test('water: buttons of 44 px or more, the tank is a slider for the keyboard', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const b = await today.getByRole('button', { name: /Вода: добавить/ }).boundingBox();
  assert.ok(b.width >= 44 && b.height >= 44, `button ${b.width}×${b.height}`);
  const tank = today.getByRole('slider', { name: /Вода/ });
  assert.equal(await tank.getAttribute('aria-valuenow'), '3');
  await tank.press('ArrowUp');
  await today.getByRole('button', { name: 'Вода: добавить, сейчас 4 из 6' }).waitFor();
}));

test('a long name wraps inside its row and the checkbox keeps 44 px', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const title = 'Оченьдлинноеназваниебезпробелов'.repeat(4);
  await (await newTask(page, title)).getByRole('button', { name: 'Добавить', exact: true }).click();
  const box = today.getByRole('checkbox', { name: title });
  await box.waitFor();
  assert.equal(await box.evaluate((el) => el.offsetWidth), 44);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}));

test('the running task is on its own card, with the time left', () => withApp('&now=2026-11-03T09:45:00Z', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const card = today.getByRole('region', { name: 'Сейчас' });
  await card.getByText('Сейчас, до 13:30').waitFor();
  await card.getByText('Осталось 45 мин').waitFor();
  await card.getByRole('checkbox', { name: 'Пара: Управление данными' }).click();
  await today.getByRole('region', { name: 'Далее' }).getByText('Тренировка: ноги и спина').waitFor(); // gives way to the next one
  await today.locator('.n-plan').getByRole('checkbox', { name: 'Пара: Управление данными', checked: true }).waitFor();
}));

test('the morning review: what stays and what is put off survives a reload', () => withApp('&now=2026-11-03T05:30:00Z', async ({ page }) => {
  await editSaved(page, EVENING);
  const today = await nav(page, 'Сегодня');
  const review = today.locator('.n-morning');
  await review.getByText('4 дела, перенести можно до 12:00').waitFor();
  await review.getByRole('button', { name: 'Оставить: Лаба по ИСиТ: отчёт и защита' }).click();
  await today.locator('.n-plan').getByText('Лаба по ИСиТ').or(today.getByRole('region', { name: 'Далее' }).getByText('Лаба по ИСиТ')).first().waitFor();
  await review.getByRole('button', { name: 'Завтра: Позвонить родителям' }).click();
  await waitWindow(page, 'Перенесено на завтра');
  await page.reload();
  await page.locator('[data-app-ready]').waitFor();
  await review.getByText('2 дела').waitFor();
  assert.equal(await review.getByText('Лаба по ИСиТ').count(), 0);
  const call = Object.values((await saved(page)).tasks).find((t) => t.title === 'Позвонить родителям');
  assert.equal(call.dueDay, '2026-11-04');
  await review.getByRole('button', { name: 'Оставить все' }).click();
  await review.waitFor({ state: 'detached' });
  assert.equal((await saved(page)).days['2026-11-03'].reviewed.length, 3);
}));

test('the morning review ends at noon', () => withApp('', async ({ page }) => {
  await editSaved(page, EVENING);
  await nav(page, 'Сегодня');
  assert.equal(await page.locator('.n-morning').count(), 0);
}));

test('a reminder comes ten minutes before a task and leads to Today', () => withApp('&now=2026-11-03T14:50:05Z', async ({ page }) => {
  await waitWindow(page, 'Тренировка: ноги и спина');
  await page.getByRole('button', { name: 'Открыть', exact: true }).click();
  await page.locator('[data-section="today"]').waitFor();
}));

test('the XP of the day is announced politely', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const xp = today.locator('.n-plan [aria-live=polite]');
  assert.match(await xp.textContent(), /\+\d+/);
}));
