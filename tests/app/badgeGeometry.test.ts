import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orbitPath, scallopPath } from '../../src/ui/components/badgeGeometry';

test('scallop seal starts at the top inner point and has one curve per lobe', () => {
  const d = scallopPath(100, 100, 12, 76, 84);
  assert.ok(d.startsWith('M100.0,24.0'), d.slice(0, 20));
  assert.equal(d.match(/Q/g)?.length, 12);
  assert.ok(d.endsWith('Z'));
});

test('orbit is a closed ellipse starting at its left edge', () => {
  const d = orbitPath(195, 128, 40);
  assert.ok(d.startsWith('M67,0'), d);
  assert.ok(d.endsWith('z'), d);
  assert.equal(d, 'M67,0 a128,40 0 1,0 256,0 a128,40 0 1,0 -256,0 z');
});
