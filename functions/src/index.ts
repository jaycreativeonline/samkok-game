import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import {
  applyAction,
  cleanTimers,
  type Timers,
  botAction,
  castRole,
  fitCast,
  type Cast,
  type Role,
  createGame,
  gameRecord,
  stampClock,
  currentActor,
  GameError,
  getPlayer,
  MAX_PLAYERS,
  MIN_PLAYERS,
  privateView,
  publicView,
  type Action,
  type GameState,
} from '../../shared/engine';

setGlobalOptions({ region: 'asia-southeast1', maxInstances: 10 });
// Must match the web app's databaseURL (src/firebase.ts). Being explicit also makes the
// emulator use the same database namespace as the browser.
initializeApp({
  databaseURL: process.env.DATABASE_URL ?? 'https://samkok-wtk-default-rtdb.asia-southeast1.firebasedatabase.app',
});
const db = () => getDatabase();

/**
 * Everything about a room lives under rooms/{roomId} so each change is one atomic transaction:
 *   meta     { host, status, createdAt }           readable by signed-in users
 *   cast     { [uid]: role }                       readable only by the host (rooms where the host hands out roles)
 *   lobby    { [uid]: { name, isBot, joinedAt } }  readable by signed-in users
 *   public   { json }  PublicView                  readable by signed-in users
 *   private  { [uid]: { json } }  PrivateView      readable only by that uid
 *   secret   { json }  full GameState              readable by nobody (rules deny it)
 */
interface LobbyEntry {
  name: string;
  isBot: boolean;
  joinedAt: number;
}
interface Room {
  meta: { host: string; status: 'lobby' | 'playing' | 'over'; createdAt: number; timers?: Timers; spies?: number; cast?: boolean };
  cast?: Cast;
  lobby?: Record<string, LobbyEntry>;
  public?: { json: string; seq: number };
  private?: Record<string, { json: string }>;
  secret?: { json: string };
}

const BOT_NAMES = ['อาเฉิง', 'เสี่ยวหลง', 'อาหมิง', 'อาฟง', 'เสี่ยวเหมย', 'อาไห่', 'อาจิ้ว'];
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Player accounts get a made-up email on this domain: friends only ever type a username. */
const USER_DOMAIN = 'samkok-wtk.player';
const rootEmail = () => (process.env.ROOT_EMAIL ?? '').trim().toLowerCase();

/**
 * Only accounts made by the root (email + password) may play. Self sign-up is switched off
 * in Firebase Auth, and anonymous or other sign-ins are refused here too.
 */
function uidOf(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError('unauthenticated', 'กรุณาเข้าสู่ระบบ');
  if (req.auth.token.firebase?.sign_in_provider !== 'password') {
    throw new HttpsError('permission-denied', 'เฉพาะบัญชีที่ผู้ดูแลสร้างให้เท่านั้น');
  }
  return req.auth.uid;
}

/** The owner: the account named in ROOT_EMAIL. Only the owner can make other accounts root. */
function isOwner(req: CallableRequest): boolean {
  const email = String(req.auth?.token.email ?? '').toLowerCase();
  return !!email && !!rootEmail() && email === rootEmail();
}

const isOwnerEmail = (email?: string) => !!email && !!rootEmail() && email.toLowerCase() === rootEmail();

/**
 * Root: the owner, or an account the owner made root (custom claim `root`). The claim is read from
 * the account itself, not the sign-in token, so making someone root or taking it away works at once.
 */
async function isRoot(req: CallableRequest): Promise<boolean> {
  if (isOwner(req)) return true;
  if (!req.auth) return false;
  const u = await getAuth().getUser(req.auth.uid);
  return !u.disabled && u.customClaims?.root === true;
}

async function requireRoot(req: CallableRequest): Promise<void> {
  uidOf(req);
  if (!(await isRoot(req))) throw new HttpsError('permission-denied', 'เฉพาะผู้ดูแลระบบเท่านั้น');
}

function str(v: unknown, field: string, max: number): string {
  if (typeof v !== 'string' || !v.trim()) throw new HttpsError('invalid-argument', `ต้องระบุ ${field}`);
  return v.trim().slice(0, max);
}

function roomIdOf(data: unknown): string {
  const id = str((data as { roomId?: unknown })?.roomId, 'รหัสห้อง', 8).toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(id)) throw new HttpsError('invalid-argument', 'รหัสห้องไม่ถูกต้อง');
  return id;
}

