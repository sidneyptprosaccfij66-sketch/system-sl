import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverFromStep, coverOf, deleteGuide, doneSteps, guideFor, parseSteps, partToday, removeGuidePhoto, restoreGuide, saveGuide, setCover, setStepPhoto, stepsText, tickHabit, tickTask, toggleStep, type GuideDraft } from '../../src/game/guides';
import { completeTask, createHabit, createTask } from '../../src/game/actions';
import { applyChanges, type GameState, type Outcome } from '../../src/game/state';
import { makeCtx, makeState } from './fixtures';

const run = (s: GameState, o: Outcome) => applyChanges(s, o.changes);
const JPEG = 'data:image/jpeg;base64,AAAA';
const draft = (over: Partial<GuideDraft> = {}): GuideDraft => ({ title: 'Уход', words: '', parts: [{ name: 'Утро', days: [], text: 'Умыться\nКрем — 1 горошина', note: '' }], ...over });
const one = (over?: Partial<GuideDraft>) => { const ctx = makeCtx(); const s = run(makeState(), saveGuide(makeState(), ctx, null, draft(over))); return { s, ctx, g: Object.values(s.guides)[0] }; };

test('a pasted list becomes steps: marks of the list go away, the amount is after the last dash', () => {
  let n = 0;
  const steps = parseSteps('1. Разминка — 5 мин\n\n• Приседания - 4 × 10\n- Тяга в наклоне\n3) Жим лёжа – узкий хват — 3 × 8\nКрем-гель', [], () => `n${++n}`);
  assert.deepEqual(steps.map((x) => [x.text, x.amount]), [['Разминка', '5 мин'], ['Приседания', '4 × 10'], ['Тяга в наклоне', undefined], ['Жим лёжа – узкий хват', '3 × 8'], ['Крем-гель', undefined]]);
  assert.deepEqual(parseSteps(stepsText(steps), steps, () => 'new'), steps);
});

test('an edited, moved or inserted step keeps its identity, so its photo stays with it', () => {
  const old = [{ id: 'a', text: 'Умыться' }, { id: 'b', text: 'Крем' }, { id: 'c', text: 'Маска' }];
  const ids = (text: string) => { let n = 0; return parseSteps(text, old, () => `new${++n}`).map((x) => x.id); };
  assert.deepEqual(ids('Маска\nУмыться\nКрем'), ['c', 'a', 'b']);
  assert.deepEqual(ids('Умыться\nТоник\nКрем\nМаска'), ['a', 'new1', 'b', 'c']);
  assert.deepEqual(ids('Умыться\nКрем с SPF\nМаска'), ['a', 'b', 'c']);
});

test('the part of today opens by itself; on a free day it is the next one', () => {
  const { g } = one({ parts: [{ name: 'Ноги', days: [1], text: 'а', note: '' }, { name: 'Грудь', days: [3, 5], text: 'б', note: '' }] });
  assert.deepEqual([partToday(g, '2026-12-07')!.part.name, partToday(g, '2026-12-07')!.inDays], ['Ноги', 0]);
  assert.deepEqual([partToday(g, '2026-12-08')!.part.name, partToday(g, '2026-12-08')!.inDays], ['Грудь', 1]);
  assert.deepEqual([partToday(g, '2026-12-12')!.part.name, partToday(g, '2026-12-12')!.inDays], ['Ноги', 2]);
});

test('marks live for one day; when the morning is done the evening opens', () => {
  const day = '2026-12-07';
  const { s, ctx, g } = one({ parts: [{ name: 'Утро', days: [], text: 'Умыться', note: '' }, { name: 'Вечер', days: [], text: 'Крем', note: '' }] });
  const step = g.parts[0].steps[0].id;
  const marked = run(s, toggleStep(s, ctx, g.id, step, day));
  const m = marked.guides[g.id];
  assert.deepEqual([...doneSteps(m, day)], [step]);
  assert.equal(partToday(m, day)!.part.name, 'Вечер');
  assert.equal(doneSteps(m, '2026-12-08').size, 0);
  assert.equal(partToday(m, '2026-12-08')!.part.name, 'Утро');
  assert.equal(doneSteps(run(marked, toggleStep(marked, ctx, g.id, step, day)).guides[g.id], day).size, 0);
  assert.deepEqual(marked.profile.totals, s.profile.totals);
  assert.deepEqual(marked.ledger, {});
});

