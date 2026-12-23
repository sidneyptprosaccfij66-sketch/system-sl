// Status: greeting, level and rank, the week with the streak, six stats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp } from './app-helpers.mjs';

test('greeting, date, level with rank and the way to the next ones', () => withApp('', async ({ page }) => {
  await page.getByRole('heading', { name: 'Привет, Никита' }).waitFor();
  await page.getByText('Вторник, 3 ноября').waitFor();
  const level = page.getByRole('region', { name: 'Уровень 12, ранг D' });
  await level.getByText('ещё 290 до 13').waitFor();
  await level.getByText('До ранга C ещё 8 уровней').waitFor();
}));

test('the week runs Mon–Sun, marks closed days and leads to Today', () => withApp('', async ({ page }) => {
  const week = page.getByRole('region', { name: 'Неделя' });
  await week.getByRole('heading', { name: 'Серия 4 дня' }).waitFor();
  const days = await week.getByRole('listitem').allTextContents();
  assert.deepEqual(days.map((d) => d.slice(0, 2)), ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']);
  assert.match(days[0], /Daily Quest закрыт/);
  assert.match(await week.locator('[aria-current=date]').textContent(), /^Вт3/);
  await week.getByRole('link').click();
  await page.locator('[data-section="today"]').waitFor();
}));

test('six stats with their progress', () => withApp('', async ({ page }) => {
  assert.equal(await page.locator('[data-stat-anchor]').count(), 6);
}));

test('the numbers roll once and then the page stands still', () => withApp('', async ({ page }) => {
  await page.waitForTimeout(2000);
  assert.equal(await page.locator('.n-huge .n-num').textContent(), '12');
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0);
}));

test('reduced motion: the numbers are there at once', () => withApp('', async ({ page }) => {
  assert.equal(await page.locator('.n-huge .n-num').textContent(), '12');
}, { reducedMotion: 'reduce' }));

// iPhone in Safari and on the home screen, common Androids, iPhone SE from the home screen
for (const [width, height] of [[390, 844], [390, 797], [393, 659], [375, 647], [412, 780], [360, 740], [360, 640]]) {
  test(`the whole page fits a ${width}×${height} screen without scrolling`, () => withApp('', async ({ page }) => {
    const at = await page.evaluate(() => ({
      over: document.documentElement.scrollHeight - innerHeight,
      gap: document.querySelector('nav.n-menu').getBoundingClientRect().top - Math.max(...[...document.querySelectorAll('main .card')].map((c) => c.getBoundingClientRect().bottom)),
      cut: [...document.querySelectorAll('main .card')].some((c) => c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1),
    }));
    assert.equal(at.over, 0);
    assert.ok(at.gap >= 6, `the last card ends ${at.gap} px above the menu`);
    assert.equal(at.cut, false);
  }, { viewport: { width, height }, reducedMotion: 'reduce' }));
}
