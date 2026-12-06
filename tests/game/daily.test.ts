import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toggleHabit, streakLength, dailyQuestStreak, stepHabitCount } from '../../src/game/daily';
import { createHabit, updateHabit } from '../../src/game/actions';
import { applyChanges, type GameState, type Outcome } from '../../src/game/state';
import { addDays } from '../../src/game/time';
import { makeCtx, makeState, T0 } from './fixtures';

const run = (s: GameState, o: Outcome) => applyChanges(s, o.changes);
const DAY = 86400e3;

function withHabits(n: number) {
  const ctx = makeCtx();
  let s = makeState();
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const o = createHabit(s, ctx, { title: `H${i}`, stat: i === 0 ? 'STR' : 'VIT', points: 2 });
    s = run(s, o); ids.push(o.changes.put.habits![0].id);
  }
  return { s, ctx, ids };
}

test('closing all habits awards +3 DIS and DAILY_QUEST_COMPLETED', () => {
  let { s, ctx, ids } = withHabits(3);
  s = run(s, toggleHabit(s, ctx, ids[0], '2026-11-03'));
  s = run(s, toggleHabit(s, ctx, ids[1], '2026-11-03'));
  const o = toggleHabit(s, ctx, ids[2], '2026-11-03');
  s = run(s, o);
  assert.ok(o.events.some((e) => e.type === 'DAILY_QUEST_COMPLETED'));
  assert.equal(s.profile.totals.stats.DIS, 3);
  assert.equal(s.profile.totals.stats.STR, 2);
  assert.equal(s.profile.totals.stats.VIT, 4);
  // uncheck one → bonus reverted
  s = run(s, toggleHabit(s, ctx, ids[1], '2026-11-03'));
  assert.equal(s.profile.totals.stats.DIS, 0);
  assert.equal(s.profile.totals.stats.VIT, 2);
  assert.equal(s.days['2026-11-03'].bonusLedgerId, undefined);
});

test('7 days in a row → STREAK +5; unchecking day 7 reverts it', () => {
  let { s, ctx, ids } = withHabits(2);
  for (let i = 0; i < 7; i++) {
    const day = addDays('2026-11-03', i);
    ctx.setNow(T0 + i * DAY);
    const o = toggleHabit(s, ctx, ids[0], day);
    s = run(s, o);
    if (i < 6) assert.ok(!o.events.some((e) => e.type === 'STREAK'));
    else assert.deepEqual(o.events.find((e) => e.type === 'STREAK'), { type: 'STREAK', habitTitle: 'H0', days: 7, stat: 'STR', points: 5 });
  }
  assert.equal(s.profile.totals.stats.STR, 7 * 2 + 5);
  s = run(s, toggleHabit(s, ctx, ids[0], '2026-11-09'));
  assert.equal(s.profile.totals.stats.STR, 6 * 2);
});

test('sick day neither breaks nor extends a streak', () => {
  let { s, ctx, ids } = withHabits(1);
  for (let i = 0; i < 6; i++) { ctx.setNow(T0 + i * DAY); s = run(s, toggleHabit(s, ctx, ids[0], addDays('2026-11-03', i))); }
  s = { ...s, days: { ...s.days, '2026-11-09': { day: '2026-11-09', habitsDone: [], sick: true, evaluated: true, habitLedger: {}, streakLedger: {} } } };
  ctx.setNow(T0 + 7 * DAY);
  const o = toggleHabit(s, ctx, ids[0], '2026-11-10');
  s = run(s, o);
  assert.equal(streakLength(s, ids[0], '2026-11-10'), 7);
  assert.ok(o.events.some((e) => e.type === 'STREAK'));
});

test('a future day cannot be checked', () => {
  const { s, ctx, ids } = withHabits(1);
  assert.throws(() => toggleHabit(s, ctx, ids[0], '2026-11-05'));
});

test('inactive habits do not block the daily bonus', () => {
  let { s, ctx, ids } = withHabits(2);
  s = { ...s, habits: { ...s.habits, [ids[1]]: { ...s.habits[ids[1]], active: false } } };
  const o = toggleHabit(s, ctx, ids[0], '2026-11-03');
  assert.ok(o.events.some((e) => e.type === 'DAILY_QUEST_COMPLETED'));
});

// ---- Daily Quest streak (redesign §5 «Серия») ----

/** Closes the whole daily quest on `n` consecutive days starting at 2026-11-03. */
function closeDays(n: number, habits = 2) {
  let { s, ctx, ids } = withHabits(habits);
  for (let i = 0; i < n; i++) {
    ctx.setNow(T0 + i * DAY);
    for (const id of ids) s = run(s, toggleHabit(s, ctx, id, addDays('2026-11-03', i)));
  }
  return { s, ctx, ids };
}

