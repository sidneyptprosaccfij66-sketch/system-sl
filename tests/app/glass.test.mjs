// Motion of the lens in GlassSwitch, without a browser.
import assert from 'node:assert/strict'
import { createLens, follow } from '../../src/ui/glass/glass.mjs'

const close = (a, b, d = 0.6) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`)
const item = (i) => ({ x: 5 + i * 88, y: 5, w: 86, h: 54 })
function open(box) {
  const lens = createLens()
  lens.aim(box, { instant: true })
  return lens
}
function settle(lens, fps = 60) {
  let lift = 0,
    past = 0
  for (let i = 1; i < fps * 5; i++) {
    const busy = lens.step(1 / fps)
    lift = Math.max(lift, lens.lift)
    past = Math.max(past, lens.x - lens.target.x)
    const s = lens.shape()
    assert.ok(Number.isFinite(s.x + s.y + s.hx + s.hy + s.r))
    assert.ok(s.r <= Math.min(s.hx, s.hy) + 1e-9)
    if (!busy) return { seconds: i / fps, lift, past }
  }
  assert.fail('the lens never calms down')
}

// A change of the page: the pill lifts, travels, and becomes a pill again.
for (const fps of [30, 60, 120]) {
  const lens = open(item(0))
  assert.equal(lens.step(1 / fps), false)
  assert.equal(lens.lift, 0)
  lens.aim(item(3))
  const { seconds, lift, past } = settle(lens, fps)
  close(lens.x, 312)
  assert.equal(lens.lift, 0)
  assert.ok(lift > 0.8, 'no lens on the way: ' + lift)
  assert.ok(seconds < 1.2, 'too slow: ' + seconds)
  assert.ok(past < 12, 'swings like water: ' + past)
}
{
  // A press lifts the lens and keeps it until the release.
  const lens = open(item(1))
  lens.aim(item(1), { held: true })
  settle(lens)
  close(lens.lift, 1, 0.01)
  const held = lens.shape()
  assert.ok(held.hy > 33 && held.hx > 50, 'the lens is not larger than the bar')
  lens.aim(item(1))
  settle(lens)
  assert.equal(lens.lift, 0)
  assert.deepEqual(lens.shape(), { x: 136, y: 32, hx: 43, hy: 27, r: 27 })
}
{
  // Under a finger the lens stays close to it.
  const lens = open(item(0))
  for (let x = 5; x < 200; x += 6) {
    lens.aim({ ...item(0), x }, { held: true })
    lens.step(1 / 60)
  }
  close(lens.x, lens.target.x, 32)
}
{
  // The first frame of a busy page can carry a time before the tap.
  const lens = open(item(0))
  lens.aim(item(3))
  assert.equal(lens.step(0), true)
  // And its next frames are rare.
  for (let i = 0; i < 6; i++) lens.step(1 / 5)
  close(lens.x, 312)
}
{
  // Nothing is chosen, then a choice appears in its own place.
  const lens = open(null)
  assert.equal(lens.show, 0)
  lens.aim({ x: 150, y: 5, w: 140, h: 48 })
  close(lens.x, 220)
  settle(lens)
  assert.equal(lens.show, 1)
  lens.aim(null)
  settle(lens)
  assert.equal(lens.show, 0)
}
{
  const lens = open(item(0))
  lens.reduce = true
  lens.aim(item(3))
  assert.equal(lens.step(1 / 60), false)
  assert.equal(lens.x, 312)
}

// The finger chooses the nearest button, past the ends the lens resists.
{
  const row = [0, 1, 2, 3].map(item)
  assert.equal(follow(row, 48, 32).index, 0)
  assert.equal(follow(row, 190, 32).index, 2)
  const far = follow(row, 900, 400)
  assert.equal(far.index, 3)
  assert.ok(far.box.x > item(3).x && far.box.x < item(3).x + 9)
  assert.ok(far.box.y < item(3).y + 9)
  // Two rows of tabs.
  const tabs = [0, 1, 2, 3, 4, 5].map((i) => ({
    x: 5 + (i % 3) * 112,
    y: i < 3 ? 5 : 47,
    w: 110,
    h: 40,
  }))
  assert.equal(follow(tabs, 284, 67).index, 5)
  assert.equal(follow(tabs, 284, 30).index, 2)
}
console.log(
  'OK: glass lens, press, travel, finger, slow frames, empty choice, reduced motion, nearest button',
)
