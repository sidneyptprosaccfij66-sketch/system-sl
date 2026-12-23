// The screens before the app: connecting, sign-in, no connection, and the icon of the site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.mjs';

/** Firebase without Google: nobody is signed in; pressing the button is remembered in `window.asked`. */
const FAKE = {
  'firebase-app': 'export const initializeApp = () => ({});',
  'firebase-auth': `export const getAuth = () => ({}), setPersistence = async () => {}, browserLocalPersistence = 1, signOut = async () => {};
    export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(null), 300); return () => {}; };
    export class GoogleAuthProvider { setCustomParameters() {} }
    export const signInWithPopup = async () => { window.asked = (window.asked ?? 0) + 1; throw new Error('closed'); };`,
  'firebase-firestore': 'export const initializeFirestore = () => ({});',
};
async function open(fn, { online = true, query = '', ...options } = {}) {
  const app = await openApp(options);
  try {
    if (online) await app.page.route(/gstatic\.com\/firebasejs/, (route) => route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: FAKE[route.request().url().match(/([\w-]+)\.js/)[1]] }));
    await app.page.goto(`${app.url}/index.html${query}`);
    await fn(app.page, app.url);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
}

for (const width of [320, 390]) test(`sign-in at ${width}px: the sign keeps its place while the text changes; the button asks Google`, () => open(async (page) => {
  await page.getByText('Подключаюсь…').waitFor();
  const before = await page.locator('.mark').boundingBox();
  await page.getByRole('heading', { name: 'The System' }).waitFor();
  assert.deepEqual(await page.locator('.mark').boundingBox(), before);
  await page.getByRole('button', { name: 'Войти через Google' }).click();
  await page.waitForFunction(() => window.asked === 1);
  await page.getByRole('button', { name: 'Войти через Google' }).waitFor(); // closed window: can try again
}, { viewport: { width, height: 844 } }));

for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) {
  test(`sign-in fits ${width}×${height}: the sign does not touch the text, the button is in reach`, () => open(async (page) => {
    const button = page.getByRole('button', { name: 'Войти через Google' });
    await button.scrollIntoViewIfNeeded();
    const [mark, title, b] = [await page.locator('.mark').boundingBox(), await page.getByRole('heading').boundingBox(), await button.boundingBox()];
    assert.ok(mark.height > 90 && mark.y + mark.height <= title.y, JSON.stringify({ mark, title }));
    assert.ok(b.height >= 44 && b.y + b.height <= height);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }, { viewport: { width, height } }));
}

test('no connection says so and offers to try again', () => open(async (page) => {
  await page.getByRole('heading', { name: 'Нет связи' }).waitFor();
  await page.getByRole('button', { name: 'Повторить' }).waitFor();
}, { online: false }));

test('lite graphics: no picture behind the sign-in', () => open(async (page) => {
  await page.getByRole('heading', { name: 'The System' }).waitFor();
  assert.equal(await page.locator('.n-backdrop').count(), 0);
}, { query: '?lite=1' }));

test('every icon exists and has the size it declares; the iPhone one is not transparent', () => open(async (page, url) => {
  const size = (src) => page.evaluate(async (u) => {
    const image = new Image(); image.src = u; await image.decode();
    const c = document.createElement('canvas'); c.width = c.height = image.naturalWidth;
    const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0);
    return [image.naturalWidth, image.naturalHeight, ctx.getImageData(0, 0, 1, 1).data[3]];
  }, src);
  const { icons } = await (await page.request.get(`${url}/manifest.webmanifest`)).json();
  for (const icon of icons) assert.deepEqual((await size(`${url}/${icon.src}`)).slice(0, 2), icon.sizes.split('x').map(Number));
  assert.deepEqual(await size(await page.locator('link[rel=apple-touch-icon]').evaluate((el) => el.href)), [180, 180, 255]);
}));

test('demo with the sign-in screen: the button opens the demo and never asks Google', () => open(async (page) => {
  const google = [];
  page.on('request', (r) => { if (/google|gstatic|firebase/.test(new URL(r.url()).hostname)) google.push(r.url()); });
  await page.getByRole('heading', { name: 'The System' }).waitFor();
  assert.equal(await page.getByRole('navigation', { name: 'Разделы' }).count(), 0);
  await page.getByRole('button', { name: 'Войти через Google' }).click();
  await page.getByRole('heading', { name: 'Привет, Никита' }).waitFor();
  await page.reload(); // every visit begins with the sign-in screen
  await page.getByRole('button', { name: 'Войти через Google' }).waitFor();
  assert.deepEqual(google, []);
}, { query: '?demo=1&gate=1&now=2026-12-06T09:45:00Z' }));
