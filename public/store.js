import { firebaseConfig } from './config.js';
import { seedDemo } from './model.js';

const KEY = 'kokoro-yohaku-demo-v1';
const SESSION = 'kokoro-yohaku-demo-admin';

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
    const commit = () => {
      const state = read();
      change(state);
      write(state);
    };
    return navigator.locks ? navigator.locks.request(KEY, commit) : Promise.resolve().then(commit);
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
    answer: answer => mutate(state => state.surveys.push(answer)),
    setOccupied: (id, occupied) => mutate(state => {
      requireAdmin();
      const container = state.containers.find(item => item.id === id);
      if (!container || occupied > container.capacity) throw new Error('コンテナまたは定員を確認してください。');
      Object.assign(container, { occupied, updatedAt: Date.now() });
    }),
    add: (type, capacity) => mutate(state => {
      requireAdmin();
      state.containers.push({
        id: crypto.randomUUID(),
        type,
        capacity,
        occupied: 0,
        updatedAt: Date.now(),
      });
    }),
    remove: id => mutate(state => {
      requireAdmin();
      const container = state.containers.find(item => item.id === id);
      if (!container || container.occupied !== 0) throw new Error('利用人数を 0 人にしてから削除してください。');
      state.containers = state.containers.filter(item => item.id !== id);
    }),
    reset: () => mutate(state => {
      requireAdmin();
      Object.assign(state, seedDemo());
    }),
  };
}
