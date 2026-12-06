import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyChanges, emptyChanges, withAllCollections } from '../../src/game/state';
import { newGameState } from '../../src/game/defaults';
import type { Photo, PeriodSummary, Report } from '../../src/game/types';
import { makeState, T0 } from './fixtures';

test('test runner works', () => {
  assert.equal(1 + 1, 2);
});

const report: Report = { n: 5, date: '2026-12-05', day: '2026-12-05', scores: { total: 3 }, sourceEventId: 'ev-r5' };
const period: PeriodSummary = { id: 'week-2026-11-30', from: '2026-11-30', to: '2026-12-06', text: 'Неделя', sourceEventId: 'ev-w' };
const photo: Photo = { id: 'p1', day: '2026-12-05', data: 'data:image/jpeg;base64,AAAA', createdAt: T0 };

test('applyChanges puts and removes reports (by day), periods and photos', () => {
  const c = emptyChanges();
  c.put.reports = [report];
  c.put.periods = [period];
  c.put.photos = [photo];
  const s = applyChanges(makeState(), c);
  assert.deepEqual(s.reports['2026-12-05'], report);
  assert.deepEqual(s.periods['week-2026-11-30'], period);
  assert.deepEqual(s.photos.p1, photo);
  const r = emptyChanges();
  r.remove.reports = ['2026-12-05'];
  r.remove.periods = ['week-2026-11-30'];
  r.remove.photos = ['p1'];
  const t = applyChanges(s, r);
  assert.deepEqual([t.reports, t.periods, t.photos], [{}, {}, {}]);
});

test('a state saved before the new collections existed gets them empty', () => {
  const { reports, periods, photos, ...old } = makeState();
  void reports; void periods; void photos;
  const s = withAllCollections(old as any);
  assert.deepEqual([s.reports, s.periods, s.photos], [{}, {}, {}]);
  assert.equal(s.profile.name, 'Никита');
});

test('a new player starts with empty reports, periods and photos', () => {
  const s = newGameState('Никита', T0);
  assert.deepEqual([s.reports, s.periods, s.photos], [{}, {}, {}]);
});
