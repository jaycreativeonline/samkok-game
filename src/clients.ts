import { limitToLast, onValue, push, query, ref, serverTimestamp } from 'firebase/database';
import {
  applyAction,
  botAction,
  castRole,
  fitCast,
  combineView,
  createGame,
  sandboxGive,
  sandboxHeal,
  stampClock,
  type Cast,
  type Role,
  type SandboxSetup,
  currentActor,
  getPlayer,
  playerView,
  type Action,
  type GameState,
  type PlayerView,
  type PrivateView,
  type PublicView,
  type Timers,
} from '../shared/engine';
import { callFn, db, ensureSignedIn } from './firebase';
import { paced } from './speed';
import { fxActive, judgeShowing } from './pace';

export interface GameClient {
  subscribe(cb: (v: PlayerView) => void): void;
  send(action: Action): Promise<void>;
  close(): void;
  /** Table talk between the players, if this kind of game has it. */
  chat?: ChatChannel;
  /** A game against bots only: nobody else reads the screen, so empty-handed questions can be skipped. */
  solo?: boolean;
}

export interface ChatMsg {
  id: string;
  /** Player id of the sender (the same id the game uses). */
  uid: string;
  text: string;
  t: number;
}
export interface ChatChannel {
  /** Calls back with the latest messages, oldest first; returns an unsubscribe function. */
  subscribe(cb: (msgs: ChatMsg[]) => void): () => void;
  send(text: string): Promise<void>;
}

/** Chat that only lives in this browser (games against bots). */
function localChat(uid: string): ChatChannel {
  const msgs: ChatMsg[] = [];
  const subs = new Set<(m: ChatMsg[]) => void>();
  return {
    subscribe(cb) {
      subs.add(cb);
      cb(msgs.slice());
      return () => subs.delete(cb);
    },
    async send(text) {
      msgs.push({ id: `${Date.now()}-${msgs.length}`, uid, text, t: Date.now() });
      subs.forEach((cb) => cb(msgs.slice()));
    },
  };
}

const BOT_NAMES = ['อาเฉิง', 'เสี่ยวหลง', 'อาหมิง', 'อาฟง', 'เสี่ยวเหมย', 'อาไห่', 'อาจิ้ว'];

/** Single-player game against bots, entirely in the browser. */
export class LocalClient implements GameClient {
  private state: GameState;
  private cb: ((v: PlayerView) => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly me = 'you';
  readonly chat = localChat('you');
  readonly solo = true;
  /** Whether the last bot move did something visible (a silent pass needs no pause). */
  private lastVisible = true;

  /** Test mode tools (only in a test game). Seats are 'you', 'bot1', 'bot2'… */
  readonly sandbox: { give(def: string): void; heal(): void; passive: boolean } | null = null;

  constructor(players: number, name: string, spies = 1, test?: { setup: SandboxSetup; passive: boolean }, roles?: Cast) {
    const seats = [{ id: this.me, name: name || 'คุณ', isBot: false }];
    for (let i = 1; i < players; i++) seats.push({ id: `bot${i}`, name: BOT_NAMES[i - 1], isBot: true });
    const opts = test ? { sandbox: test.setup, spies } : roles ? { roles, spies } : { drawRoles: true, spies };
    this.state = stampClock(createGame(seats, (Math.random() * 2 ** 31) | 0, opts), Date.now());
    if (test) {
      const self = this;
      this.sandbox = {
        passive: test.passive,
        give(def: string) {
          self.state = sandboxGive(self.state, self.me, def);
          self.emit();
        },
        heal() {
          self.state = sandboxHeal(self.state, self.me);
          self.emit();
        },
      };
    }
  }

  subscribe(cb: (v: PlayerView) => void) {
    this.cb = cb;
    this.emit();
    this.scheduleBots();
  }

  async send(action: Action) {
    this.state = stampClock(applyAction(this.state, this.me, action), Date.now());
    this.lastVisible = true;
    this.emit();
    this.scheduleBots();
  }

  close() {
    if (this.timer) clearTimeout(this.timer);
    this.cb = null;
  }

  private emit() {
    this.cb?.(playerView(this.state, this.me));
  }

  private scheduleBots() {
    if (this.timer) clearTimeout(this.timer);
    const actor = currentActor(this.state);
    if (!actor || !getPlayer(this.state, actor).isBot) return;
    const started = Date.now();
    const go = () => {
      this.timer = null;
      const a = currentActor(this.state);
      if (!a || !getPlayer(this.state, a).isBot) return;
      // wait for the last move to finish playing out on screen (but never forever), and always for a judgment
      if ((fxActive() && Date.now() - started < 9000) || judgeShowing()) {
        this.timer = setTimeout(go, 150);
        return;
      }
      const before = this.state.log[this.state.log.length - 1];
      // test mode with idle bots: they answer questions but play nothing on their own turn
      const s = this.state;
      const idle = this.sandbox?.passive && !s.prompt && s.stack.length === 0 && s.phase === 'play' && s.players[s.current].id === a;
      const move = idle ? ({ type: 'endPlay' } as Action) : botAction(s, a);
      this.state = stampClock(applyAction(s, a, move), Date.now());
      this.lastVisible = this.state.log[this.state.log.length - 1] !== before;
      this.emit();
      this.scheduleBots();
    };
    this.timer = setTimeout(go, this.lastVisible ? paced(1100) : 150);
  }
}

/** Online game: state lives in Realtime Database, moves go through Cloud Functions. */
export class OnlineClient implements GameClient {
  private unsubs: (() => void)[] = [];
  private pub: PublicView | null = null;
  private priv: PrivateView | null = null;

