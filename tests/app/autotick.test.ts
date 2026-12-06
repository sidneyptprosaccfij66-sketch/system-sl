import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../../src/app/engine';
import { createMemoryStore, createMemoryRepo } from '../../src/data/memoryRepo';
import { createHabit } from '../../src/game/actions';

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

test('midnight does not close the day; 18:00 next day (no report) closes it once with the app open', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let now = Date.UTC(2026, 10, 3, 20, 59); // 2026-11-03 23:59 MSK
    const store = createMemoryStore();
    let n = 0;
    const e = createEngine(createMemoryRepo(store), { clock: () => now, rng: () => 0.5, newId: () => `id${++n}` });
    await e.boot('Никита');
    await e.run((s, c) => createHabit(s, c, { title: 'Отжимания', stat: 'STR' }));
    const stop = e.autoTick();
    now = Date.UTC(2026, 10, 3, 21, 0, 2); // 00:00:02 MSK: the evening report may still come
    mock.timers.tick(65_000);
    await settle();
    assert.equal(Object.keys(store.state!.penalties).length, 0);
    assert.equal(store.state!.days['2026-11-03']?.evaluated ?? false, false);
    now = Date.UTC(2026, 10, 4, 15, 0, 2); // 2026-11-04 18:00:02 MSK
    for (let i = 0; i < 20; i++) { mock.timers.tick(3_600_000); await settle(); }
    assert.equal(Object.keys(store.state!.penalties).length, 1);
    assert.equal(store.state!.days['2026-11-03'].evaluatedBy, 'deadline');
    stop();
  } finally {
    mock.timers.reset();
  }
});
