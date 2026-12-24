// Guides («Памятки»): what to do, in short steps. A step gives no points, but a finished guide ticks off
// the tasks of today and the habits of the same name, and those give their usual points.
import { GameError, chain, emptyChanges, emptyOutcome, todayKey, type Ctx, type GameState, type Outcome } from './state';
import { PHOTO_MAX_CHARS, NotFoundError, completeTask, uncompleteTask } from './actions';
import { activeHabits, toggleHabit } from './daily';
import { addDays, weekdayOf } from './time';
import type { DayKey, Guide, GuidePart, GuidePhoto, GuideStep, Habit, Task } from './types';

/** What the form holds: steps as text, one per line. */
export interface PartDraft { id?: string; name: string; days: number[]; text: string; note: string; info?: boolean }
export interface GuideDraft { title: string; /** Separated by commas. */ words: string; parts: PartDraft[] }

const get = (s: GameState, id: string): Guide => { const g = s.guides[id]; if (!g) throw new NotFoundError('Памятка'); return g; };
const put = (g: Guide): Outcome => { const c = emptyChanges(); c.put.guides = [g]; return { changes: c, events: [] }; };
const stepsOf = (g: Guide) => g.parts.flatMap((p) => p.steps);

/** «1. Приседания — 4 × 10» → a step with an amount. Steps of `old` keep their ids: first by the same words, then by place. */
export function parseSteps(text: string, old: GuideStep[], newId: () => string): GuideStep[] {
  const lines = text.split('\n').map((x) => x.trim().replace(/^(?:\d+[.)]|[-–—•*])\s+/, '')).filter(Boolean).map((line) => {
    const m = /^(.*\S)\s+[-–—]\s+(\S.*)$/.exec(line);
    return m ? { text: m[1], amount: m[2] } : { text: line };
  });
  const free = new Map(old.map((x) => [x.id, x]));
  const take = (x?: GuideStep) => { if (x) free.delete(x.id); return x?.id; };
  const same = lines.map((l) => take([...free.values()].find((x) => x.text === l.text)));
  // An edited line stands where the old one stood: between the same neighbours, and nothing was added there.
  const ids = same.map((id, i) => id ?? (lines.length === old.length ? take(free.get(old[i].id)) : undefined));
  return lines.map((l, i) => ({ id: ids[i] ?? newId(), ...l }));
}
export const stepsText = (steps: GuideStep[]): string => steps.map((x) => (x.amount ? `${x.text} — ${x.amount}` : x.text)).join('\n');

export function saveGuide(s: GameState, ctx: Ctx, id: string | null, draft: GuideDraft): Outcome {
  const title = draft.title.trim();
  if (!title) throw new GameError('EMPTY_TITLE', 'Напиши название памятки');
  const was = id ? get(s, id) : undefined;
  const parts: GuidePart[] = draft.parts.filter((p) => p.name.trim() || p.text.trim()).map((p) => {
    const part: GuidePart = { id: p.id ?? ctx.newId(), name: p.name.trim(), days: [...p.days].sort(), steps: parseSteps(p.text, was?.parts.find((x) => x.id === p.id)?.steps ?? [], ctx.newId) };
    if (p.note.trim()) part.note = p.note.trim();
    if (p.info) part.info = true;
    return part;
  });
  const words = draft.words.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
  const order = was?.order ?? Object.values(s.guides).reduce((m, g) => Math.max(m, g.order), -1) + 1;
  const next: Guide = { ...was, id: was?.id ?? ctx.newId(), title, words, parts, order };
  const o = put(next);
  const left = new Set(stepsOf(next).map((x) => x.id));
  const orphans = Object.values(s.guidePhotos).filter((p) => p.guideId === next.id && p.id !== next.id && !left.has(p.stepId));
  if (orphans.length) o.changes.remove.guidePhotos = orphans.map((p) => p.id);
  return o;
}

/** Claude's guide deleted here must not return with the next sync. */
function dismiss(s: GameState, eventId: string, gone: boolean) {
  const cal = s.profile.settings.calendar, rest = (cal.dismissed ?? []).filter((x) => x !== eventId);
  return { ...s.profile, settings: { ...s.profile.settings, calendar: { ...cal, dismissed: gone ? [...rest, eventId] : rest } } };
}
export function deleteGuide(s: GameState, _ctx: Ctx, id: string): Outcome {
  const g = get(s, id);
  const c = emptyChanges();
  if (g.sourceEventId) c.profile = dismiss(s, g.sourceEventId, true);
  c.remove.guides = [id];
  c.remove.guidePhotos = Object.values(s.guidePhotos).filter((p) => p.guideId === id).map((p) => p.id);
  return { changes: c, events: [] };
}
export function restoreGuide(s: GameState, _ctx: Ctx, was: Guide, photos: GuidePhoto[]): Outcome {
  const o = put(was);
  if (was.sourceEventId) o.changes.profile = dismiss(s, was.sourceEventId, false);
  o.changes.put.guidePhotos = photos;
  return o;
}

