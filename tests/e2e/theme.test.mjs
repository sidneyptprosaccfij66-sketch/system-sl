// Liquid Glass theme: tokens, fonts, focus ring; the HOLO 2 layer is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp } from './app-helpers.mjs';

test('fonts and tokens', () => withApp('', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  const r = await page.evaluate(async () => {
    await document.fonts.load('600 20px Unbounded');
    return {
      family: getComputedStyle(document.body).fontFamily,
      unbounded: document.fonts.check('600 20px Unbounded'),
      accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    };
  });
  assert.match(r.family, /Onest/);
  assert.equal(r.unbounded, true);
  assert.equal(r.accent.toUpperCase(), '#38BDF8');
}));

test('no holo layer', () => withApp('', async ({ page }) => {
  const r = await page.evaluate(() => ({
    holo: document.documentElement.classList.contains('holo2'),
    frame: document.querySelector('.frame-side'),
  }));
  assert.equal(r.holo, false);
  assert.equal(r.frame, null);
}));

test('focus ring', () => withApp('', async ({ page }) => {
  let style = '';
  for (let i = 0; i < 12 && !style; i++) {
    await page.keyboard.press('Tab');
    style = await page.evaluate(() => {
      const el = document.activeElement;
      return el && el.tagName === 'BUTTON' ? getComputedStyle(el).outlineStyle : '';
    });
  }
  assert.equal(style, 'solid');
}));
