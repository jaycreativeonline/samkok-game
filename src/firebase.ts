import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { connectAuthEmulator, getAuth, signInAnonymously, type User } from 'firebase/auth';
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

export async function ensureSignedIn(): Promise<User> {
  if (auth.currentUser) return auth.currentUser;
  const cred = await signInAnonymously(auth);
  return cred.user;
}

export async function callFn<T = unknown>(name: string, data: unknown): Promise<T> {
  const fn = httpsCallable(functions, name);
  const res = await fn(data);
  return res.data as T;
}
