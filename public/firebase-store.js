const base = 'https://www.gstatic.com/firebasejs/11.10.0/';

export async function firebaseStore(config) {
  const [appSdk, authSdk, fs] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-auth.js'),
    import(base + 'firebase-firestore.js'),
  ]);
  const app = appSdk.initializeApp(config);
  const auth = authSdk.getAuth(app);
  const db = fs.getFirestore(app);
  const containers = fs.collection(db, 'containers');
  const surveys = fs.collection(db, 'surveys');

  return {
    demo: false,
    containers: (callback, failure) =>
      fs.onSnapshot(
        containers,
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
    answer: answer => fs.addDoc(surveys, { ...answer, createdAt: fs.serverTimestamp() }),
    setOccupied: (id, occupied) =>
      fs.updateDoc(fs.doc(containers, id), { occupied, updatedAt: fs.serverTimestamp() }),
    add: (type, capacity) =>
      fs.addDoc(containers, { type, capacity, occupied: 0, updatedAt: fs.serverTimestamp() }),
    remove: id => fs.deleteDoc(fs.doc(containers, id)),
  };
}
