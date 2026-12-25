import { assertLocationId, defaultLocationId, maxColumn, newRoom, roomId, surveyResponse } from './model.js';

const base = 'https://www.gstatic.com/firebasejs/11.10.0/';

export async function firebaseStore(config, locationId = defaultLocationId) {
  assertLocationId(locationId);
  const [appSdk, authSdk, fs] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-auth.js'),
    import(base + 'firebase-firestore.js'),
  ]);
  const app = appSdk.initializeApp(config);
  const auth = authSdk.getAuth(app);
  const db = fs.getFirestore(app);
  const scope = locationId === defaultLocationId ? [] : ['locations', locationId];
  const rooms = fs.collection(db, ...scope, 'blocks');
  const surveys = fs.collection(db, ...scope, 'blockSurveys');
  const groundLayout = fs.doc(db, ...scope, 'blockLayout', 'ground');
  const roomAt = (level, column) => fs.doc(rooms, roomId(level, column));

  const add = (type, slot, label) => {
    const room = newRoom(type, slot, label);
    const { level, column } = room;
    const destination = roomAt(level, column);
    return fs.runTransaction(db, async transaction => {
      const [existing, support] = await Promise.all([
        transaction.get(destination),
        transaction.get(level === 0 ? groundLayout : roomAt(0, column)),
      ]);
      if (existing.exists()) throw new Error('この位置にはすでに部屋があります。');

      if (level === 1) {
        if (!support.exists()) throw new Error('地上の部屋の上に追加してください。');
      } else if (!support.exists()) {
        if (column !== 0) throw new Error('最初の部屋は地上の左端に追加してください。');
        transaction.set(groundLayout, { left: 0, right: 0 });
      } else {
        const { left, right } = support.data();
        if (column === left - 1 && column >= 0) {
          transaction.update(groundLayout, { left: column });
        } else if (column === right + 1 && column <= maxColumn) {
          transaction.update(groundLayout, { right: column });
        } else {
          throw new Error('地上の列の端に追加してください。');
        }
      }
      transaction.set(destination, { ...room, updatedAt: fs.serverTimestamp() });
    });
  };

  const remove = id => fs.runTransaction(db, async transaction => {
    const reference = fs.doc(rooms, id);
    const snapshot = await transaction.get(reference);
    const room = snapshot.data();
    if (!room || room.occupied !== 0) throw new Error('空きの部屋を選んでください。');

    if (room.level === 0) {
      const [layout, upper] = await Promise.all([
        transaction.get(groundLayout),
        transaction.get(roomAt(1, room.column)),
      ]);
      const { left, right } = layout.data() ?? {};
      if (upper.exists() || (room.column !== left && room.column !== right)) {
        throw new Error('上に部屋がない地上端の部屋を選んでください。');
      }
      if (left === right) transaction.delete(groundLayout);
      else if (room.column === left) transaction.update(groundLayout, { left: left + 1 });
      else transaction.update(groundLayout, { right: right - 1 });
    }
    transaction.delete(reference);
  });

  return {
    demo: false,
    dispose: () => {},
    containers: (callback, failure) =>
      fs.onSnapshot(
        rooms,
        { includeMetadataChanges: true },
        snapshot => callback(snapshot.docs.map(doc => {
          const data = doc.data();
          return { ...data, id: doc.id, updatedAt: data.updatedAt?.toMillis() ?? 0 };
        }), snapshot.metadata.fromCache),
        failure,
      ),
    surveys: (callback, failure) =>
      fs.onSnapshot(surveys, snapshot => callback(snapshot.docs.map(doc => doc.data())), failure),
    auth: (callback, failure) => authSdk.onIdTokenChanged(auth, async user => {
      try {
        const token = user && await user.getIdTokenResult();
        if (auth.currentUser === user) callback(token?.claims.admin === true);
      } catch (error) {
        failure(error);
      }
    }, failure),
    login: async (email, password) => {
      const { user } = await authSdk.signInWithEmailAndPassword(auth, email, password);
      const { claims } = await user.getIdTokenResult();
      if (claims.admin !== true) {
        await authSdk.signOut(auth);
        throw new Error('このアカウントには管理者権限がありません。');
      }
    },
    logout: () => authSdk.signOut(auth),
    answer: answer => fs.addDoc(surveys, { ...surveyResponse(answer), createdAt: fs.serverTimestamp() }),
    setOccupied: (id, occupied) =>
      fs.updateDoc(fs.doc(rooms, id), { occupied, updatedAt: fs.serverTimestamp() }),
    add,
    remove,
  };
}
