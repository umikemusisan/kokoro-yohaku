import assert from 'node:assert/strict';
import test from 'node:test';
import { analytics, seedDemo, status, totals } from '../public/model.js';

test('空き状況の境界値', () => {
  assert.equal(status(0, 0)[0], '利用停止');
  assert.equal(status(4, 2)[0], '空きあり');
  assert.equal(status(4, 3)[0], '残りわずか');
  assert.equal(status(4, 4)[0], '満席');
});

test('初期集計と増設提案は現在の定員を反映する', () => {
  const { containers, surveys } = seedDemo();
  assert.deepEqual(totals(containers), { capacity: 16, occupied: 6 });
  const initial = analytics(surveys, containers);
  assert.deepEqual(initial.demand, { private: 8, lounge: 1, deck: 1 });
  assert.equal(initial.average, '4.5');
  assert.deepEqual(initial.expand, ['private']);
  assert.deepEqual(analytics(surveys.slice(0, 4), containers).expand, []);
  containers.push({ type: 'private', capacity: 4, occupied: 0 });
  assert.deepEqual(analytics(surveys, containers).expand, []);
});
