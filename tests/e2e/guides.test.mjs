// «Памятки»: topics with steps, opened from «Сегодня», from a task and from «Ещё».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, openMore, saved } from './app-helpers.mjs';

const DEC6 = '&now=2026-12-06T09:45:00Z';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const openGuide = async (page, name) => {
  const today = await nav(page, 'Сегодня');
  await today.getByRole('navigation', { name: 'Памятки' }).getByRole('link', { name }).click();
  await page.getByRole('heading', { level: 1, name }).waitFor();
  return page.locator('[data-section="guide"]');
};

test('a training task leads to the exercises of today; marks give no points; the way back is «Сегодня»', () => withApp(DEC6, async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  await today.getByRole('link', { name: 'Памятка: Тренировка' }).first().click();
  const guide = page.locator('[data-section="guide"]');
  await guide.getByRole('heading', { name: 'Ноги и спина' }).waitFor();
  await guide.getByText('4 × 10').waitFor();
  await guide.getByRole('checkbox', { name: 'Приседания' }).click();
  await guide.getByText('1 из 6').waitFor();
  const s = await saved(page);
  assert.ok(Object.values(s.ledger).every((e) => e.kind === 'habit'), 'steps give no points');
  await guide.getByRole('link', { name: 'Назад' }).click();
  await page.locator('[data-section="today"]').getByText('Ноги и спина, 1 из 6').waitFor();
}));

test('parts switch by hand; finishing a part does not swap the list under the finger', () => withApp(DEC6, async ({ page }) => {
  const guide = await openGuide(page, 'Уход');
  for (const box of await guide.getByRole('checkbox').all()) await box.click();
  await guide.getByText('4 из 4').waitFor();
  await guide.getByRole('heading', { name: 'Утро' }).waitFor();
  await guide.getByRole('tab', { name: 'Вечер' }).click();
  await guide.getByRole('heading', { name: 'Вечер' }).waitFor();
  await guide.getByText('0 из 4').waitFor();
}));

test('a new guide is made from a pasted list; it can be edited, deleted and returned', () => withApp(DEC6, async ({ page }) => {
  await (await openMore(page)).getByRole('link', { name: /Памятки/ }).click();
  await page.getByRole('button', { name: 'Новая памятка' }).click();
  const form = page.getByRole('dialog');
  assert.ok(await form.getByRole('button', { name: 'Создать' }).isDisabled());
  await form.getByLabel('Название', { exact: true }).fill('Питание');
  await form.getByLabel('Шаги, каждый с новой строки').fill('1. Завтрак — овсянка\n2. Обед');
  await form.getByRole('button', { name: 'Вс', exact: true }).click();
  await form.getByRole('button', { name: 'Создать' }).click();
  await page.getByRole('heading', { name: 'Питание' }).waitFor();
  await page.getByRole('checkbox', { name: 'Завтрак' }).waitFor();
  await page.getByText('овсянка').waitFor();
  await page.getByRole('button', { name: 'Изменить' }).click();
  await form.getByLabel('Шаги, каждый с новой строки').fill('Завтрак — омлет\nОбед\nУжин');
  await form.getByRole('button', { name: 'Сохранить' }).click();
  await page.getByText('0 из 3').waitFor();
  await page.getByRole('button', { name: 'Изменить' }).click();
  await form.getByRole('button', { name: 'Удалить памятку' }).click();
  await page.locator('[data-section="guides"]').waitFor();
  assert.equal(await page.getByRole('link', { name: /Питание/ }).count(), 0);
  await page.getByRole('button', { name: 'Вернуть' }).click();
  await page.getByRole('link', { name: /Питание/ }).waitFor();
}));

test('a step opens close up; a photo can be added there and deleted', () => withApp(DEC6, async ({ page }) => {
  const guide = await openGuide(page, 'Тренировка');
  await guide.getByRole('button', { name: 'Открыть: Разминка' }).click();
  const sheet = page.getByRole('dialog', { name: 'Разминка' });
  assert.equal(await sheet.getByRole('img').count(), 0);
  await sheet.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  assert.match(await sheet.getByRole('img', { name: 'Фото: Разминка' }).getAttribute('src'), /^data:image\/jpeg;base64,/);
  await sheet.getByRole('button', { name: 'Удалить фото' }).click();
  await sheet.getByText('Добавить фото').waitFor();
}));

for (const width of [320, 390]) test(`nothing is wider than the screen at ${width}px; everything pressed is at least 44 px`, () => withApp(DEC6, async ({ page }) => {
  const fits = async (at) => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow: ${at}`);
    const small = await page.locator('main :is(a, button), [role=dialog] :is(button, input, textarea)').evaluateAll((all) => all.filter((el) => el.offsetHeight && !el.closest('.sr-only') && !el.matches('.sr-only') && (el.offsetHeight < 44 || el.offsetWidth < 36)).map((el) => el.outerHTML.slice(0, 90)));
    assert.deepEqual(small, [], at);
  };
  const guide = await openGuide(page, 'Тренировка');
  await fits('guide');
  await guide.getByRole('button', { name: 'Изменить' }).click();
  await fits('form');
  await page.getByRole('dialog').getByRole('button', { name: 'Отмена' }).click();
  await nav(page, 'Сегодня');
  await fits('today');
}, { viewport: { width, height: 844 } }));

test('all steps marked: the task of the plan and the habit of Daily Quest are ticked by themselves', () => withApp(DEC6, async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  await today.getByRole('checkbox', { name: '50 отжиманий' }).click(); // the demo has it done already
  await today.getByRole('checkbox', { name: '50 отжиманий', checked: false }).waitFor();
  const guide = await openGuide(page, 'Тренировка');
  await guide.getByText('Когда отметишь все шаги, отметятся сами').waitFor();
  await guide.getByText('«Тренировка: ноги и спина», «50 отжиманий»').waitFor();
  for (const box of await guide.getByRole('checkbox').all()) await box.click();
  await guide.getByText('Памятка выполнена, отмечено').waitFor();
  await nav(page, 'Сегодня');
  for (const name of ['Тренировка: ноги и спина', '50 отжиманий']) await today.getByRole('checkbox', { name, checked: true }).waitFor();
  assert.equal(await today.getByRole('checkbox', { name: 'Позвонить родителям' }).getAttribute('aria-checked'), 'false');
}));

test('the training ticked in the plan is counted in the guide; unticked, it is not', () => withApp(DEC6, async ({ page }) => {
  const today = await nav(page, 'Сегодня');
  const strip = today.getByRole('navigation', { name: 'Памятки' });
  await today.getByRole('checkbox', { name: 'Тренировка: ноги и спина' }).click();
  await strip.getByText('На сегодня всё').waitFor();
  const guide = await openGuide(page, 'Тренировка');
  await guide.getByText('6 из 6').waitFor();
  await nav(page, 'Сегодня');
  await today.getByRole('checkbox', { name: 'Тренировка: ноги и спина' }).click();
  await strip.getByText('На сегодня всё').waitFor({ state: 'detached' });
}));
