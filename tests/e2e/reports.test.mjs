import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav } from './app-helpers.mjs';

const DEC6 = '&now=2026-12-06T09:00:00Z'; // 12:00 MSK, the demo has evening reports for 2–5 December

const selectedTab = (sec) => sec.getByRole('tab', { selected: true }).textContent();

test('reports: 44 px period tabs, arrow keys switch them, month map of December', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  const tabs = sec.getByRole('tablist', { name: 'Период' }).getByRole('tab');
  assert.deepEqual(await tabs.allTextContents(), ['День', 'Неделя', 'Месяц', 'Год']);
  for (const h of await tabs.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) assert.equal(Math.round(h), 44);
  assert.equal(await selectedTab(sec), 'Месяц');

  const map = sec.getByRole('tabpanel').getByRole('img');
  assert.match(await map.getAttribute('aria-label'), /итог дня 4, 4, 3, 3/);
  const cells = sec.locator('.rp-cell[data-day]');
  assert.equal(await cells.count(), 31);
  assert.deepEqual(await sec.locator('.rp-cell[data-total]').evaluateAll((els) => els.map((el) => el.dataset.day)),
    ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);

  await sec.getByRole('tab', { name: 'Месяц' }).focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await selectedTab(sec), 'Неделя');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Неделя');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.equal(await selectedTab(sec), 'Год');

  const tiles = sec.locator('.rp-month');
  assert.equal(await tiles.count(), 12);
  assert.equal(await sec.locator('.rp-month', { hasText: '—' }).count(), 11);
  assert.match(await sec.locator('.rp-month').last().textContent(), /Дек.*3,5/);

  await sec.getByRole('tab', { name: 'Месяц' }).click();
  await sec.getByRole('button', { name: 'Предыдущий период' }).click();
  assert.equal(await cells.count(), 30);
  assert.equal(await sec.locator('.rp-cell[data-total]').count(), 0);
  await sec.getByText('Ноябрь, итог дня').waitFor();
}));

test('reports: the day shows seven scores and the win; a day without a report says so', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  await sec.getByRole('tab', { name: 'День' }).click();
  const panel = sec.getByRole('tabpanel');
  await panel.getByText('День 5, 5 декабря').waitFor();
  assert.equal(await panel.locator('.rp-score').count(), 7);
  await panel.getByText('Победа дня: Лаба готова').waitFor();
  assert.match(await panel.getByRole('img').getAttribute('aria-label'), /итог 3 из 10/);

  await sec.getByRole('button', { name: 'Следующий период' }).click();
  await panel.getByText('Отчёта за этот день нет').waitFor();
  await panel.getByRole('link', { name: 'Открыть задачи дня' }).waitFor();
  await sec.getByRole('button', { name: 'Предыдущий период' }).click();
  await sec.getByRole('button', { name: 'Предыдущий период' }).click();
  await panel.getByText('День 4, 4 декабря').waitFor();

  await sec.getByRole('tab', { name: 'Неделя' }).click();
  const bars = panel.getByRole('img');
  assert.match(await bars.getAttribute('aria-label'), /2 декабря 4, 3 декабря 4, 4 декабря 3, 5 декабря 3/);
  assert.equal(await panel.locator('.rp-bar').count(), 7);
}));

test('reports: tapping a day in the month map opens that day', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  await sec.locator('.rp-cell[data-day="2026-12-03"]').click();
  assert.equal(await selectedTab(sec), 'День');
  await sec.getByRole('tabpanel').getByText('День 3, 3 декабря').waitFor();
}));

test('reports: an unreadable record shows «Не удалось прочитать» and the raw text', () => withApp(DEC6, async ({ page }) => {
  // make the demo persist its state, then add a broken record for 1 December and reload
  await (await nav(page, 'Сегодня')).getByRole('checkbox').first().click();
  await page.waitForFunction(() => sessionStorage.getItem('system-demo-state'));
  await page.evaluate(() => {
    const s = JSON.parse(sessionStorage.getItem('system-demo-state'));
    s.reports['2026-12-01'] = { n: 1, date: '2026-12-01', day: '2026-12-01', scores: {}, sourceEventId: 'bad', parseError: 'обрезанный JSON', raw: 'SYSTEM:report v1\n{"n": 1, "date": "2026-12-0' };
    sessionStorage.setItem('system-demo-state', JSON.stringify(s));
  });
  await page.reload();
  await page.locator('[data-app-ready]').waitFor();
  const sec = await nav(page, 'Отчёты');
  await sec.locator('.rp-cell[data-day="2026-12-01"]').click();
  const panel = sec.getByRole('tabpanel');
  await panel.getByText('Не удалось прочитать').first().waitFor();
  await panel.getByText('"date": "2026-12-0').waitFor();
}));

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('reports: a photo added in the week folder shows as a thumbnail and can be deleted', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  await sec.getByRole('button', { name: /^Фото/ }).click();
  assert.equal(await selectedTab(sec), 'Неделя');
  const strip = sec.getByRole('region', { name: 'Фото недели' });
  await strip.getByText('Фото пока нет').waitFor();
  await strip.locator('input[type=file]').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: PNG });
  const thumb = strip.getByRole('img', { name: /Фото, 6 декабря/ });
  await thumb.waitFor();
  assert.match(await thumb.getAttribute('src'), /^data:image\/jpeg;base64,/);
  await sec.getByRole('button', { name: /^Фото/ }).getByText('1 фото').waitFor();

  await sec.getByRole('tab', { name: 'День' }).click(); // the photo belongs to today: it shows on the day too
  await sec.getByRole('button', { name: 'Следующий период' }).click();
  await sec.getByRole('region', { name: 'Фото дня' }).getByRole('img').waitFor();

  await sec.getByRole('tab', { name: 'Неделя' }).click();
  await strip.getByRole('button', { name: /Удалить фото/ }).click();
  await strip.getByText('Фото пока нет').waitFor();
  assert.equal(await strip.getByRole('img').count(), 0);
}));