test('a guide is found for a task by its words', () => {
  const { s, g } = one({ title: 'Тренировки', words: 'трениров, Зал ,, ' });
  assert.deepEqual(g.words, ['трениров', 'зал']);
  assert.equal(guideFor(s, 'Тренировка: ноги')?.id, g.id);
  assert.equal(guideFor(s, 'Пойти в ЗАЛ')?.id, g.id);
  assert.equal(guideFor(s, 'Показал лабу'), undefined); // a word begins with it
  const byName = one({ title: 'Тренировка' }).s; // its own name works without any words, whatever the ending
  for (const t of ['Тренировка: ноги', 'Вечерняя тренировка', 'Две тренировки']) assert.ok(guideFor(byName, t), t);
  for (const t of ['Тренировочный костюм', 'Лаба']) assert.equal(guideFor(byName, t), undefined, t);
});

test('photos of a step: one per step; they leave with the step or the guide and come back with an undo', () => {
  const { s, ctx, g } = one();
  const [a, b] = g.parts[0].steps;
  let st = run(s, setStepPhoto(s, ctx, g.id, a.id, JPEG));
  st = run(st, setStepPhoto(st, ctx, g.id, a.id, JPEG + 'BB'));
  st = run(st, setStepPhoto(st, ctx, g.id, b.id, JPEG));
  assert.deepEqual(Object.values(st.guidePhotos).map((p) => [p.stepId, p.data]), [[a.id, JPEG + 'BB'], [b.id, JPEG]]);
  assert.throws(() => setStepPhoto(st, ctx, g.id, a.id, 'hello'), (e: { code?: string }) => e.code === 'PHOTO_BAD');
  const less = run(st, saveGuide(st, ctx, g.id, draft({ parts: [{ id: g.parts[0].id, name: 'Утро', days: [], text: 'Умыться', note: '' }] })));
  assert.deepEqual(Object.values(less.guidePhotos).map((p) => p.stepId), [a.id]);
  const gone = run(st, deleteGuide(st, ctx, g.id));
  assert.deepEqual([gone.guides, gone.guidePhotos], [{}, {}]);
  assert.deepEqual(run(gone, restoreGuide(gone, ctx, st.guides[g.id], Object.values(st.guidePhotos))).guidePhotos, st.guidePhotos);
  assert.deepEqual(run(st, removeGuidePhoto(st, ctx, a.id)).guidePhotos, { [b.id]: st.guidePhotos[b.id] });
});

test('a guide needs a name; empty parts are dropped; a new one goes last', () => {
  const { s, ctx } = one();
  assert.throws(() => saveGuide(s, ctx, null, draft({ title: ' ' })), (e: { code?: string }) => e.code === 'EMPTY_TITLE');
  const st = run(s, saveGuide(s, ctx, null, draft({ title: 'Еда', parts: [{ name: '', days: [], text: 'Завтрак', note: '' }, { name: ' ', days: [2], text: ' \n', note: '' }] })));
  const g = Object.values(st.guides).find((x) => x.title === 'Еда')!;
  assert.deepEqual([g.order, g.parts.length, g.parts[0].name], [1, 1, '']);
});