/** Runs fn on the room inside a transaction. fn throws HttpsError to abort with a message. */
async function withRoom(roomId: string, fn: (room: Room) => Room | null): Promise<Room | null> {
  let failure: unknown = null;
  const res = await db()
    .ref(`rooms/${roomId}`)
    .transaction((room: Room | null) => {
      failure = null;
      if (room === null) return null; // may be a cold cache; the server will retry with real data
      try {
        return fn(room);
      } catch (e) {
        failure = e;
        return undefined; // abort
      }
    });
  if (failure) {
    if (failure instanceof HttpsError) throw failure;
    if (failure instanceof GameError) throw new HttpsError('failed-precondition', failure.message);
    throw failure;
  }
  if (!res.snapshot.exists()) throw new HttpsError('not-found', 'ไม่พบห้องนี้');
  return res.snapshot.val() as Room;
}

/** Let bots move until a human has to act or the game ends. */
function runBots(s: GameState): GameState {
  for (let i = 0; i < 500; i++) {
    const actor = currentActor(s);
    if (!actor || !getPlayer(s, actor).isBot) break;
    s = applyAction(s, actor, botAction(s, actor));
  }
  return s;
}

function writeGame(room: Room, s: GameState): Room {
  stampClock(s, Date.now());
  room.secret = { json: JSON.stringify(s) };
  room.public = { json: JSON.stringify(publicView(s)), seq: s.seq };
  room.private = {};
  for (const p of s.players) {
    if (!p.isBot) room.private[p.id] = { json: JSON.stringify(privateView(s, p.id)) };
  }
  room.meta.status = s.phase === 'over' ? 'over' : 'playing';
  return room;
}

// ---------------------------------------------------------------- lobby

/** Everyone in the lobby, in the order they came. */
const seatedIn = (room: Room) => Object.entries(room.lobby ?? {}).sort((a, b) => a[1].joinedAt - b[1].joinedAt);

export const createRoom = onCall(async (req) => {
  const uid = uidOf(req);
  // a room where the host hands out the roles: root only
  const cast = (req.data as { cast?: unknown })?.cast === true;
  if (cast) await requireRoot(req);
  const name = str((req.data as { name?: unknown })?.name, 'ชื่อ', 16);
  const timers = cleanTimers((req.data as { timers?: Partial<Timers> })?.timers);
  for (let attempt = 0; attempt < 10; attempt++) {
    const roomId = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    const room: Room = {
      meta: { host: uid, status: 'lobby', createdAt: Date.now(), timers, ...(cast ? { cast } : {}) },
      lobby: { [uid]: { name, isBot: false, joinedAt: Date.now() } },
    };
    const res = await db()
      .ref(`rooms/${roomId}`)
      .transaction((cur) => (cur === null ? room : undefined));
    if (res.committed) return { roomId };
  }
  throw new HttpsError('resource-exhausted', 'สร้างห้องไม่สำเร็จ ลองใหม่อีกครั้ง');
});

export const joinRoom = onCall(async (req) => {
  const uid = uidOf(req);
  const roomId = roomIdOf(req.data);
  const name = str((req.data as { name?: unknown })?.name, 'ชื่อ', 16);
  await withRoom(roomId, (room) => {
    const lobby = (room.lobby ??= {});
    if (lobby[uid]) {
      lobby[uid].name = name;
      return room;
    }
    if (room.meta.status !== 'lobby') throw new HttpsError('failed-precondition', 'เกมในห้องนี้เริ่มไปแล้ว');
    if (Object.keys(lobby).length >= MAX_PLAYERS) throw new HttpsError('failed-precondition', 'ห้องเต็มแล้ว');
    lobby[uid] = { name, isBot: false, joinedAt: Date.now() };
    return room;
  });
  return { ok: true };
});