/** Steps marked on `day`; the next day begins with a clean list. */
export const doneSteps = (g: Guide, day: DayKey): Set<string> => new Set(g.done?.day === day ? g.done.steps : []);
const isOn = (p: GuidePart, day: DayKey) => !p.info && (!p.days.length || p.days.includes(weekdayOf(day)));
/** Everything for today is marked, or a whole part of another weekday (a training moved to today). */
export function isFinished(g: Guide, day: DayKey): boolean {
  const done = doneSteps(g, day), parts = g.parts.filter((p) => p.steps.length && !p.info);
  const ready = (p: GuidePart) => p.steps.every((x) => done.has(x.id));
  const today = parts.filter((p) => isOn(p, day));
  return (today.length > 0 && today.every(ready)) || parts.some((p) => !isOn(p, day) && ready(p));
}

export function toggleStep(s: GameState, ctx: Ctx, id: string, stepId: string, day: DayKey): Outcome {
  const g = get(s, id), done = doneSteps(g, day);
  if (!done.delete(stepId)) done.add(stepId);
  const next: Guide = { ...g, done: { ...(g.done?.day === day && g.done), day, steps: [...done] } };
  const was = isFinished(g, day), is = isFinished(next, day);
  if (is && !was) return finish(s, ctx, next, day);
  return was && !is ? reopen(s, ctx, next, day) : put(next);
}

/** Saves the finished guide and ticks off everything linked to it that is still open. */
function finish(s: GameState, ctx: Ctx, next: Guide, day: DayKey): Outcome {
  const { tasks, habits } = linkedTo(s, next, day);
  const open = { tasks: tasks.filter((t) => t.status === 'open').map((t) => t.id), habits: habits.filter((h) => !s.days[day]?.habitsDone.includes(h.id)).map((h) => h.id) };
  return chain(s, () => put({ ...next, done: { ...next.done!, closed: open } }), ...open.tasks.map((t) => (st: GameState) => completeTask(st, ctx, t)), ...open.habits.map((h) => (st: GameState) => toggleHabit(st, ctx, h, day)));
}
/** Saves the guide that is not finished any more and takes back only what it had ticked, if that is still ticked. */
function reopen(s: GameState, ctx: Ctx, next: Guide, day: DayKey): Outcome {
  const { closed = { tasks: [], habits: [] }, ...done } = next.done!;
  return chain(s, () => put({ ...next, done }), ...closed.tasks.filter((t) => s.tasks[t]?.status === 'done').map((t) => (st: GameState) => uncompleteTask(st, ctx, t)),
    ...closed.habits.filter((h) => s.habits[h] && s.days[day]?.habitsDone.includes(h)).map((h) => (st: GameState) => toggleHabit(st, ctx, h, day)));
}

/** The other direction: something with the name of the guide was ticked (or unticked) in the plan. Things linked by a word are only a piece of it. */
function follow(s: GameState, ctx: Ctx, item: { id: string; title: string }, ticked: boolean, day: DayKey): Outcome {
  const g = guideFor(s, item.title);
  if (!g || !named(g, plain(item.title))) return emptyOutcome();
  const done = doneSteps(g, day), auto = g.done?.day === day ? g.done.auto : undefined;
  if (!ticked) {
    if (auto?.by !== item.id) return emptyOutcome(); // the steps were marked by hand
    const { auto: _a, ...rest } = g.done!;
    return reopen(s, ctx, { ...g, done: { ...rest, steps: rest.steps.filter((x) => !auto.steps.includes(x)) } }, day);
  }
  const on = g.parts.filter((p) => isOn(p, day)), next = partToday(g, day)?.part;
  const missing = (on.length ? on : next && !next.info ? [next] : []).flatMap((p) => p.steps).map((x) => x.id).filter((x) => !done.has(x));
  if (!missing.length || isFinished(g, day)) return emptyOutcome();
  return finish(s, ctx, { ...g, done: { day, steps: [...done, ...missing], auto: { by: item.id, steps: missing } } }, day);
}
/** Ticks or unticks a task of the plan together with its guide. */
export function tickTask(s: GameState, ctx: Ctx, id: string): Outcome {
  const t = s.tasks[id], day = todayKey(s, ctx.now);
  if (!t) throw new NotFoundError('Задание');
  const ticked = t.status !== 'done';
  return chain(s, (st) => (ticked ? completeTask(st, ctx, id) : uncompleteTask(st, ctx, id)), (st) => (t.kind === 'task' && t.dueDay === day ? follow(st, ctx, t, ticked, day) : emptyOutcome()));
}
export function tickHabit(s: GameState, ctx: Ctx, id: string, day: DayKey): Outcome {
  const ticked = !s.days[day]?.habitsDone.includes(id);
  return chain(s, (st) => toggleHabit(st, ctx, id, day), (st) => follow(st, ctx, s.habits[id], ticked, day));
}

