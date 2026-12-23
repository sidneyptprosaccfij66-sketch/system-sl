import { openApp } from './helpers.mjs';
import assert from 'node:assert/strict';

export const NOON = '2026-11-03T09:00:00Z'; // 12:00 MSK
const KEYS = { 'Статус': 'status', 'Сегодня': 'today', 'Задания': 'tasks', 'Отчёты': 'reports', 'Навыки': 'skills' };

/** Opens the built app in demo mode with fixed clock (`&now=…` in `query` overrides it); `fn` gets { page, url }. */
export async function withApp(query, fn, options = {}) {
  const app = await openApp(options);
  try {
    const now = /(^|&)now=/.test(query) ? '' : `&now=${NOON}`;
    await app.page.goto(`${app.url}/index.html?demo=1${now}${query}`);
    await app.page.locator('[data-app-ready]').waitFor({ timeout: 8000 });
    await fn(app);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
}

export const menu = (page) => page.getByRole('navigation', { name: 'Разделы' });
/** Presses a menu button and returns the opened page. */
export async function nav(page, name) {
  await menu(page).getByRole('button', { name, exact: true }).click();
  const screen = page.locator(`[data-section="${KEYS[name]}"]`);
  await screen.waitFor();
  return screen;
}
/** Opens «Ещё» (Bank, Journal, Settings) with the profile button. */
export async function openMore(page) {
  await page.getByRole('link', { name: 'Профиль' }).click();
  const more = page.locator('[data-section="more"]');
  await more.waitFor();
  return more;
}
/** Opens the form of a new task or quest and fills in its name. */
export async function newTask(page, title, kind = 'Задание') {
  await page.getByRole('button', { name: 'Новое задание' }).click();
  const form = page.getByRole('dialog');
  if (kind !== 'Задание') await form.getByRole('radio', { name: kind, exact: true }).click();
  await form.getByLabel('Название').fill(title);
  return form;
}
export const waitWindow = (page, title) => page.locator('[role=status]', { hasText: title }).first().waitFor({ timeout: 10000 });
/** Shows game events that are hard to earn in a test. */
export const pushEvents = (page, ...events) => page.evaluate((list) => window.demoEvents.push(list), events);

const STORE = 'system-demo-state';
export const saved = (page) => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), STORE);
/** Changes the saved demo state and opens the app again with it. */
export async function editSaved(page, change, query) {
  if (!(await page.evaluate((key) => sessionStorage.getItem(key), STORE))) {
    await (await nav(page, 'Сегодня')).getByRole('checkbox', { name: '20 страниц книги' }).click(); // any change makes the demo save itself
    await page.waitForFunction((key) => sessionStorage.getItem(key), STORE);
  }
  await page.evaluate(([key, code]) => {
    const s = JSON.parse(sessionStorage.getItem(key));
    new Function('s', code)(s);
    sessionStorage.setItem(key, JSON.stringify(s));
  }, [STORE, change]);
  if (query) await page.goto(page.url().replace(/now=[^&#]+/, `now=${query}`));
  await page.reload();
  await page.locator('[data-app-ready]').waitFor();
}
