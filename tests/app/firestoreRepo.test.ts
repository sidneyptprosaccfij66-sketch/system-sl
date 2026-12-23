import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFirestoreRepo } from '../../src/data/firestoreRepo';
import { reviewTasks } from '../../src/game/daily';
import { makeCtx, makeState } from '../game/fixtures';

test('the morning review is added to the day in the account without rewriting it', async () => {
  const writes: unknown[] = [];
  const fs = {
    doc: (_db: unknown, ...path: string[]) => path.join('/'), arrayUnion: (...ids: string[]) => ({ union: ids }),
    writeBatch: () => ({ set: (...x: unknown[]) => writes.push(x), update: (...x: unknown[]) => writes.push(x), commit: async () => {} }),
  };
  const s = makeState(), repo = createFirestoreRepo({ fs, db: {} } as any, 'u1', () => '2026-11-03');
  await repo.commit(reviewTasks(s, makeCtx(Date.UTC(2026, 10, 3, 6)), ['t1', 't2']).changes, s);
  assert.deepEqual(writes, [
    ['users/u1/days/2026-11-03', { day: '2026-11-03' }, { merge: true }],
    ['users/u1/days/2026-11-03', { sick: false, evaluated: false, reviewed: { union: ['t1', 't2'] } }],
  ]);
});
