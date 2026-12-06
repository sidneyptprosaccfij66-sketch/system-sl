import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RANK_STYLE, crestRadius } from '../../src/ui/components/rankStyle';
import { RANKS } from '../../src/game/types';

test('every rank has colours from the spec', () => {
  for (const r of RANKS) assert.match(RANK_STYLE[r].c1, /^#[0-9A-F]{6}$/i);
  assert.deepEqual([RANK_STYLE.D.c1, RANK_STYLE.D.c2], ['#5EEAD4', '#0D9488']);
});

test('ornament grows with the rank', () => {
  const { E, D, C, B, A, S } = RANK_STYLE;
  assert.equal(E.glow, 0);
  assert.ok(!E.double && !E.shine && !E.spin && !E.pulse && !E.orbit);
  assert.equal(D.glow, 0.38);
  assert.ok(!D.double);
  assert.ok(C.double && !C.shine);
  assert.ok(B.double && B.shine && !B.spin);
  assert.notEqual(A.spin, null);
  assert.ok(A.pulse && !A.orbit);
  assert.ok(S.orbit && S.spin && S.pulse);
});

test('crest corner radius is ~28 % of its side', () => {
  assert.equal(crestRadius(50), 14);
  assert.equal(crestRadius(84), 24);
  assert.equal(crestRadius(42), 12);
});
