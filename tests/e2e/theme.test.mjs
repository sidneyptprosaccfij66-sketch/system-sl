import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav } from './app-helpers.mjs';

test('light page in Geist, Cyrillic included', () => withApp('', async ({ page }) => {
  const r = await page.evaluate(async () => {
    await document.fonts.load('600 20px Geist', 'Ранг');
    const { fontFamily, backgroundColor } = getComputedStyle(document.body);
    return { fontFamily, backgroundColor, geist: document.fonts.check('600 20px Geist', 'Ранг'), files: performance.getEntriesByType('resource').filter((x) => /woff/.test(x.name)).length };
  });
  assert.match(r.fontFamily, /^Geist/);
  assert.equal(r.geist, true);
  assert.equal(r.files, 1);
  assert.equal(r.backgroundColor, 'rgb(245, 245, 245)');
}));

test('focus is always visible', () => withApp('', async ({ page }) => {
  await nav(page, 'Сегодня');
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    const [tag, style, width] = await page.evaluate(() => { const el = document.activeElement, s = getComputedStyle(el); return [el.tagName, s.outlineStyle, s.outlineWidth]; });
    if (tag !== 'BODY') assert.deepEqual([style, width], ['solid', '2px'], tag);
  }
}));

test('no field is smaller than 16 px: iPhone would zoom the page', () => withApp('', async ({ page }) => {
  await page.evaluate(() => { location.hash = '#/more/settings'; });
  await page.locator('[data-section="more/settings"]').waitFor();
  const small = await page.locator('input, select, textarea').evaluateAll((all) => all.filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16).length);
  assert.equal(small, 0);
}));