/** The part to open: the first of today that is not finished; on a free day the nearest one ahead. */
export function partToday(g: Guide, day: DayKey): { part: GuidePart; inDays: number } | undefined {
  const done = doneSteps(g, day);
  for (let inDays = 0; inDays < 7; inDays++) {
    const parts = g.parts.filter((p) => isOn(p, addDays(day, inDays)));
    if (parts.length) return { part: (inDays === 0 && parts.find((p) => p.steps.some((x) => !done.has(x.id)))) || parts[0], inDays };
  }
  return g.parts.length ? { part: g.parts[0], inDays: 0 } : undefined;
}

const plain = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The name of the guide with any ending: «Тренировка» is also «тренировки». */
const named = (g: Guide, name: string) => {
  const words = plain(g.title).split(' ').filter(Boolean).map((w) => `${w.length > 3 ? w.replace(/[аеёиоуыэюяйь]$/, '') : w}\\p{L}{0,2}`);
  return words.length > 0 && new RegExp(`(^| )${words.join(' ')}(?= |$)`, 'u').test(name);
};
/** The guide of a task or a habit: it has the name of the guide, or a word that begins with one of its `words`. */
export function guideFor(s: GameState, title: string): Guide | undefined {
  const name = plain(title), all = sortedGuides(s);
  return all.find((g) => named(g, name)) ?? all.find((g) => g.words.some((w) => plain(w) && ` ${name}`.includes(` ${plain(w)}`)));
}
/** What the finished guide ticks off: tasks of today and habits. Quests and counted habits (water) have steps of their own. */
export function linkedTo(s: GameState, g: Guide, day: DayKey): { tasks: Task[]; habits: Habit[] } {
  const mine = (x: { title: string }) => guideFor(s, x.title)?.id === g.id;
  return {
    tasks: Object.values(s.tasks).filter((t) => t.kind === 'task' && t.dueDay === day && (t.status === 'open' || t.status === 'done') && mine(t)),
    habits: activeHabits(s).filter((h) => (h.target ?? 1) <= 1 && mine(h)),
  };
}
export const sortedGuides = (s: GameState): Guide[] => Object.values(s.guides).sort((a, b) => a.order - b.order);

const putPhoto = (guideId: string, stepId: string, data: string): Outcome => { const c = emptyChanges(); c.put.guidePhotos = [{ id: stepId, guideId, stepId, data }]; return { changes: c, events: [] }; };
function checkPhoto(data: string) {
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(data)) throw new GameError('PHOTO_BAD', 'Это не похоже на фото');
  if (data.length > PHOTO_MAX_CHARS) throw new GameError('PHOTO_TOO_BIG', 'Фото слишком большое, выбери другое');
}
/** One photo per step, stored under the id of the step. */
export function setStepPhoto(s: GameState, _ctx: Ctx, guideId: string, stepId: string, data: string): Outcome {
  if (!stepsOf(get(s, guideId)).some((x) => x.id === stepId)) throw new NotFoundError('Шаг');
  checkPhoto(data);
  return putPhoto(guideId, stepId, data);
}
/** The cover is stored under the id of the guide. */
export function setCover(s: GameState, _ctx: Ctx, guideId: string, data: string): Outcome {
  get(s, guideId);
  checkPhoto(data);
  return putPhoto(guideId, guideId, data);
}
/** A copy: the cover stays when the step goes away. */
export function coverFromStep(s: GameState, _ctx: Ctx, guideId: string, stepId: string): Outcome {
  get(s, guideId);
  const photo = s.guidePhotos[stepId];
  if (!photo) throw new NotFoundError('Фото');
  return putPhoto(guideId, guideId, photo.data);
}
/** Of a step, or the cover (then `id` is the id of the guide). */
export function removeGuidePhoto(_s: GameState, _ctx: Ctx, id: string): Outcome {
  const c = emptyChanges();
  c.remove.guidePhotos = [id];
  return { changes: c, events: [] };
}
/** Stands for the whole guide in lists: the chosen photo, else the first one of its steps. */
export const coverOf = (s: GameState, g: Guide): GuidePhoto | undefined => s.guidePhotos[g.id] ?? stepsOf(g).map((x) => s.guidePhotos[x.id]).find(Boolean);
