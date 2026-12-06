import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEED, isFeed, parseRoute, setHashQuietly } from '../../src/ui/shell/routes';

test('reports is a feed route; «Ещё» is a separate page', () => {
  assert.equal(parseRoute('#/reports'), 'reports');
  assert.equal(isFeed('reports'), true);
  assert.deepEqual(FEED, ['status', 'today', 'tasks', 'reports', 'skills']);
  assert.equal(parseRoute('#/more'), 'more');
  assert.equal(isFeed('more'), false);
});

function fakeWindow(hash: string) {
  const loc = { hash };
  (globalThis as any).location = loc;
  (globalThis as any).history = { replaceState: (_s: unknown, _t: string, url: string) => { loc.hash = url; } };
  return loc;
}

test('scroll spy updates the feed hash quietly', () => {
  const loc = fakeWindow('#/status');
  setHashQuietly('tasks');
  assert.equal(loc.hash, '#/tasks');
});

test('a late scroll-spy update never overwrites a sub-page the user just opened', () => {
  const loc = fakeWindow('#/more/bank');
  setHashQuietly('skills');
  assert.equal(loc.hash, '#/more/bank');
});
