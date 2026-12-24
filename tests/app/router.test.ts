import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEED, guideIdOf, isFeed, parseRoute } from '../../src/ui/shell/routes';

test('reports is a feed route; «Ещё» is a separate page', () => {
  assert.equal(parseRoute('#/reports'), 'reports');
  assert.equal(isFeed('reports'), true);
  assert.deepEqual(FEED, ['status', 'today', 'tasks', 'reports', 'skills']);
  assert.equal(parseRoute('#/more'), 'more');
  assert.equal(isFeed('more'), false);
  assert.deepEqual([parseRoute('#/guides'), parseRoute('#/guides/a1'), guideIdOf('#/guides/a1'), guideIdOf('#/guides')], ['guides', 'guide', 'a1', '']);
});