  constructor(
    private roomId: string,
    private uid: string,
  ) {}

  subscribe(cb: (v: PlayerView) => void) {
    const update = () => {
      if (this.pub && this.priv) cb(combineView(this.pub, this.priv, this.uid));
    };
    this.unsubs.push(
      onValue(ref(db, `rooms/${this.roomId}/public`), (snap) => {
        const v = snap.val();
        this.pub = v ? (JSON.parse(v.json) as PublicView) : null;
        update();
      }),
      onValue(ref(db, `rooms/${this.roomId}/private/${this.uid}`), (snap) => {
        const v = snap.val();
        this.priv = v ? (JSON.parse(v.json) as PrivateView) : null;
        update();
      }),
    );
  }

  async send(action: Action) {
    await callFn('act', { roomId: this.roomId, action });
  }

  /** Room chat: anyone seated in the room writes straight to chats/<roomId> (checked by the database rules). */
  readonly chat: ChatChannel = {
    subscribe: (cb) =>
      onValue(
        query(ref(db, `chats/${this.roomId}`), limitToLast(60)),
        (snap) => {
          const out: ChatMsg[] = [];
          snap.forEach((c) => {
            const m = c.val();
            if (m && typeof m.text === 'string') out.push({ id: c.key!, uid: m.uid, text: m.text, t: m.t ?? 0 });
          });
          cb(out);
        },
        (e) => console.error('chat', e),
      ),
    send: async (text) => {
      await push(ref(db, `chats/${this.roomId}`), { uid: this.uid, text, t: serverTimestamp() });
    },
  };