export const addBot = onCall(async (req) => {
  const uid = uidOf(req);
  const roomId = roomIdOf(req.data);
  await withRoom(roomId, (room) => {
    if (room.meta.host !== uid) throw new HttpsError('permission-denied', 'เฉพาะเจ้าของห้อง');
    if (room.meta.status !== 'lobby') throw new HttpsError('failed-precondition', 'เกมเริ่มไปแล้ว');
    const lobby = (room.lobby ??= {});
    const entries = Object.values(lobby);
    if (entries.length >= MAX_PLAYERS) throw new HttpsError('failed-precondition', 'ห้องเต็มแล้ว');
    const used = new Set(entries.map((e) => e.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `ทหาร ${entries.length + 1}`;
    lobby[`bot_${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`] = { name, isBot: true, joinedAt: Date.now() };
    return room;
  });
  return { ok: true };
});

/** The host chooses one spy or two (it only matters from six players on). */
export const setSpies = onCall(async (req) => {
  const uid = uidOf(req);
  const roomId = roomIdOf(req.data);
  const spies = (req.data as { spies?: unknown })?.spies === 2 ? 2 : 1;
  await withRoom(roomId, (room) => {
    if (room.meta.host !== uid) throw new HttpsError('permission-denied', 'เฉพาะเจ้าของห้อง');
    if (room.meta.status !== 'lobby') throw new HttpsError('failed-precondition', 'เกมเริ่มไปแล้ว');
    room.meta.spies = spies;
    return room;
  });
  return { ok: true };
});

/** The host of a cast room gives a player (or bot) a role; without one it is left to chance. */
export const setRole = onCall(async (req) => {
  const uid = uidOf(req);
  const roomId = roomIdOf(req.data);
  const d = req.data as { playerId?: unknown; role?: unknown };
  const playerId = str(d.playerId, 'ผู้เล่น', 128);
  const role = d.role ? (d.role as Role) : null;
  if (role && !['ruler', 'loyal', 'rebel', 'spy'].includes(role)) throw new HttpsError('invalid-argument', 'บทบาทไม่ถูกต้อง');
  await withRoom(roomId, (room) => {
    if (room.meta.host !== uid || !room.meta.cast) throw new HttpsError('permission-denied', 'เฉพาะเจ้าของห้องกำหนดบทบาท');
    if (room.meta.status !== 'lobby') throw new HttpsError('failed-precondition', 'เกมเริ่มไปแล้ว');
    if (!room.lobby?.[playerId]) throw new HttpsError('not-found', 'ผู้เล่นคนนี้ไม่อยู่ในห้องแล้ว');
    room.cast = castRole(seatedIn(room).map(([id]) => id), room.cast, room.meta.spies, playerId, role);
    return room;
  });
  return { ok: true };
});

export const removePlayer = onCall(async (req) => {
  const uid = uidOf(req);
  const roomId = roomIdOf(req.data);
  const playerId = str((req.data as { playerId?: unknown })?.playerId, 'ผู้เล่น', 128);
  await withRoom(roomId, (room) => {
    if (room.meta.status !== 'lobby') throw new HttpsError('failed-precondition', 'เกมเริ่มไปแล้ว');
    if (playerId !== uid && room.meta.host !== uid) throw new HttpsError('permission-denied', 'เฉพาะเจ้าของห้อง');
    const lobby = room.lobby ?? {};
    delete lobby[playerId];
    room.lobby = lobby;
    if (room.cast) delete room.cast[playerId];
    if (playerId === room.meta.host) {
      const nextHost = Object.entries(lobby)
        .filter(([, e]) => !e.isBot)
        .sort((a, b) => a[1].joinedAt - b[1].joinedAt)[0];
      if (!nextHost) return null; // no humans left: delete the room
      room.meta.host = nextHost[0];
      // the roles were the old host's to give, and secret: without them it is an ordinary room
      delete room.meta.cast;
      delete room.cast;
    }
    return room;
  }).catch((e) => {
    // Deleting the room makes the snapshot empty; that's fine here.
    if (e instanceof HttpsError && e.code === 'not-found') return null;
    throw e;
  });
  return { ok: true };
});

export const startGame = onCall(async (req) => {
  const uid = uidOf(req);
  const roomId = roomIdOf(req.data);
  await withRoom(roomId, (room) => {
    if (room.meta.host !== uid) throw new HttpsError('permission-denied', 'เฉพาะเจ้าของห้อง');
    if (room.meta.status !== 'lobby') throw new HttpsError('failed-precondition', 'เกมเริ่มไปแล้ว');
    const seats = seatedIn(room).map(([id, e]) => ({ id, name: e.name, isBot: e.isBot }));
    if (seats.length < MIN_PLAYERS) throw new HttpsError('failed-precondition', `ต้องมีอย่างน้อย ${MIN_PLAYERS} คน`);
    const given = room.meta.cast ? { roles: fitCast(seats.map((x) => x.id), room.cast, room.meta.spies) } : { drawRoles: true };
    delete room.cast;
    const state = runBots(createGame(seats, Math.floor(Math.random() * 2 ** 31), { ...given, timers: room.meta.timers, spies: room.meta.spies }));
    return writeGame(room, state);
  });
  return { ok: true };
});

// ---------------------------------------------------------------- game moves

function parseAction(v: unknown): Action {
  const a = v as Action;
  if (!a || typeof a !== 'object') throw new HttpsError('invalid-argument', 'คำสั่งไม่ถูกต้อง');
  if (a.type === 'endPlay') return { type: 'endPlay' };
  if (a.type === 'drawRole' && Number.isInteger(a.index) && a.index >= 0 && a.index < 16) return { type: 'drawRole', index: a.index };
  if (a.type === 'pick' && typeof a.general === 'string' && a.general.length <= 32) return { type: 'pick', general: a.general };
  if (a.type === 'play' && Number.isInteger(a.cardId) && (a.target === undefined || typeof a.target === 'string')) {
    return { type: 'play', cardId: a.cardId, target: a.target };
  }
  if (a.type === 'respond' && Array.isArray(a.cardIds) && a.cardIds.length <= 20 && a.cardIds.every(Number.isInteger)) {
    return { type: 'respond', cardIds: a.cardIds, ...(a.pay === true ? { pay: true } : {}), ...(Number.isInteger(a.ask) ? { ask: a.ask as number } : {}) };
  }
  if (a.type === 'choose' && typeof a.id === 'string' && a.id.length <= 32) return { type: 'choose', id: a.id, ...(Number.isInteger(a.ask) ? { ask: a.ask as number } : {}) };
  if (
    a.type === 'skill' && typeof a.key === 'string' && a.key.length <= 32 &&
    Array.isArray(a.cardIds) && a.cardIds.length <= 20 && a.cardIds.every(Number.isInteger) &&
    (a.target === undefined || typeof a.target === 'string')
  ) {
    return { type: 'skill', key: a.key as typeof a.key, cardIds: a.cardIds, target: a.target };
  }
  throw new HttpsError('invalid-argument', 'คำสั่งไม่ถูกต้อง');
}

export const act = onCall(async (req) => {
  const uid = uidOf(req);
  const roomId = roomIdOf(req.data);
  const action = parseAction((req.data as { action?: unknown })?.action);
  const room = await withRoom(roomId, (room) => {
    if (room.meta.status !== 'playing' || !room.secret) throw new HttpsError('failed-precondition', 'ไม่มีเกมที่กำลังเล่น');
    const state = JSON.parse(room.secret.json) as GameState;
    return writeGame(room, runBots(applyAction(state, uid, action)));
  });
  // The move that ended the game files its record for the statistics page (keyed by room and start time,
  // so writing it twice changes nothing and a reused room code never overwrites an older game).
  if (room?.meta.status === 'over' && room.secret) {
    const s = JSON.parse(room.secret.json) as GameState;
    const id = `${roomId}-${s.startedAt ?? 0}`;
    const rec = gameRecord(s, id, 'online');
    if (rec) await db().ref(`stats/${id}`).set(rec);
  }
  return { ok: true };
});

// ---------------------------------------------------------------- accounts (root only)

/** Who am I: the account's display name, and whether it is the root. */
export const whoami = onCall(async (req) => {
  uidOf(req);
  return { root: await isRoot(req), owner: isOwner(req), name: String(req.auth!.token.name ?? '') };
});

interface UserRow {
  uid: string;
  username: string;
  email: string;
  name: string;
  disabled: boolean;
  root: boolean;
  /** The owner (ROOT_EMAIL): can't be changed from the screen. */
  owner: boolean;
  created: string;
  lastSignIn: string;
}

const usernameOf = (email = '') => (email.endsWith('@' + USER_DOMAIN) ? email.slice(0, -USER_DOMAIN.length - 1) : email);

export const adminListUsers = onCall(async (req): Promise<UserRow[]> => {
  await requireRoot(req);
  const rows: UserRow[] = [];
  let token: string | undefined;
  do {
    const page = await getAuth().listUsers(1000, token);
    for (const u of page.users) {
      if (!u.email) continue; // leftovers from the old anonymous sign-in
      rows.push({
        uid: u.uid,
        username: usernameOf(u.email),
        email: u.email,
        name: u.displayName ?? '',
        disabled: u.disabled,
        root: isOwnerEmail(u.email) || u.customClaims?.root === true,
        owner: isOwnerEmail(u.email),
        created: u.metadata.creationTime,
        lastSignIn: u.metadata.lastSignInTime ?? '',
      });
    }
    token = page.pageToken;
  } while (token);
  return rows.sort((a, b) => Number(b.owner) - Number(a.owner) || Number(b.root) - Number(a.root) || a.username.localeCompare(b.username));
});

function password(v: unknown): string {
  if (typeof v !== 'string' || v.length < 6 || v.length > 64) throw new HttpsError('invalid-argument', 'รหัสผ่านต้องยาว 6–64 ตัวอักษร');
  return v;
}

/** Nobody changes the owner from here; only the owner changes another root. */
async function mayEdit(req: CallableRequest, uid: string) {
  const u = await getAuth().getUser(uid);
  if (isOwnerEmail(u.email)) throw new HttpsError('failed-precondition', 'แก้บัญชีเจ้าของจากหน้านี้ไม่ได้');
  if (u.customClaims?.root === true && !isOwner(req)) throw new HttpsError('permission-denied', 'เฉพาะเจ้าของเท่านั้นที่แก้บัญชีผู้ดูแลคนอื่นได้');
}

export const adminCreateUser = onCall(async (req) => {
  await requireRoot(req);
  const d = (req.data ?? {}) as { username?: unknown; name?: unknown; password?: unknown };
  const username = str(d.username, 'ชื่อผู้ใช้', 20).toLowerCase();
  if (!/^[a-z0-9_.-]{3,20}$/.test(username)) {
    throw new HttpsError('invalid-argument', 'ชื่อผู้ใช้ใช้ได้แค่ a-z 0-9 . _ - ยาว 3–20 ตัว');
  }
  const name = typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 16) : username;
  try {
    const u = await getAuth().createUser({ email: `${username}@${USER_DOMAIN}`, password: password(d.password), displayName: name });
    return { uid: u.uid, username, name };
  } catch (e) {
    if ((e as { code?: string }).code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'ชื่อผู้ใช้นี้มีอยู่แล้ว');
    throw e;
  }
});

export const adminUpdateUser = onCall(async (req) => {
  await requireRoot(req);
  const d = (req.data ?? {}) as { uid?: unknown; password?: unknown; disabled?: unknown; name?: unknown };
  const uid = str(d.uid, 'uid', 128);
  await mayEdit(req, uid);
  const patch: { password?: string; disabled?: boolean; displayName?: string } = {};
  if (d.password !== undefined) patch.password = password(d.password);
  if (typeof d.disabled === 'boolean') patch.disabled = d.disabled;
  if (typeof d.name === 'string' && d.name.trim()) patch.displayName = d.name.trim().slice(0, 16);
  await getAuth().updateUser(uid, patch);
  // a disabled or re-keyed account is signed out everywhere
  if (patch.disabled || patch.password) await getAuth().revokeRefreshTokens(uid);
  return { ok: true };
});

export const adminDeleteUser = onCall(async (req) => {
  await requireRoot(req);
  const uid = str((req.data as { uid?: unknown })?.uid, 'uid', 128);
  await mayEdit(req, uid);
  await getAuth().deleteUser(uid);
  return { ok: true };
});

/** Owner only: make an account root (it can then add and manage members), or take that away. */
export const adminSetRoot = onCall(async (req) => {
  uidOf(req);
  if (!isOwner(req)) throw new HttpsError('permission-denied', 'เฉพาะเจ้าของเท่านั้นที่ตั้งผู้ดูแลได้');
  const d = (req.data ?? {}) as { uid?: unknown; root?: unknown };
  const uid = str(d.uid, 'uid', 128);
  if (typeof d.root !== 'boolean') throw new HttpsError('invalid-argument', 'root ต้องเป็น true/false');
  const u = await getAuth().getUser(uid);
  if (isOwnerEmail(u.email)) throw new HttpsError('failed-precondition', 'แก้บัญชีเจ้าของจากหน้านี้ไม่ได้');
  const claims = { ...(u.customClaims ?? {}) };
  if (d.root) claims.root = true;
  else delete claims.root;
  await getAuth().setCustomUserClaims(uid, claims);
  return { ok: true };
});
