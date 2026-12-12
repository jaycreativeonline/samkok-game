import { callFn } from './firebase';

/** One account as the root sees it in the user list. */
export interface UserRow {
  uid: string;
  username: string;
  email: string;
  name: string;
  disabled: boolean;
  root: boolean;
  created: string;
  lastSignIn: string;
}

export interface AdminApi {
  whoami(): Promise<{ root: boolean; name: string }>;
  list(): Promise<UserRow[]>;
  create(username: string, name: string, password: string): Promise<{ username: string; name: string }>;
  update(uid: string, patch: { password?: string; disabled?: boolean; name?: string }): Promise<void>;
  remove(uid: string): Promise<void>;
}

/** The real thing: Cloud Functions that only answer the root account. */
export const serverAdmin: AdminApi = {
  whoami: () => callFn('whoami', {}),
  list: () => callFn('adminListUsers', {}),
  create: (username, name, password) => callFn('adminCreateUser', { username, name, password }),
  update: async (uid, patch) => void (await callFn('adminUpdateUser', { uid, ...patch })),
  remove: async (uid) => void (await callFn('adminDeleteUser', { uid })),
};

/** For the offline preview build only: the same screens, backed by a list in memory. */
export function mockAdmin(): AdminApi {
  const now = new Date().toUTCString();
  const rows: UserRow[] = [
    { uid: 'root', username: 'ผู้ดูแล', email: 'root', name: 'Jay', disabled: false, root: true, created: now, lastSignIn: now },
    { uid: 'u1', username: 'somchai', email: '', name: 'สมชาย', disabled: false, root: false, created: now, lastSignIn: now },
    { uid: 'u2', username: 'nok', email: '', name: 'นก', disabled: true, root: false, created: now, lastSignIn: '' },
  ];
  return {
    whoami: async () => ({ root: true, name: 'Jay' }),
    list: async () => rows.map((r) => ({ ...r })),
    create: async (username, name, password) => {
      if (!/^[a-z0-9_.-]{3,20}$/.test(username)) throw new Error('ชื่อผู้ใช้ใช้ได้แค่ a-z 0-9 . _ - ยาว 3–20 ตัว');
      if (password.length < 6) throw new Error('รหัสผ่านต้องยาว 6–64 ตัวอักษร');
      if (rows.some((r) => r.username === username)) throw new Error('ชื่อผู้ใช้นี้มีอยู่แล้ว');
      rows.push({ uid: 'u' + Date.now(), username, email: '', name: name || username, disabled: false, root: false, created: now, lastSignIn: '' });
      return { username, name: name || username };
    },
    update: async (uid, patch) => {
      const r = rows.find((x) => x.uid === uid)!;
      if (patch.disabled !== undefined) r.disabled = patch.disabled;
      if (patch.name) r.name = patch.name;
    },
    remove: async (uid) => void rows.splice(rows.findIndex((x) => x.uid === uid), 1),
  };
}

/** A password that is easy to read out to a friend: no look-alike characters. */
export function makePassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(8);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => chars[n % chars.length]).join('');
}