/** Monday 7 December: a training guide, its task, its habit («50 отжиманий» by a word) and things it must not touch. */
function monday() {
  const day = '2026-12-07', ctx = makeCtx(Date.UTC(2026, 11, 7, 9));
  let s = makeState();
  const add = (o: Outcome) => { s = run(s, o); };
  const task = (title: string, dueDay: string) => { const o = createTask(s, ctx, { kind: 'task', title, stat: 'STR', rank: 'B', dueDay }); add(o); return o.changes.put.tasks![0].id; };
  const habit = (title: string, target?: number) => { const o = createHabit(s, ctx, { title, stat: 'STR', target }); add(o); return o.changes.put.habits![0].id; };
  add(saveGuide(s, ctx, null, { title: 'Тренировка', words: 'отжиман', parts: [{ name: 'Ноги', days: [1], text: 'Присед\nВыпады', note: '' }, { name: 'Грудь', days: [3], text: 'Жим', note: '' }] }));
  const ids = { training: task('Тренировка: ноги', day), tomorrow: task('Тренировка', '2026-12-08'), lab: task('Лаба', day), pushups: habit('50 отжиманий'), water: habit('Тренировка воды', 6), book: habit('Книга') };
  const g = Object.values(s.guides)[0];
  const toggle = (st: GameState, name: string) => run(st, toggleStep(st, ctx, g.id, g.parts.flatMap((p) => p.steps).find((x) => x.text === name)!.id, day));
  const look = (st: GameState) => ({ done: Object.values(st.tasks).filter((t) => t.status === 'done').map((t) => t.id), habits: st.days[day]?.habitsDone ?? [], xp: st.profile.totals.xp });
  return { s, ctx, day, ids, toggle, look };
}

test('the last step ticks off the task of today and the habit of the same name, once and with their points', () => {
  const { s, ids, toggle, look } = monday();
  const half = toggle(s, 'Присед');
  assert.deepEqual(look(half), { done: [], habits: [], xp: 0 });
  const all = toggle(half, 'Выпады');
  assert.deepEqual([look(all).done, look(all).habits], [[ids.training], [ids.pushups]]);
  assert.equal(look(all).xp, 50 + 20);
});

test('a step unticked by mistake takes back only what the guide itself had ticked', () => {
  const { s, ctx, ids, toggle, look } = monday();
  const all = toggle(toggle(s, 'Присед'), 'Выпады');
  assert.deepEqual(look(toggle(all, 'Выпады')), { done: [], habits: [], xp: 0 });
  assert.deepEqual(look(toggle(toggle(all, 'Выпады'), 'Выпады')), look(all));
  const byHand = run(s, completeTask(s, ctx, ids.training));
  const after = toggle(toggle(toggle(byHand, 'Присед'), 'Выпады'), 'Выпады');
  assert.deepEqual([look(after).done, look(after).habits], [[ids.training], []]);
});

test('the training of another day done today counts too; morning and evening count only together', () => {
  const { s, ids, toggle, look } = monday();
  assert.deepEqual(look(toggle(s, 'Жим')).done, [ids.training]);
  const day = '2026-12-07', ctx = makeCtx(Date.UTC(2026, 11, 7, 9));
  let st = run(makeState(), saveGuide(makeState(), ctx, null, draft({ parts: [{ name: 'Утро', days: [], text: 'Умыться', note: '' }, { name: 'Вечер', days: [], text: 'Крем', note: '' }] })));
  st = run(st, createHabit(st, ctx, { title: 'Уход', stat: 'VIT' }));
  const g = Object.values(st.guides)[0], [morning, evening] = g.parts.map((p) => p.steps[0].id);
  st = run(st, toggleStep(st, ctx, g.id, morning, day));
  assert.equal(st.days[day]?.habitsDone.length ?? 0, 0);
  st = run(st, toggleStep(st, ctx, g.id, evening, day));
  assert.equal(st.days[day].habitsDone.length, 1);
});

const marked = (s: GameState, day: string) => [...doneSteps(Object.values(s.guides)[0], day)].length;

test('the task ticked in the plan marks the steps of today and the linked habit; unticked, it takes them back', () => {
  const { s, ctx, day, ids, toggle, look } = monday();
  const half = toggle(s, 'Присед'); // marked by hand: stays whatever happens to the task
  const all = run(half, tickTask(half, ctx, ids.training));
  assert.equal(marked(all, day), 2);
  assert.deepEqual([look(all).done, look(all).habits, look(all).xp], [[ids.training], [ids.pushups], 70]);
  const back = run(all, tickTask(all, ctx, ids.training));
  assert.equal(marked(back, day), 1);
  assert.deepEqual(look(back), { done: [], habits: [], xp: 0 });
});

