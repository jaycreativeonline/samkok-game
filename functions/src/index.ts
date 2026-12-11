import { initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import {
  applyAction,
  botAction,
  createGame,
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
  meta: { host: string; status: 'lobby' | 'playing' | 'over'; createdAt: number };
  lobby?: Record<string, LobbyEntry>;
  public?: { json: string; seq: number };
  private?: Record<string, { json: string }>;
  secret?: { json: string };
}

const BOT_NAMES = ['อาเฉิง', 'เสี่ยวหลง', 'อาหมิง', 'อาฟง', 'เสี่ยวเหมย', 'อาไห่', 'อาจิ้ว'];
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function uidOf(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError('unauthenticated', 'กรุณาเข้าสู่ระบบ');
  return req.auth.uid;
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

export const createRoom = onCall(async (req) => {
  const uid = uidOf(req);
  const name = str((req.data as { name?: unknown })?.name, 'ชื่อ', 16);
  for (let attempt = 0; attempt < 10; attempt++) {
    const roomId = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    const room: Room = {
      meta: { host: uid, status: 'lobby', createdAt: Date.now() },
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
    if (playerId === room.meta.host) {
      const nextHost = Object.entries(lobby)
        .filter(([, e]) => !e.isBot)
        .sort((a, b) => a[1].joinedAt - b[1].joinedAt)[0];
      if (!nextHost) return null; // no humans left: delete the room
      room.meta.host = nextHost[0];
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
    const seats = Object.entries(room.lobby ?? {})
      .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
      .map(([id, e]) => ({ id, name: e.name, isBot: e.isBot }));
    if (seats.length < MIN_PLAYERS) throw new HttpsError('failed-precondition', `ต้องมีอย่างน้อย ${MIN_PLAYERS} คน`);
    const state = runBots(createGame(seats, Math.floor(Math.random() * 2 ** 31), { drawRoles: true }));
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
    return { type: 'respond', cardIds: a.cardIds };
  }
  if (a.type === 'choose' && typeof a.id === 'string' && a.id.length <= 32) return { type: 'choose', id: a.id };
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
  await withRoom(roomId, (room) => {
    if (room.meta.status !== 'playing' || !room.secret) throw new HttpsError('failed-precondition', 'ไม่มีเกมที่กำลังเล่น');
    const state = JSON.parse(room.secret.json) as GameState;
    return writeGame(room, runBots(applyAction(state, uid, action)));
  });
  return { ok: true };
});
