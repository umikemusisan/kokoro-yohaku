import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analytics, availableSlots, canRemoveRoom, maxColumn, newRoom, roomId, roomStatus,
  seedDemo, spaceFor, spaceTypes, status, surveyResponse, totals,
} from '../public/model.js';

test('部屋単位の空室表示と全体の混雑表示', () => {
  assert.deepEqual(roomStatus(0), ['空き', '']);
  assert.deepEqual(roomStatus(1), ['利用中', 'full']);
  assert.equal(status(0, 0)[0], '利用停止');
  assert.equal(status(4, 2)[0], '空室あり');
  assert.equal(status(4, 3)[0], '残りわずか');
  assert.equal(status(4, 4)[0], '全室利用中');
});

test('初期レイアウトは5種類の一人部屋を地上に並べる', () => {
  const { containers } = seedDemo();
  assert.deepEqual(spaceTypes, ['study', 'cushion', 'bed', 'animal', 'exercise']);
  assert.deepEqual(containers.map(room => room.type), spaceTypes);
  assert.deepEqual(containers.map(room => room.id), ['L0C0', 'L0C1', 'L0C2', 'L0C3', 'L0C4']);
  assert.ok(containers.every(room => room.level === 0 && room.capacity === 1));
  assert.deepEqual(totals(containers), { capacity: 5, occupied: 2 });
});

test('設置場所ごとにデモの空室数が異なる', () => {
  const freeRooms = locationId => {
    const { capacity, occupied } = totals(seedDemo(locationId).containers);
    return capacity - occupied;
  };
  assert.equal(freeRooms(), 3);
  assert.equal(freeRooms('tsuruma'), 3);
  assert.equal(freeRooms('meijo'), 4);
  assert.equal(freeRooms('hisaya'), 2);
  assert.equal(freeRooms('morikoro'), 5);
  assert.throws(() => seedDemo('unknown'), /候補の設置場所/);
});

test('地上の追加位置は列の端、2段目は地上の部屋の上', () => {
  const { containers } = seedDemo();
  assert.deepEqual(availableSlots([]), [{ level: 0, column: 0 }]);
  assert.deepEqual(availableSlots(containers).map(slot => roomId(slot.level, slot.column)),
    ['L0C5', 'L1C0', 'L1C1', 'L1C2', 'L1C3', 'L1C4']);
  const upper = newRoom('bed', { level: 1, column: 4 });
  assert.deepEqual(availableSlots([...containers.slice(1), upper]).map(slot => roomId(slot.level, slot.column)),
    ['L0C0', 'L0C5', 'L1C1', 'L1C2', 'L1C3']);
  const fullGround = Array.from({ length: maxColumn + 1 }, (_, column) => newRoom('study', { level: 0, column }));
  assert.ok(availableSlots(fullGround).every(slot => slot.level === 1));
  assert.throws(() => newRoom('study', { level: 2, column: 0 }));
  assert.throws(() => newRoom('study', { level: 0, column: maxColumn + 1 }));
});

test('空きの地上端か2段目だけを削除でき、上段の支持を保つ', () => {
  const { containers } = seedDemo();
  assert.equal(canRemoveRoom(containers, containers[0]), true);
  assert.equal(canRemoveRoom(containers, containers[1]), false);
  assert.equal(canRemoveRoom(containers.slice(2), containers[2]), false);
  assert.equal(canRemoveRoom(containers, containers[4]), true);
  const upper = newRoom('exercise', { level: 1, column: 4 });
  const stacked = [...containers, upper];
  assert.equal(canRemoveRoom(stacked, containers[4]), false);
  assert.equal(canRemoveRoom(stacked, upper), true);
  assert.equal(canRemoveRoom(stacked, { ...upper, occupied: 1 }), false);
});

test('自由提案を集計し、ベッドへの需要と供給を確認する', () => {
  const { containers, surveys } = seedDemo();
  const initial = analytics(surveys, containers);
  assert.equal(initial.count, 12);
  assert.deepEqual(initial.demand, { study: 2, cushion: 1, bed: 5, animal: 1, exercise: 1 });
  assert.deepEqual(initial.ideas, [{ label: '読書の部屋', count: 2 }]);
  assert.equal(initial.average, '4.5');
  assert.deepEqual(initial.expand, ['bed']);

  const expanded = [
    ...containers,
    ...Array.from({ length: 4 }, (_, index) => newRoom('bed', { level: 0, column: 5 + index })),
  ];
  assert.deepEqual(analytics(surveys, expanded).expand, []);
  assert.deepEqual(analytics(surveys.slice(0, 4), containers).expand, []);
});

test('カスタム部屋と匿名回答は提案を検証して空白を除く', () => {
  const slot = { level: 0, column: 5 };
  const custom = newRoom('custom', slot, ' 読書の部屋 ');
  assert.equal(custom.label, '読書の部屋');
  assert.equal(spaceFor(custom).name, custom.label);
  assert.equal(custom.capacity, 1);
  assert.throws(() => newRoom('custom', slot, '　 '));
  assert.throws(() => newRoom('custom', slot, '部'.repeat(25)));

  const answer = surveyResponse({ used: 'custom', wanted: 'other', rating: 4, idea: ' 読書の部屋　' });
  assert.deepEqual(answer, { used: 'custom', wanted: 'other', rating: 4, idea: '読書の部屋' });
  assert.throws(() => surveyResponse({ used: 'study', wanted: 'other', rating: 4 }));
  assert.deepEqual(surveyResponse({ used: 'bed', wanted: 'study', rating: 3, idea: '読書の部屋' }),
    { used: 'bed', wanted: 'study', rating: 3 });
});