  close() {
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
  }
}

// ---------------------------------------------------------------- lobby

export interface LobbyEntry {
  name: string;
  isBot: boolean;
  joinedAt: number;
}

export interface RoomMeta {
  host: string;
  status: 'lobby' | 'playing' | 'over';
  createdAt: number;
  timers?: Timers;
  /** 1 (or missing) or 2 spies, chosen by the host. */
  spies?: number;
  /** The host hands out the roles. */
  cast?: boolean;
}

export async function createRoom(name: string, timers: Timers, cast = false): Promise<string> {
  await ensureSignedIn();
  const res = await callFn<{ roomId: string }>('createRoom', { name, timers, cast });
  return res.roomId;
}

export async function joinRoom(roomId: string, name: string): Promise<void> {
  await ensureSignedIn();
  await callFn('joinRoom', { roomId, name });
}

/** What the lobby screen needs from a room: the real one on the server, or a stand-in in the preview. */
export interface RoomApi {
  uid: string;
  addBot(): Promise<unknown>;
  removePlayer(playerId: string): Promise<unknown>;
  setSpies(spies: number): Promise<unknown>;
  /** Rooms where the host hands out the roles: null leaves it to chance. */
  setRole(playerId: string, role: Role | null): Promise<unknown>;
  start(): Promise<unknown>;
  watch(cb: WatchCb): () => void;
  /** The game, once it has started. */
  open(): GameClient;
}
type WatchCb = (meta: RoomMeta | null, lobby: Record<string, LobbyEntry>, cast: Cast) => void;

export const serverRoom = (roomId: string, uid: string): RoomApi => ({
  uid,
  addBot: () => callFn('addBot', { roomId }),
  removePlayer: (playerId) => callFn('removePlayer', { roomId, playerId }),
  setSpies: (spies) => callFn('setSpies', { roomId, spies }),
  setRole: (playerId, role) => callFn('setRole', { roomId, playerId, role }),
  start: () => callFn('startGame', { roomId }),
  watch: (cb) => watchRoom(roomId, uid, cb),
  open: () => new OnlineClient(roomId, uid),
});

/** The preview has no server: a cast room with only you and bots in it, played in the browser. */
export function mockCastRoom(name: string, timers: Timers): RoomApi {
  const uid = 'you';
  const meta: RoomMeta = { host: uid, status: 'lobby', createdAt: Date.now(), timers, spies: 1, cast: true };
  let bots = 0; // they are called bot1, bot2… in the order they came, as in a game against bots
  let cast: Cast = {};
  let cb: WatchCb | null = null;
  const ids = () => [uid, ...Array.from({ length: bots }, (_, i) => `bot${i + 1}`)];
  const tell = () => {
    const seat = (id: string, i: number): [string, LobbyEntry] => [id, { name: i ? BOT_NAMES[i - 1] : name, isBot: i > 0, joinedAt: i }];
    cb?.({ ...meta }, Object.fromEntries(ids().map(seat)), { ...cast });
  };
  return {
    uid,
    addBot: async () => {
      if (bots < BOT_NAMES.length) bots++;
      tell();
    },
    removePlayer: async (id) => {
      if (id === uid) return;
      // the bots behind it move up a place, and keep their roles
      const order = ids().filter((x) => x !== id);
      const roles = order.map((x) => cast[x]);
      bots--;
      cast = {};
      ids().forEach((x, i) => roles[i] && (cast[x] = roles[i]));
      tell();
    },
    setSpies: async (n) => {
      meta.spies = n;
      tell();
    },
    setRole: async (id, role) => {
      cast = castRole(ids(), cast, meta.spies, id, role);
      tell();
    },
    start: async () => {
      meta.status = 'playing';
      tell();
    },
    watch: (f) => {
      cb = f;
      tell();
      return () => (cb = null);
    },
    open: () => new LocalClient(bots + 1, name, meta.spies, undefined, fitCast(ids(), cast, meta.spies)),
  };
}

function watchRoom(roomId: string, uid: string, cb: WatchCb): () => void {
  let meta: RoomMeta | null | undefined;
  let lobby: Record<string, LobbyEntry> | undefined;
  // Only report once both parts have loaded, so a half-loaded room is never shown.
  let cast: Cast = {};
  const emit = () => {
    if (meta !== undefined && lobby !== undefined) cb(meta, lobby, cast);
  };
  const onError = (e: Error) => console.error('watchRoom', e);
  // who gets which role: only the host of such a room may read it
  let u3: (() => void) | null = null;
  const watchCast = () => {
    if (u3 || !meta?.cast || meta.host !== uid || meta.status !== 'lobby') return;
    u3 = onValue(
      ref(db, `rooms/${roomId}/cast`),
      (s) => {
        cast = s.val() ?? {};
        emit();
      },
      onError,
    );
  };
  const u1 = onValue(
    ref(db, `rooms/${roomId}/meta`),
    (s) => {
      meta = s.val();
      watchCast();
      emit();
    },
    onError,
  );
  const u2 = onValue(
    ref(db, `rooms/${roomId}/lobby`),
    (s) => {
      lobby = s.val() ?? {};
      emit();
    },
    onError,
  );
  return () => {
    u1();
    u2();
    u3?.();
  };
}
