import { firebaseConfig } from './config.js';
import { seedDemo, spaceTypes } from './model.js';

const KEY = 'kokoro-yohaku-room-demo-v1';
const SESSION = 'kokoro-yohaku-room-demo-admin';

export async function createStore() {
  if (firebaseConfig) {
    const { firebaseStore } = await import('./firebase-store.js');
    return firebaseStore(firebaseConfig);
  }
  return demoStore();
}

function demoStore() {
  const readers = new Set();
  const surveyReaders = new Set();
  const authReaders = new Set();
  const read = () => JSON.parse(localStorage.getItem(KEY)) ?? seedDemo();

  const notify = () => {
    const state = read();
    readers.forEach(callback => callback(state.containers));
    surveyReaders.forEach(callback => callback(state.surveys));
  };
  const write = state => {
    localStorage.setItem(KEY, JSON.stringify(state));
    notify();
  };
  if (!localStorage.getItem(KEY)) write(seedDemo());
  window.addEventListener('storage', event => {
    if (event.key === KEY || event.key === null) notify();
  });

  const isAdmin = () => sessionStorage.getItem(SESSION) === 'yes';
  const requireAdmin = () => {
    if (!isAdmin()) throw new Error('管理者としてログインしてください。');
  };
  const mutate = change => {
    const commit = async () => {
      const state = read();
      change(state);
      write(state);
    };
    return navigator.locks ? navigator.locks.request(KEY, commit) : commit();
  };
  const subscribe = (set, callback, value) => {
    set.add(callback);
    callback(value);
    return () => set.delete(callback);
  };

  return {
    demo: true,
    containers: callback => subscribe(readers, callback, read().containers),
    surveys: callback => {
      requireAdmin();
      return subscribe(surveyReaders, callback, read().surveys);
    },
    auth: callback => subscribe(authReaders, callback, isAdmin()),
    login: async () => {
      sessionStorage.setItem(SESSION, 'yes');
      authReaders.forEach(callback => callback(true));
    },
    logout: async () => {
      sessionStorage.removeItem(SESSION);
      authReaders.forEach(callback => callback(false));
    },
    answer: ({ used, wanted, rating }) => mutate(state => {
      if (!spaceTypes.includes(used) || !spaceTypes.includes(wanted) || !Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw new Error('選んだ部屋と評価を確認してください。');
      }
      state.surveys.push({ used, wanted, rating });
    }),
    setOccupied: (id, occupied) => mutate(state => {
      requireAdmin();
      const room = state.containers.find(item => item.id === id);
      if (!room || (occupied !== 0 && occupied !== 1)) throw new Error('部屋と利用状況を確認してください。');
      Object.assign(room, { occupied, updatedAt: Date.now() });
    }),
    add: type => mutate(state => {
      requireAdmin();
      if (!spaceTypes.includes(type)) throw new Error('追加する部屋の種類を選んでください。');
      state.containers.push({
        id: crypto.randomUUID(),
        type,
        capacity: 1,
        occupied: 0,
        updatedAt: Date.now(),
      });
    }),
    remove: id => mutate(state => {
      requireAdmin();
      const room = state.containers.find(item => item.id === id);
      if (!room || room.occupied !== 0) throw new Error('部屋を空室にしてから削除してください。');
      state.containers = state.containers.filter(item => item.id !== id);
    }),
    reset: () => mutate(state => {
      requireAdmin();
      Object.assign(state, seedDemo());
    }),
  };
}
