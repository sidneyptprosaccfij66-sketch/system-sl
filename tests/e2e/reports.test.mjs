import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, saved, editSaved } from './app-helpers.mjs';

const DEC6 = '&now=2026-12-06T09:00:00Z'; // 12:00 MSK, the demo has evening reports for 2–5 December
const selected = (sec) => sec.getByRole('tab', { selected: true }).textContent();
const tab = (sec, name) => sec.getByRole('tab', { name }).click();

test('reports open on the week of the last report; its days lead to the reports', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  assert.deepEqual(await sec.getByRole('tablist', { name: 'Период' }).getByRole('tab').allTextContents(), ['День', 'Неделя', 'Месяц', 'Год']);
  for (const h of await sec.getByRole('tab').evaluateAll((all) => all.map((el) => el.offsetHeight))) assert.ok(h >= 44);
  assert.equal(await selected(sec), 'Неделя');
  await sec.getByText('30 ноя — 6 дек, неделя 1').waitFor();
  assert.equal(await sec.locator('.n-bars button').count(), 7);
  await sec.getByRole('button', { name: /Четверг, 3 декабря/ }).click();
  assert.equal(await selected(sec), 'День');
  await sec.getByText('Итог дня 3').waitFor();
}));

test('month map and year: marks, empty days, the way to a day', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  await tab(sec, 'Год');
  await sec.getByRole('button', { name: 'Декабрь, в среднем 3,5 из 10' }).waitFor();
  assert.equal(await sec.getByRole('button', { name: /отчётов нет/ }).count(), 11);
  await sec.getByRole('button', { name: /^Декабрь/ }).click();
  assert.equal(await selected(sec), 'Месяц');
  assert.equal(await sec.locator('.n-month button').count(), 31);
  assert.equal(await sec.getByRole('button', { name: /, итог \d+ из 10/ }).count(), 4);
  await sec.getByText('когда наберётся').waitFor();
  await sec.getByRole('button', { name: '3 декабря, итог 4 из 10' }).click();
  assert.equal(await selected(sec), 'День');
  await sec.getByText('Итог дня 3').waitFor();
  await tab(sec, 'Месяц');
  await sec.getByRole('button', { name: 'Предыдущий период' }).click();
  await sec.getByText('Ноябрь 2026').waitFor();
  assert.equal(await sec.locator('.n-month button').count(), 30);
}));

test('the day shows its marks and texts; a day without a report says so', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  await tab(sec, 'День');
  await sec.getByText('Итог дня 5').waitFor();
  assert.equal(await sec.locator('.n-marks > div').count(), 6);
  await sec.getByText('Лаба готова').waitFor();
  await sec.getByRole('heading', { name: 'Ответ Системы' }).waitFor();
  await sec.getByRole('button', { name: 'Следующий период' }).click();
  await sec.getByRole('heading', { name: 'Отчёта нет' }).waitFor();
  await sec.getByRole('heading', { name: 'Квесты дня' }).waitFor();
  assert.ok(await sec.getByRole('button', { name: 'Следующий период' }).isDisabled());
}));

test('an unreadable report stands out in the month and shows its raw text', () => withApp(DEC6, async ({ page }) => {
  await editSaved(page, `s.reports['2026-12-01'] = { n: 1, date: '2026-12-01', day: '2026-12-01', scores: {}, sourceEventId: 'bad', parseError: 'обрезанный JSON', raw: 'SYSTEM:report v1\\n{"n": 1, "date": "2026-12-0' };`);
  const sec = await nav(page, 'Отчёты');
  await tab(sec, 'Месяц');
  await sec.getByRole('button', { name: '1 декабря, отчёт не прочитан' }).click();
  await sec.getByRole('heading', { name: 'Не удалось прочитать отчёт' }).waitFor();
  await sec.getByText('"date": "2026-12-0').waitFor();
}));

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const addPhoto = (strip) => strip.locator('input[type=file]').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: PNG });

test('a photo added to a day opens on a tap and can be deleted there', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  await tab(sec, 'День');
  await sec.getByRole('button', { name: 'Следующий период' }).click();
  const strip = sec.getByRole('region', { name: 'Фото дня' });
  await strip.getByText('Фото пока нет').waitFor();
  await addPhoto(strip);
  await strip.getByRole('button', { name: 'Фото, 6 декабря' }).click();
  const sheet = page.getByRole('dialog', { name: '6 декабря' });
  assert.match(await sheet.getByRole('img').getAttribute('src'), /^data:image\/jpeg;base64,/);
  const box = await sheet.boundingBox();
  assert.ok(box.y + box.height <= 845 && box.width === 390, 'the sheet belongs to the screen, not to the card');
  await sheet.getByRole('button', { name: 'Удалить фото' }).click();
  await strip.getByText('Фото пока нет').waitFor();
}));

