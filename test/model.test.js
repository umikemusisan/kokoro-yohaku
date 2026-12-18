import assert from 'node:assert/strict';
import test from 'node:test';
import { analytics, roomStatus, seedDemo, spaceTypes, status, totals } from '../public/model.js';

test('部屋単位の空室表示と全体の混雑表示', () => {
  assert.equal(roomStatus(0)[0], '空き');
  assert.equal(roomStatus(1)[0], '利用中');
  assert.equal(status(0, 0)[0], '利用停止');
  assert.equal(status(4, 2)[0], '空室あり');
  assert.equal(status(4, 3)[0], '残りわずか');
  assert.equal(status(4, 4)[0], '全室利用中');
});

test('初期レイアウトと増設・削除時の部屋数', () => {
  const { containers } = seedDemo();
  assert.deepEqual(spaceTypes.map(type => containers.filter(room => room.type === type).length), [3, 1, 2]);
  assert.equal(new Set(containers.map(room => room.id)).size, 6);
  assert.ok(containers.every(room => room.capacity === 1));
  assert.deepEqual(totals(containers), { capacity: 6, occupied: 3 });
  const expanded = [...containers, { type: 'cat', capacity: 1, occupied: 0 }];
  assert.deepEqual(totals(expanded), { capacity: 7, occupied: 3 });
  const reduced = containers.filter(room => room.id !== 'demo-bed-2');
  assert.deepEqual(totals(reduced), { capacity: 5, occupied: 3 });
});

test('初期集計と増設提案は現在の部屋数を反映する', () => {
  const { containers, surveys } = seedDemo();
  const initial = analytics(surveys, containers);
  assert.deepEqual(initial.demand, { bed: 3, cat: 6, cushion: 1 });
  assert.equal(initial.average, '4.5');
  assert.deepEqual(initial.expand, ['cat']);
  assert.deepEqual(analytics(surveys.slice(0, 4), containers).expand, []);

  const expanded = [
    ...containers,
    ...Array.from({ length: 5 }, () => ({ type: 'cat', capacity: 1, occupied: 0 })),
  ];
  assert.deepEqual(analytics(surveys, expanded).expand, []);
});
