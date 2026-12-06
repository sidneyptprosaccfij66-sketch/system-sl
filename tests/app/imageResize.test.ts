import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitWithin, encodeWithinBudget, dataUrlBytes } from '../../src/ui/fx/imageResize';

test('fitWithin scales the long side down to the limit and keeps small pictures as they are', () => {
  assert.deepEqual(fitWithin(4000, 3000, 1280), { w: 1280, h: 960 });
  assert.deepEqual(fitWithin(3000, 4000, 1280), { w: 960, h: 1280 });
  assert.deepEqual(fitWithin(800, 600, 1280), { w: 800, h: 600 });
  assert.deepEqual(fitWithin(5000, 1, 1280), { w: 1280, h: 1 });
});

test('dataUrlBytes measures the decoded size of a base64 data URL', () => {
  assert.equal(dataUrlBytes('data:image/jpeg;base64,AAAA'), 3);
  assert.equal(dataUrlBytes('data:image/jpeg;base64,AAA='), 2);
});

test('encodeWithinBudget lowers the quality in 0.1 steps down to 0.5 until the photo fits', async () => {
  // a fake encoder: 300 bytes per 0.1 of quality
  const tried: number[] = [];
  const encode = async (q: number) => { tried.push(q); return 'data:image/jpeg;base64,' + 'AAAA'.repeat(Math.round(q * 10) * 100); };
  const out = await encodeWithinBudget(encode, 0.8, 1800);
  assert.deepEqual(tried, [0.8, 0.7, 0.6]);
  assert.equal(dataUrlBytes(out), 1800);
  tried.length = 0;
  const last = await encodeWithinBudget(encode, 0.8, 10);
  assert.deepEqual(tried, [0.8, 0.7, 0.6, 0.5]);
  assert.equal(dataUrlBytes(last), 1500); // best effort: the lowest quality
});
