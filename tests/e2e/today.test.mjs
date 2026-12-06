import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, waitWindow } from './app-helpers.mjs';

const intPoints = (page) => page.locator('[data-stat="INT"]').getAttribute('data-points').then(Number);

test('quick add suggests the stat; completing awards points; unchecking reverts', () => withApp('', async ({ page }) => {
  const before = await intPoints(page);
  const today = await nav(page, 'Сегодня');
  await today.getByLabel('Новое задание').fill('Лаба по ИСиТ');
  await today.getByRole('button', { name: 'Характеристика: INT' }).waitFor();
  await today.getByRole('radio', { name: 'Сложность C' }).click();
  await today.getByRole('button', { name: 'Добавить', exact: true }).click();
  await today.getByRole('checkbox', { name: 'Лаба по ИСиТ', exact: true }).click();
  await waitWindow(page, 'QUEST COMPLETED');
  await page.waitForFunction((b) => Number(document.querySelector('[data-stat="INT"]').dataset.points) === b + 3, before);
  assert.equal(await intPoints(page), before + 3);
  await today.getByRole('checkbox', { name: 'Лаба по ИСиТ', exact: true }).click();
  assert.equal(await intPoints(page), before);
}));

test('closing every habit completes the daily quest', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  await today.getByRole('checkbox', { name: '20 страниц книги' }).click();
  await today.getByRole('checkbox', { name: 'Без сладкого после 18:00' }).click();
  for (let i = 0; i < 3; i++) await today.getByRole('button', { name: /Добавить стакан/ }).click();
  await waitWindow(page, 'DAILY QUEST COMPLETED');
}));

test('no habits → hint to add them', () => withApp('&fresh=1', async ({ page }) => {
  await page.getByRole('button', { name: 'Принять' }).click();
  const today = await nav(page, 'Сегодня');
  await today.getByText('Добавь привычки в Настройках').waitFor();
}));

test('penalty banner shows on Status and Today', () => withApp('&penalty=1', async ({ page }) => {
  await page.getByText('PENALTY ZONE').first().waitFor();
  await nav(page, 'Сегодня');
  await page.getByText('PENALTY ZONE').first().waitFor();
}));

test('water: «Добавить стакан» is at least 44×44 and counts glasses', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const btn = today.getByRole('button', { name: /Добавить стакан/ });
  const b = await btn.boundingBox();
  assert.ok(b.width >= 44 && b.height >= 44, `button ${b.width}×${b.height}`);
  await today.getByText('3 из 6').waitFor();
  await btn.click();
  await today.getByText('4 из 6').waitFor();
}));

test('a long quest title takes at most two lines and the checkbox keeps its 44 px zone', () => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const title = 'Очень длинное название квеста, '.repeat(5).slice(0, 120);
  await today.getByLabel('Новое задание').fill(title);
  await today.getByLabel('С: часы').selectOption('15');
  await today.getByLabel('С: минуты').selectOption('00');
  await today.getByRole('button', { name: 'Добавить', exact: true }).click();
  const row = today.locator('.quest-row', { hasText: title.slice(0, 30) });
  await row.waitFor();
  const m = await row.evaluate((el) => {
    const t = el.querySelector('.qr-title');
    const cs = getComputedStyle(t);
    const box = el.querySelector('[role=checkbox]').getBoundingClientRect();
    return { h: t.clientHeight, lh: parseFloat(cs.lineHeight), check: box.width, boxLeft: box.left, titleRight: t.getBoundingClientRect().right };
  });
  assert.ok(m.h <= 2 * m.lh + 1, `title ${m.h}px vs line ${m.lh}px`);
  assert.equal(Math.round(m.check), 44);
  assert.ok(m.boxLeft >= m.titleRight, 'the checkbox sits to the right of the title');
}));

// The «now» line in «План дня» stands at the current time: 12:45 MSK is halfway through «Пара» (12:00–13:30).
test('the now line moves with the time inside the running block and does not blink', () => withApp('&now=2026-11-03T09:45:00Z', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const line = today.locator('.now-line');
  await line.waitFor();
  const m = await today.evaluate((sec) => {
    const row = [...sec.querySelectorAll('.quest-row')].find((r) => r.textContent.includes('Пара: Управление данными'));
    const r = row.getBoundingClientRect();
    const l = sec.querySelector('.now-line').getBoundingClientRect();
    return { share: (l.top + l.height / 2 - r.top) / r.height, blink: sec.querySelector('.now-line').getAnimations().filter((a) => a.effect.getTiming().iterations === Infinity).length };
  });
  assert.ok(Math.abs(m.share - 0.5) < 0.06, `line at ${Math.round(m.share * 100)}% of the block`);
  assert.equal(m.blink, 0);
  assert.equal(await line.getAttribute('aria-hidden'), 'true');
}));

test('the XP-for-today counter is announced politely',() => withApp('', async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const chip = today.locator('.xp-today');
  assert.equal(await chip.getAttribute('aria-live'), 'polite');
  assert.match(await chip.textContent(), /\+\d+ XP за день/);
}));