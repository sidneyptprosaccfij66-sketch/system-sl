import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nowOffset } from '../../src/ui/components/nowLine';

const m = (t: string) => { const [h, mm] = t.split(':').map(Number); return h * 60 + mm; };
// two 80 px cards 8 px apart: 10:00–11:30 and 12:00–13:30
const rows = [
  { top: 0, height: 80, start: m('10:00'), end: m('11:30') },
  { top: 88, height: 80, start: m('12:00'), end: m('13:30') },
];

test('inside a running block the line sits at the share of the block that has passed', () => {
  assert.equal(nowOffset(rows, m('10:45')), 40);
  assert.equal(nowOffset(rows, m('12:00')), 88);
  assert.equal(nowOffset(rows, m('13:00')), 88 + 80 * (60 / 90));
});

test('between blocks it crosses the gap; before the first and after the last it rests at the edges', () => {
  assert.equal(nowOffset(rows, m('11:45')), 84);
  assert.equal(nowOffset(rows, m('08:00')), 0);
  assert.equal(nowOffset(rows, m('22:00')), 168);
});

test('it moves within a minute, not only on whole minutes', () => {
  assert.equal(nowOffset(rows, m('10:45') + 0.5), 80 * (45.5 / 90));
});

test('a block without an end lasts an hour; overlapping blocks hand the line over at the next start', () => {
  assert.equal(nowOffset([{ top: 0, height: 60, start: m('09:00') }], m('09:30')), 30);
  const overlap = [
    { top: 0, height: 80, start: m('10:00'), end: m('12:00') },
    { top: 88, height: 80, start: m('11:00'), end: m('11:30') },
  ];
  assert.equal(nowOffset(overlap, m('10:30')), 40);
  assert.equal(nowOffset(overlap, m('11:15')), 128);
  assert.equal(nowOffset([], m('11:15')), null);
});

test('the line never moves backwards during the day', () => {
  const overlap = [
    { top: 0, height: 80, start: m('10:00'), end: m('12:00') },
    { top: 88, height: 80, start: m('11:00'), end: m('11:30') },
    { top: 176, height: 40, start: m('11:00') },
    { top: 224, height: 80, start: m('14:00'), end: m('15:00') },
  ];
  let last = -Infinity;
  for (let t = m('08:00'); t <= m('20:00'); t += 0.25) {
    const y = nowOffset(overlap, t)!;
    assert.ok(y >= last, `went back at ${t}`);
    last = y;
  }
});