test('several photos are added at once; a file that is not a picture does not stop the rest', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  await tab(sec, 'День');
  await sec.getByRole('button', { name: 'Следующий период' }).click();
  const strip = sec.getByRole('region', { name: 'Фото дня' });
  const png = (name) => ({ name, mimeType: 'image/png', buffer: PNG });
  await strip.locator('input[type=file]').setInputFiles([png('1.png'), { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('no') }, png('2.png'), png('3.png')]);
  await strip.getByRole('alert').getByText('Не удалось добавить фото: 1 из 4').waitFor();
  await strip.getByText('Добавить фото', { exact: true }).waitFor();
  assert.equal(Object.values((await saved(page)).photos).filter((p) => p.day === '2026-12-06').length, 3);
  assert.equal(await strip.locator('[data-orbit-item]').count(), 3);
}));

const places = (strip) => strip.locator('[data-orbit-item]').evaluateAll((all) => all.map((el) => el.style.transform).join());

/** The smallest gap between photos (below zero they overlap) and the size of the front one. */
const spacing = (strip) => strip.locator('.orbit-item-inner').evaluateAll((all) => {
  const r = all.map((el) => el.getBoundingClientRect());
  return { front: Math.max(...r.map((a) => a.width)), gap: Math.min(...r.flatMap((a, i) => r.slice(i + 1).map((b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom)))) };
});

test('photos are larger and closer in a week, smaller and further apart in a month', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  const at = async (title) => {
    const strip = sec.getByRole('region', { name: title });
    await strip.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1600);
    return spacing(strip);
  };
  const week = await at('Фото недели');
  await tab(sec, 'Месяц');
  const month = await at('Фото месяца');
  assert.ok(week.gap > -4 && month.gap > 8, JSON.stringify({ week, month }));
  assert.ok(week.front > month.front + 6, JSON.stringify({ week, month }));
}));

test('photos of the week travel around an orbit; a finger spins it, a tap opens the photo', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  const strip = sec.getByRole('region', { name: 'Фото недели' });
  await strip.scrollIntoViewIfNeeded();
  assert.equal(await strip.locator('[data-orbit-item]').count(), 6);
  await page.waitForTimeout(1600);
  const before = await places(strip);
  await page.waitForTimeout(300);
  assert.notEqual(await places(strip), before);
  await strip.locator('[data-orbit-item="2"]').press('Enter');
  await page.getByRole('dialog', { name: '3 декабря' }).getByRole('button', { name: 'Удалить фото' }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-orbit-item]').length === 5);
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(400);
  const away = await places(strip);
  await page.waitForTimeout(300);
  assert.equal(await places(strip), away, 'stands still while off the screen');
}));

for (const [name, query, options] of [['lite graphics', '&lite=1', {}], ['reduced motion', '', { reducedMotion: 'reduce' }]]) {
  test(`${name}: the photos stand still`, () => withApp(DEC6 + query, async ({ page }) => {
    const sec = await nav(page, 'Отчёты');
    const strip = sec.getByRole('region', { name: 'Фото недели' });
    await strip.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1800);
    const before = await places(strip);
    await page.waitForTimeout(300);
    assert.equal(await places(strip), before);
  }, options));
}

test('a real finger spins the orbit and does not open a photo; a vertical swipe scrolls the page', () => withApp(DEC6, async ({ page }) => {
  const sec = await nav(page, 'Отчёты');
  const strip = sec.getByRole('region', { name: 'Фото недели' });
  await strip.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(1600);
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (x, y, dx, dy) => {
    const send = (type, i) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * i, y: y + dy * i }] });
    await send('touchStart', 0);
    for (let i = 1; i <= 10; i++) { await send('touchMove', i / 10); await page.waitForTimeout(16); }
    const dragged = await strip.locator('[data-dragging]').count();
    await send('touchEnd');
    return dragged;
  };
  const r = await strip.locator('.orbit-container').boundingBox();
  assert.equal(await swipe(r.x + 70, r.y + r.height * 0.75, 180, 0), 1, 'the finger still holds the orbit at the end');
  assert.equal(await page.getByRole('dialog').count(), 0);
  const top = await page.evaluate(() => scrollY);
  await swipe(r.x + 150, r.y + 40, 0, 150);
  await page.waitForFunction((y) => scrollY < y - 50, top);
}, { hasTouch: true }));

test('a sleep mark without hours: the mark is shown, the row with times is not', () => withApp(DEC6, async ({ page }) => {
  await editSaved(page, "s.reports['2026-12-05'].sleep = { bed: '?', wake: '?', hours: null, score: 7 };");
  const sec = await nav(page, 'Отчёты');
  await tab(sec, 'День');
  const mark = sec.locator('.n-marks > div', { hasText: 'Сон' });
  await mark.waitFor();
  assert.match(await mark.innerText(), /7/);
  assert.equal(await sec.getByText('Сон ?').count(), 0);
}));