test('dailyQuestStreak counts closed days before today; an open today does not break it', () => {
  const { s } = closeDays(4);
  assert.equal(dailyQuestStreak(s, '2026-11-07'), 4);
});

test('dailyQuestStreak includes today once it is closed', () => {
  const { s } = closeDays(5);
  assert.equal(dailyQuestStreak(s, '2026-11-07'), 5);
});

test('a past day without a closed daily quest resets the streak', () => {
  let { s, ctx, ids } = closeDays(2);
  // 2026-11-05: only one habit of two → not closed
  ctx.setNow(T0 + 2 * DAY);
  s = run(s, toggleHabit(s, ctx, ids[0], '2026-11-05'));
  assert.equal(dailyQuestStreak(s, '2026-11-06'), 0);
});

test('a sick day neither breaks nor extends the daily-quest streak', () => {
  let { s, ctx, ids } = closeDays(2);
  s = { ...s, days: { ...s.days, '2026-11-05': { day: '2026-11-05', habitsDone: [], sick: true, evaluated: true, habitLedger: {}, streakLedger: {} } } };
  ctx.setNow(T0 + 3 * DAY);
  for (const id of ids) s = run(s, toggleHabit(s, ctx, id, '2026-11-06'));
  assert.equal(dailyQuestStreak(s, '2026-11-07'), 3);
});

// ---- Counted habit (water) ----

function withWater() {
  const ctx = makeCtx();
  let s = makeState();
  const o = createHabit(s, ctx, { title: 'Вода', stat: 'VIT', points: 2, target: 6 });
  s = run(s, o);
  return { s, ctx, id: o.changes.put.habits![0].id };
}

test('updateHabit turns a plain habit into a counter and back; the count stays within 1…20', () => {
  const ctx = makeCtx();
  let s = makeState();
  const o = createHabit(s, ctx, { title: 'Вода', stat: 'VIT' });
  s = run(s, o);
  const id = o.changes.put.habits![0].id;
  s = run(s, updateHabit(s, ctx, id, { target: 6 }));
  assert.equal(s.habits[id].target, 6);
  s = run(s, updateHabit(s, ctx, id, { target: 99 }));
  assert.equal(s.habits[id].target, 20);
  s = run(s, updateHabit(s, ctx, id, { target: 2.6 }));
  assert.equal(s.habits[id].target, 3);
  s = run(s, updateHabit(s, ctx, id, { target: 0 }));
  assert.equal(s.habits[id].target, 1); // 1 = a plain tick
});

test('stepHabitCount: the 6th glass closes the habit and awards its points once', () => {
  let { s, ctx, id } = withWater();
  assert.equal(s.habits[id].target, 6);
  for (let i = 1; i <= 5; i++) {
    s = run(s, stepHabitCount(s, ctx, id, '2026-11-03', 1));
    assert.equal(s.days['2026-11-03'].counts?.[id], i);
    assert.ok(!s.days['2026-11-03'].habitsDone.includes(id));
  }
  assert.equal(s.profile.totals.stats.VIT, 0);
  s = run(s, stepHabitCount(s, ctx, id, '2026-11-03', 1));
  assert.equal(s.days['2026-11-03'].counts?.[id], 6);
  assert.ok(s.days['2026-11-03'].habitsDone.includes(id));
  assert.equal(s.profile.totals.stats.VIT, 2);
  // 7th glass: counter stays at the goal, nothing awarded again
  const o = stepHabitCount(s, ctx, id, '2026-11-03', 1);
  s = run(s, o);
  assert.equal(s.days['2026-11-03'].counts?.[id], 6);
  assert.equal(s.profile.totals.stats.VIT, 2);
  assert.equal(Object.values(s.ledger).filter((e) => e.kind === 'habit').length, 1);
});

test('stepHabitCount: "−" after closing unchecks the habit and reverts the award', () => {
  let { s, ctx, id } = withWater();
  for (let i = 0; i < 6; i++) s = run(s, stepHabitCount(s, ctx, id, '2026-11-03', 1));
  s = run(s, stepHabitCount(s, ctx, id, '2026-11-03', -1));
  assert.equal(s.days['2026-11-03'].counts?.[id], 5);
  assert.ok(!s.days['2026-11-03'].habitsDone.includes(id));
  assert.equal(s.profile.totals.stats.VIT, 0);
  assert.ok(Object.values(s.ledger).some((e) => e.kind === 'revert'));
});

test('stepHabitCount never goes below zero', () => {
  let { s, ctx, id } = withWater();
  s = run(s, stepHabitCount(s, ctx, id, '2026-11-03', -1));
  assert.equal(s.days['2026-11-03']?.counts?.[id] ?? 0, 0);
});