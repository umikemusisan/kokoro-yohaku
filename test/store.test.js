import assert from 'node:assert/strict';
import test from 'node:test';
import { seedDemo } from '../public/model.js';
import { createStore } from '../public/store.js';

function memoryStorage() {
  const items = new Map();
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: key => items.delete(key),
  };
}

test('設置場所別に保存・リセットし、管理者ログインを保持する', async t => {
  globalThis.localStorage = memoryStorage();
  globalThis.sessionStorage = memoryStorage();
  globalThis.window = new EventTarget();

  const oldTsuruma = seedDemo();
  oldTsuruma.containers[0].occupied = 1;
  localStorage.setItem('kokoro-yohaku-block-demo-v1', JSON.stringify(oldTsuruma));

  const tsuruma = await createStore();
  const meijo = await createStore('meijo');
  t.after(() => {
    tsuruma.dispose();
    meijo.dispose();
  });

  let tsurumaRooms;
  let meijoRooms;
  let meijoAdmin;
  let meijoSurveys;
  meijo.auth(admin => { meijoAdmin = admin; });
  tsuruma.containers(rooms => { tsurumaRooms = rooms; });
  meijo.containers(rooms => { meijoRooms = rooms; });

  assert.equal(tsurumaRooms[0].occupied, 1);
  assert.equal(meijoAdmin, false);
  await assert.rejects(meijo.setOccupied('L0C1', 1), /ログイン/);

  await tsuruma.login();
  assert.equal(meijoAdmin, true);
  meijo.surveys(surveys => { meijoSurveys = surveys; });
  await meijo.setOccupied('L0C1', 1);
  await meijo.answer({ used: 'cushion', wanted: 'bed', rating: 4 });
  assert.equal(meijoRooms[1].occupied, 1);
  assert.equal(meijoSurveys.length, 13);
  assert.equal(tsurumaRooms[1].occupied, 0);
  tsuruma.surveys(surveys => { assert.equal(surveys.length, 12); });

  await meijo.reset();
  assert.equal(meijoRooms[1].occupied, 0);
  assert.equal(meijoSurveys.length, 12);
  assert.equal(tsurumaRooms[0].occupied, 1);
  assert.deepEqual(JSON.parse(localStorage.getItem('kokoro-yohaku-block-demo-v1')), oldTsuruma);
  await meijo.logout();
  assert.equal(meijoAdmin, false);
  await assert.rejects(createStore('unknown'), /候補の設置場所/);
});

test('同じ設置場所を開き直すと前のストアの書き込みを受け取る', async t => {
  globalThis.localStorage = memoryStorage();
  globalThis.sessionStorage = memoryStorage();
  globalThis.window = new EventTarget();
  const original = await createStore('hisaya');
  await original.login();

  const reopened = await createStore('hisaya');
  t.after(() => {
    original.dispose();
    reopened.dispose();
  });
  let originalNotifications = 0;
  let reopenedRooms;
  original.containers(() => { originalNotifications++; });
  reopened.containers(rooms => { reopenedRooms = rooms; });

  // A write initiated by the outgoing view may finish after its listeners are removed.
  original.dispose();
  await original.setOccupied('L0C1', 1);

  assert.equal(originalNotifications, 1);
  assert.equal(reopenedRooms[1].occupied, 1);
});
