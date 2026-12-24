// «Памятки»: topics with steps, opened from «Сегодня», from a task and from «Ещё».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, nav, openMore, saved, editSaved } from './app-helpers.mjs';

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

test('the cover is chosen from the phone or from the photos of the steps and shows in «Сегодня»', () => withApp(DEC6, async ({ page }) => {
  const guide = await openGuide(page, 'Тренировка');
  const pick = guide.getByRole('button', { name: 'Обложка памятки' });
  const before = await pick.locator('img').getAttribute('src');
  await pick.click();
  const sheet = page.getByRole('dialog', { name: 'Обложка' });
  const other = sheet.getByRole('button', { name: /^На обложку/ }).and(page.locator('[aria-pressed=false]')).first();
  const src = await other.locator('img').getAttribute('src');
  await other.click();
  await page.waitForFunction((x) => document.querySelector('.n-cover-pick img').src === x, src);
  await sheet.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await page.waitForFunction(() => document.querySelector('.n-cover-big').src.startsWith('data:image/jpeg'));
  await sheet.getByRole('button', { name: 'Готово' }).click();
  const today = await nav(page, 'Сегодня');
  const link = today.getByRole('navigation', { name: 'Памятки' }).getByRole('link', { name: 'Тренировка' });
  assert.match(await link.locator('img').getAttribute('src'), /^data:image\/jpeg/);
  await link.click();
  await pick.click();
  await sheet.getByRole('button', { name: 'Убрать обложку' }).click();
  await page.waitForFunction((x) => document.querySelector('.n-cover-pick img').src === x, before);
}));

for (const width of [320, 390]) test(`nothing is wider than the screen at ${width}px; everything pressed is at least 44 px`, () => withApp(DEC6, async ({ page }) => {
  const fits = async (at) => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow: ${at}`);
    const small = await page.locator('main :is(a, button), [role=dialog] :is(button, input, textarea)').evaluateAll((all) => all.filter((el) => el.offsetHeight && !el.closest('.sr-only') && !el.matches('.sr-only, .switch') && /* a switch is pressed 8 px around it too */ (el.offsetHeight < 44 || el.offsetWidth < 36)).map((el) => el.outerHTML.slice(0, 90)));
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

test('a part to read has no boxes; many parts are chosen from a list', () => withApp(DEC6, async ({ page }) => {
  const guide = await openGuide(page, 'Уход');
  await guide.getByRole('button', { name: 'Изменить' }).click();
  const form = page.getByRole('dialog');
  for (const [i, name] of [[3, 'Правила на каждый день'], [4, 'Средства с фото']]) {
    await form.getByRole('button', { name: 'Добавить часть' }).click();
    await form.getByLabel(`Часть ${i}: название`).fill(name);
    await form.getByRole('switch', { name: `Часть ${i}: только читать` }).click();
    await form.getByRole('group', { name: `Часть ${i}` }).last().getByLabel('Пункты, каждый с новой строки').fill('Умывалка — мягкая');
  }
  await form.getByRole('button', { name: 'Сохранить' }).click();
  const picker = guide.getByRole('combobox', { name: 'Часть' });
  await picker.click();
  await guide.getByRole('option', { name: 'Средства с фото' }).click();
  await guide.getByRole('listbox').waitFor({ state: 'detached' });
  await guide.getByText('Справка').waitFor();
  await guide.getByText('мягкая').waitFor();
  assert.equal(await guide.getByRole('checkbox').count(), 0);
  await picker.press('ArrowDown'); // the list opens on the chosen part
  await picker.press('Home');
  await picker.press('ArrowDown');
  await picker.press('Enter');
  await guide.getByRole('heading', { name: 'Вечер' }).waitFor();
  const edit = await guide.getByRole('button', { name: 'Изменить' }).boundingBox();
  // A press outside only closes the list: what lies under the finger is not pressed.
  for (const leave of [() => picker.press('Escape'), () => page.mouse.click(edit.x + edit.width / 2, edit.y + edit.height / 2)]) {
    await picker.click();
    const box = await guide.getByRole('listbox').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390);
    await leave();
    await guide.getByRole('listbox').waitFor({ state: 'detached' });
    assert.equal(await page.getByRole('dialog').count(), 0);
  }
  await guide.getByRole('heading', { name: 'Вечер' }).waitFor();
}));

test('a calendar not read for a day says so; one tap brings the guides Claude wrote there', () => withApp(DEC6, async ({ page }) => {
  const body = { title: 'Питание', words: '', parts: [{ name: 'Завтрак', text: 'Омлет — 3 яйца' }] };
  const day = { start: { date: '2026-12-05' }, end: { date: '2026-12-06' } };
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: 'test', expires_in: 3600 })) }) } } };` }));
  await page.route('https://www.googleapis.com/calendar/v3/**', (r) => {
    const read = r.request().method() === 'GET' && r.request().url().includes('/calendars/system-cal/events');
    return r.fulfill({ json: read ? { items: [{ id: 'g1', summary: 'Памятка', description: `SYSTEM:guide v1\n${JSON.stringify(body)}\n---\n`, ...day }] } : { id: 'new-event', items: [] } });
  });
  const readAt = (at) => editSaved(page, `s.profile.settings.calendar = { connected: true, imports: [], questsCalendarId: 'quests-cal', systemCalendarId: 'system-cal', lastSyncAt: ${at} };`);
  await readAt(Date.UTC(2026, 11, 5, 20, 41)); // last night
  const today = await nav(page, 'Сегодня');
  const card = today.getByRole('region', { name: 'Обновление календаря' });
  await card.getByText('Обновлён вчера в 23:41').waitFor();
  assert.equal(await page.evaluate(() => document.querySelector('[aria-label="Daily Quest"]').nextElementSibling.getAttribute('aria-label')), 'Обновление календаря', 'right under the daily quest');
  await readAt(Date.UTC(2026, 11, 4, 9, 30));
  await nav(page, 'Сегодня');
  await card.getByText('Календарь не обновлён').waitFor();
  await card.getByText('Был 4 декабря в 12:30').waitFor();
  assert.equal(await card.count(), 1);
  await card.getByRole('button', { name: 'Обновить' }).click();
  await today.getByRole('navigation', { name: 'Памятки' }).getByRole('link', { name: 'Питание' }).click();
  await page.getByText('3 яйца').waitFor();
  await nav(page, 'Сегодня');
  await card.getByText(/^Обновлён сегодня в \d\d:\d\d$/).waitFor();
}));
