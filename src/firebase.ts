import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

// The web config is not a secret: access is controlled by Auth + Database rules + Cloud Functions.
export const firebaseConfig = {
  apiKey: 'AIzaSyDQS1sqCjKV5KepEmDvp20p6TCoCldBzPM',
  authDomain: 'samkok-wtk.firebaseapp.com',
  // Realtime Database in Singapore (asia-southeast1). Change this if the database was created elsewhere.
  databaseURL: 'https://samkok-wtk-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'samkok-wtk',
  storageBucket: 'samkok-wtk.firebasestorage.app',
  messagingSenderId: '755152625825',
  appId: '1:755152625825:web:6b702681fd9f1bf41750e0',
  measurementId: 'G-8KC756E4Y4',
};

export const FUNCTIONS_REGION = 'asia-southeast1';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
export const functions = getFunctions(app, FUNCTIONS_REGION);

// `npm run dev:emu` talks to the local Firebase emulators instead of the real project.
export const USE_EMULATORS = import.meta.env.VITE_USE_EMULATORS === '1';
if (USE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
} else {
  isSupported()
    .then((ok) => ok && getAnalytics(app))
    .catch(() => {});
}

/** Player accounts are made by the root with a username; Firebase stores them under this domain. */
export const USER_DOMAIN = 'samkok-wtk.player';

/** A signed-in account made by the root (not an old anonymous session). */
export function memberUser(): User | null {
  const u = auth.currentUser;
  return u && !u.isAnonymous && u.email ? u : null;
}

export async function ensureSignedIn(): Promise<User> {
  const u = memberUser();
  if (!u) throw new Error('กรุณาเข้าสู่ระบบก่อน');
  return u;
}

/** Sign in with a username (or the root's email) and password. */
export async function login(id: string, password: string): Promise<User> {
  const name = id.trim().toLowerCase();
  const email = name.includes('@') ? name : `${name}@${USER_DOMAIN}`;
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    return cred.user;
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) throw new Error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    if (/user-disabled/.test(code)) throw new Error('บัญชีนี้ถูกระงับ ติดต่อผู้ดูแล');
    if (/too-many-requests/.test(code)) throw new Error('ลองผิดหลายครั้งเกินไป รอสักครู่แล้วลองใหม่');
    throw e;
  }
}

export const logout = () => signOut(auth);

export async function callFn<T = unknown>(name: string, data: unknown): Promise<T> {
  const fn = httpsCallable(functions, name);
  const res = await fn(data);
  return res.data as T;
}
