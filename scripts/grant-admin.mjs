import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const uid = process.argv[2];
const projectId = process.env.GCLOUD_PROJECT;
if (!uid || !projectId) {
  console.error('GCLOUD_PROJECT と管理者 UID を指定してください。');
  process.exit(1);
}
const app = initializeApp({ credential: applicationDefault(), projectId });
const auth = getAuth(app);
const user = await auth.getUser(uid);
await auth.setCustomUserClaims(uid, { ...user.customClaims, admin: true });
console.log('管理者権限を付与しました。ログインし直してください。');