test('a habit linked by a word is only a piece of the guide: it does not mark the steps; one of the same name does', () => {
  const { s, ctx, day, ids, look } = monday();
  assert.equal(marked(run(s, tickHabit(s, ctx, ids.pushups, day)), day), 0);
  assert.equal(marked(run(s, tickTask(s, ctx, ids.lab)), day), 0);
  const o = createHabit(s, ctx, { title: 'Тренировка', stat: 'STR' }), id = o.changes.put.habits![0].id;
  const st = run(s, o), all = run(st, tickHabit(st, ctx, id, day));
  assert.equal(marked(all, day), 2);
  assert.deepEqual([look(all).done, [...look(all).habits].sort()], [[ids.training], [id, ids.pushups].sort()]);
  assert.deepEqual(look(run(all, tickHabit(all, ctx, id, day))), { done: [], habits: [], xp: 0 });
});

test('steps marked by hand stay when the task is unticked in the plan', () => {
  const { s, ctx, day, ids, toggle, look } = monday();
  const all = toggle(toggle(s, 'Присед'), 'Выпады');
  const off = run(all, tickTask(all, ctx, ids.training));
  assert.deepEqual([marked(off, day), look(off).done, look(off).habits], [2, [], [ids.pushups]]);
});

test('a part to read has no marks: it never opens by itself and does not hold the guide back', () => {
  const day = '2026-12-07', ctx = makeCtx(Date.UTC(2026, 11, 7, 9));
  let s = run(makeState(), saveGuide(makeState(), ctx, null, draft({ parts: [{ name: 'Правила', days: [], text: 'Не тереть лицо', note: '', info: true }, { name: 'Утро', days: [], text: 'Умыться', note: '' }] })));
  s = run(s, createHabit(s, ctx, { title: 'Уход', stat: 'VIT' }));
  const g = Object.values(s.guides)[0], [rules, morning] = g.parts;
  assert.deepEqual([rules.info, morning.info], [true, undefined]);
  assert.equal(partToday(g, day)!.part.name, 'Утро');
  const all = run(s, toggleStep(s, ctx, g.id, morning.steps[0].id, day));
  assert.equal(all.days[day].habitsDone.length, 1);
  const byHabit = run(s, tickHabit(s, ctx, Object.keys(s.habits)[0], day));
  assert.deepEqual([...doneSteps(byHabit.guides[g.id], day)], [morning.steps[0].id]);
  const onlyRules = one({ parts: [{ name: 'Правила', days: [], text: 'а', note: '', info: true }] });
  assert.equal(partToday(onlyRules.g, day)!.part.name, 'Правила');
});

test('the cover is chosen: a photo of its own or of a step; without one the first photo of the steps stands for the guide', () => {
  const { s, ctx, g } = one();
  const [a, b] = g.parts[0].steps;
  let st = run(s, setStepPhoto(s, ctx, g.id, a.id, JPEG));
  st = run(st, setStepPhoto(st, ctx, g.id, b.id, JPEG + 'BB'));
  const cover = (x: GameState) => coverOf(x, x.guides[g.id])?.data;
  assert.equal(cover(st), JPEG);
  const ofStep = run(st, coverFromStep(st, ctx, g.id, b.id));
  assert.equal(cover(ofStep), JPEG + 'BB');
  const own = run(ofStep, setCover(ofStep, ctx, g.id, JPEG + 'CC'));
  assert.equal(cover(own), JPEG + 'CC');
  assert.equal(Object.keys(own.guidePhotos).length, 3);
  assert.throws(() => setCover(st, ctx, g.id, 'hello'), (e: { code?: string }) => e.code === 'PHOTO_BAD');
  assert.throws(() => coverFromStep(s, ctx, g.id, a.id), (e: { code?: string }) => e.code === 'NOT_FOUND');
  const less = run(own, saveGuide(own, ctx, g.id, draft({ parts: [{ id: g.parts[0].id, name: 'Утро', days: [], text: 'Умыться', note: '' }] })));
  assert.equal(cover(less), JPEG + 'CC', 'an edit of the steps keeps the cover');
  assert.equal(cover(run(own, removeGuidePhoto(own, ctx, g.id))), JPEG);
  assert.deepEqual(run(own, deleteGuide(own, ctx, g.id)).guidePhotos, {});
});
