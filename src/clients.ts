import { onValue, ref } from 'firebase/database';
import {
  applyAction,
  botAction,
  combineView,
  createGame,
  stampClock,
  currentActor,
  getPlayer,
  playerView,
  type Action,
  type GameState,
  type PlayerView,
  type PrivateView,
  type PublicView,
} from '../shared/engine';
import { callFn, db, ensureSignedIn } from './firebase';
import { paced } from './speed';

export interface GameClient {
  subscribe(cb: (v: PlayerView) => void): void;
  send(action: Action): Promise<void>;
  close(): void;
}

const BOT_NAMES = ['อาเฉิง', 'เสี่ยวหลง', 'อาหมิง', 'อาฟง', 'เสี่ยวเหมย', 'อาไห่', 'อาจิ้ว'];

/** Single-player game against bots, entirely in the browser. */
export class LocalClient implements GameClient {
  private state: GameState;
  private cb: ((v: PlayerView) => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly me = 'you';
  /** Whether the last bot move did something visible (a silent pass needs no pause). */
  private lastVisible = true;

  constructor(players: number, name: string) {
    const seats = [{ id: this.me, name: name || 'คุณ', isBot: false }];
    for (let i = 1; i < players; i++) seats.push({ id: `bot${i}`, name: BOT_NAMES[i - 1], isBot: true });
    this.state = stampClock(createGame(seats, (Math.random() * 2 ** 31) | 0, { drawRoles: true }), Date.now());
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
    this.timer = setTimeout(() => {
      this.timer = null;
      const a = currentActor(this.state);
      if (!a || !getPlayer(this.state, a).isBot) return;
      const before = this.state.log[this.state.log.length - 1];
      this.state = stampClock(applyAction(this.state, a, botAction(this.state, a)), Date.now());
      this.lastVisible = this.state.log[this.state.log.length - 1] !== before;
      this.emit();
      this.scheduleBots();
    }, this.lastVisible ? paced(1300) : 150);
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
}

export async function createRoom(name: string): Promise<string> {
  await ensureSignedIn();
  const res = await callFn<{ roomId: string }>('createRoom', { name });
  return res.roomId;
}

export async function joinRoom(roomId: string, name: string): Promise<void> {
  await ensureSignedIn();
  await callFn('joinRoom', { roomId, name });
}

export const addBot = (roomId: string) => callFn('addBot', { roomId });
export const removePlayer = (roomId: string, playerId: string) => callFn('removePlayer', { roomId, playerId });
export const startGame = (roomId: string) => callFn('startGame', { roomId });

export function watchRoom(
  roomId: string,
  cb: (meta: RoomMeta | null, lobby: Record<string, LobbyEntry>) => void,
): () => void {
  let meta: RoomMeta | null | undefined;
  let lobby: Record<string, LobbyEntry> | undefined;
  // Only report once both parts have loaded, so a half-loaded room is never shown.
  const emit = () => {
    if (meta !== undefined && lobby !== undefined) cb(meta, lobby);
  };
  const onError = (e: Error) => console.error('watchRoom', e);
  const u1 = onValue(
    ref(db, `rooms/${roomId}/meta`),
    (s) => {
      meta = s.val();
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
  };
}
