// Game events: toasts and full-screen scenes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, pushEvents, waitWindow } from './app-helpers.mjs';

const DONE = { type: 'QUEST_COMPLETED', taskId: 't', title: 'Лаба', xp: 30, points: 3, stat: 'INT' };

test('a toast tells about the quest and goes away by itself', () => withApp('', async ({ page }) => {
  await pushEvents(page, DONE);
  await waitWindow(page, 'QUEST COMPLETED');
  await page.locator('.n-toast').waitFor({ state: 'detached', timeout: 6000 });
}));

test('level up waits for «Продолжить», then the new rank is shown', () => withApp('', async ({ page }) => {
  await pushEvents(page, { type: 'LEVEL_UP', from: 19, to: 20 }, { type: 'RANK_UP', from: 'D', to: 'C' });
  const level = page.getByRole('dialog', { name: 'Новый уровень 20' });
  await level.waitFor();
  await page.waitForTimeout(3000);
  const go = level.getByRole('button', { name: 'Продолжить' });
  assert.ok((await go.boundingBox()).height >= 44);
  await go.click();
  const rank = page.getByRole('dialog', { name: 'Новый ранг C' });
  await rank.waitFor();
  await page.keyboard.press('Escape');
  await rank.waitFor({ state: 'detached' });
}));

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`a penalty takes the whole screen (motion: ${reducedMotion})`, () => withApp('&penalty=1', async ({ page }) => {
    await pushEvents(page, { type: 'PENALTY', penaltyId: 'p1' });
    const scene = page.getByRole('dialog', { name: 'Штраф' });
    await scene.getByText('Без YouTube').waitFor();
    await scene.getByRole('button', { name: 'Принято' }).click();
    await scene.waitFor({ state: 'detached' });
  }, { reducedMotion }));
}
