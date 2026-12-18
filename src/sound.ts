/**
 * Sound effects. Each one plays a recorded file from public/sounds when it has loaded; until then, or when a
 * file is missing, the browser makes a stand-in sound with the Web Audio API.
 * The player can mute them; the choice is saved in this browser.
 */
export type Sfx =
  | 'strike'
  | 'guard'
  | 'damage'
  | 'heal'
  | 'die'
  | 'tactic'
  | 'nullify'
  | 'judgeGood'
  | 'judgeBad'
  | 'draw'
  | 'myTurn'
  | 'turn'
  | 'ask'
  | 'click'
  | 'win'
  | 'lose'
  | 'poison'
  | 'lightning'
  | 'confine'
  | 'flip'
  | 'chat'
  | 'sabotage'
  | 'raid'
  | 'duel'
  | 'volley'
  | 'barbarian'
  | 'supply'
  | 'feast'
  | 'alliance';

/** The file each sound plays (public/sounds/<name>.mp3), where it is not named the same as the sound. */
const FILE: Partial<Record<Sfx, string>> = { judgeGood: 'judge-good', judgeBad: 'judge-bad', myTurn: 'my-turn' };
/** Sounds with no stand-in of their own use this one's until their file has loaded. */
const STAND_IN: Partial<Record<Sfx, Sfx>> = {
  poison: 'tactic',
  lightning: 'judgeBad',
  confine: 'judgeBad',
  flip: 'draw',
  chat: 'click',
  sabotage: 'tactic',
  raid: 'tactic',
  duel: 'tactic',
  volley: 'tactic',
  barbarian: 'tactic',
  supply: 'tactic',
  feast: 'tactic',
  alliance: 'tactic',
};
/** Every recorded file there is. */
const FILES = [
  'strike', 'guard', 'damage', 'heal', 'die', 'tactic', 'nullify', 'judge-good', 'judge-bad', 'draw', 'my-turn', 'click',
  'win', 'lose', 'poison', 'lightning', 'confine', 'flip', 'chat', 'sabotage', 'raid', 'duel', 'volley', 'barbarian',
  'supply', 'feast', 'alliance', 'equip', 'horse', 'w-blade', 'w-thunder', 'w-blood', 'w-polearm', 'w-bow', 'w-repeater',
  'a-leather', 'a-rattan', 'a-iron',
];

/** Sound groups, each with its own volume in the sound settings. */
export type SoundGroup = 'battle' | 'tactic' | 'cards' | 'alert';
export const GROUPS: { key: SoundGroup; name: string; hint: string; sample: Sfx }[] = [
  { key: 'battle', name: 'การต่อสู้', hint: 'โจมตี ป้องกัน บาดเจ็บ อาวุธ เกราะ', sample: 'strike' },
  { key: 'tactic', name: 'การ์ดกลยุทธ์', hint: 'กลยุทธ์ ยับยั้ง จั่วตัดสิน', sample: 'barbarian' },
  { key: 'cards', name: 'การ์ดและปุ่ม', hint: 'จั่วการ์ด พลิกการ์ด สวมอุปกรณ์ กดปุ่ม', sample: 'draw' },
  { key: 'alert', name: 'แจ้งเตือน', hint: 'ถึงตาคุณ คำถาม แชท แพ้ชนะ', sample: 'myTurn' },
];
const GROUP_OF: Partial<Record<Sfx, SoundGroup>> = {
  strike: 'battle', guard: 'battle', damage: 'battle', heal: 'battle', die: 'battle',
  draw: 'cards', flip: 'cards', click: 'cards',
  myTurn: 'alert', turn: 'alert', ask: 'alert', chat: 'alert', win: 'alert', lose: 'alert',
};
const groupOf = (k: Sfx): SoundGroup => GROUP_OF[k] ?? 'tactic';

export type SoundSettings = { on: boolean; master: number } & Record<SoundGroup, number>;
const DEFAULTS: Omit<SoundSettings, 'on'> = { master: 0.8, battle: 1, tactic: 1, cards: 1, alert: 1 };
const clamp01 = (n: unknown, d: number) => (typeof n === 'number' && isFinite(n) ? Math.min(1, Math.max(0, n)) : d);
export function soundSettings(): SoundSettings {
  let saved: Record<string, unknown> = {};
  try {
    saved = JSON.parse(localStorage.getItem('soundLevels') ?? '{}') as Record<string, unknown>;
  } catch {
    /* keep defaults */
  }
  const s = { on: soundOn() } as SoundSettings;
  for (const k of Object.keys(DEFAULTS) as (keyof typeof DEFAULTS)[]) s[k] = clamp01(saved[k], DEFAULTS[k]);
  return s;
}
export function setSoundLevel(key: keyof typeof DEFAULTS, value: number) {
  const s = soundSettings();
  const { on: _on, ...levels } = s;
  void _on;
  levels[key] = clamp01(value, DEFAULTS[key]);
  localStorage.setItem('soundLevels', JSON.stringify(levels));
  applyLevels();
}
export function resetSoundLevels() {
  localStorage.removeItem('soundLevels');
  applyLevels();
}
/** Plays a group's sample, for the settings screen. */
export function testGroup(g: SoundGroup) {
  sfx(GROUPS.find((x) => x.key === g)!.sample, true);
}

/** The sound of a tactic card being used. */
export function tacticSfx(kind?: string): Sfx {
  switch (kind) {
    case 'sabotage':
    case 'raid':
    case 'duel':
    case 'volley':
    case 'barbarian':
    case 'supply':
    case 'feast':
    case 'alliance':
    case 'poison':
    case 'confine':
      return kind;
    default:
      return 'tactic';
  }
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let fileBus: GainNode | null = null;
/** Per-group volume: one gain for made-up sounds (into master) and one for recorded files (into fileBus). */
const synthGain = new Map<SoundGroup, GainNode>();
const fileGain = new Map<SoundGroup, GainNode>();
/** Where tone() and noise() send their sound: the group of the sound being made. */
let dest: AudioNode | null = null;

function applyLevels() {
  if (!ctx || !master || !fileBus) return;
  const s = soundSettings();
  master.gain.value = 0.55 * s.master;
  fileBus.gain.value = s.master;
  for (const g of GROUPS) {
    synthGain.get(g.key)!.gain.value = s[g.key];
    fileGain.get(g.key)!.gain.value = s[g.key];
  }
}
const buffers = new Map<string, AudioBuffer>();
let loading = false;

/** Loads every recorded sound once, in the background. */
function loadFiles() {
  if (loading || !ctx) return;
  loading = true;
  const c = ctx;
  for (const name of FILES) {
    fetch(`${import.meta.env.BASE_URL}sounds/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => c.decodeAudioData(data))
      .then((buf) => void buffers.set(name, buf))
      .catch(() => {}); // a missing file keeps its stand-in
  }
}

/** Plays a recorded sound; false when it has not loaded. */
function playFile(name: string, group: SoundGroup, at = 0): boolean {
  const buf = buffers.get(name);
  if (!buf || !ctx || !fileBus) return false;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.connect(fileGain.get(group) ?? fileBus);
  s.start(ctx.currentTime + at);
  return true;
}

export function soundOn(): boolean {
  return localStorage.getItem('sound') !== 'off';
}
export function setSoundOn(on: boolean) {
  localStorage.setItem('sound', on ? 'on' : 'off');
  if (on) unlock();
}

/** Browsers only let sound start after a tap or click: call this from one. */
export function unlock() {
  if (!soundOn()) return;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp).connect(ctx.destination);
      // recorded files are levelled already: they skip the compressor, which would make them louder
      fileBus = ctx.createGain();
      fileBus.gain.value = 1;
      fileBus.connect(ctx.destination);
      for (const g of GROUPS) {
        const a = ctx.createGain();
        a.connect(master);
        synthGain.set(g.key, a);
        const b = ctx.createGain();
        b.connect(fileBus);
        fileGain.set(g.key, b);
      }
      applyLevels();
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') void ctx.resume();
    loadFiles();
  } catch {
    ctx = null;
  }
}

/** A tone: frequency glides from f0 to f1 with a quick attack and a decay. */
function tone(t: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine') {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest ?? master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** Filtered noise: swooshes, thuds and card flicks. */
function noise(t: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1 = f0, q = 1) {
  const c = ctx!;
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(dest ?? master!);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

const lastAt: Partial<Record<Sfx, number>> = {};

export function sfx(kind: Sfx, test = false) {
  if (!soundOn()) return;
  unlock();
  if (!ctx || !master || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  // the same sound many times at once (a burst of draws) is just noise: space them out
  const gap = test ? 0.25 : kind === 'draw' ? 0.07 : 0.03;
  if ((lastAt[kind] ?? -1) > now - gap) return;
  lastAt[kind] = now;
  const group = groupOf(kind);
  if (playFile(FILE[kind] ?? kind, group)) return;
  dest = synthGain.get(group) ?? master;
  const t = now + 0.005;
  switch (STAND_IN[kind] ?? kind) {
    case 'strike':
      noise(t, 0.22, 0.5, 'bandpass', 900, 3500, 2); // swoosh
      tone(t + 0.16, 1400, 700, 0.18, 0.18, 'triangle'); // steel
      noise(t + 0.16, 0.08, 0.35, 'highpass', 3000);
      break;
    case 'guard':
      tone(t, 420, 380, 0.35, 0.3, 'square');
      tone(t, 630, 600, 0.3, 0.12, 'triangle');
      noise(t, 0.06, 0.4, 'bandpass', 2500, 2500, 3);
      break;
    case 'damage':
      tone(t, 160, 45, 0.35, 0.7);
      noise(t, 0.18, 0.45, 'lowpass', 900, 200);
      break;
    case 'heal':
      [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.08, f, f, 0.35, 0.18, 'sine'));
      break;
    case 'die':
      tone(t, 110, 70, 1.6, 0.5, 'triangle');
      tone(t, 165, 100, 1.4, 0.2, 'sine');
      noise(t, 0.4, 0.25, 'lowpass', 400, 80);
      break;
    case 'tactic':
      [660, 880, 1175, 1568].forEach((f, i) => tone(t + i * 0.05, f, f * 1.01, 0.3, 0.12, 'triangle'));
      noise(t, 0.4, 0.08, 'highpass', 5000);
      break;
    case 'nullify':
      tone(t, 900, 220, 0.3, 0.22, 'sawtooth');
      noise(t, 0.15, 0.15, 'bandpass', 1500, 400, 2);
      break;
    case 'judgeGood':
      noise(t, 0.05, 0.3, 'highpass', 3000);
      tone(t + 0.05, 784, 784, 0.25, 0.15);
      tone(t + 0.13, 1175, 1175, 0.35, 0.15);
      break;
    case 'judgeBad':
      noise(t, 0.05, 0.3, 'highpass', 3000);
      tone(t + 0.05, 392, 370, 0.25, 0.18, 'triangle');
      tone(t + 0.15, 277, 262, 0.4, 0.18, 'triangle');
      break;
    case 'draw':
      noise(t, 0.09, 0.22, 'bandpass', 2500, 5000, 1.5);
      break;
    case 'myTurn':
      // war drum and a horn call
      tone(t, 120, 55, 0.3, 0.7);
      tone(t + 0.18, 120, 55, 0.3, 0.6);
      tone(t + 0.36, 294, 294, 0.55, 0.14, 'sawtooth');
      tone(t + 0.36, 440, 440, 0.55, 0.08, 'sawtooth');
      break;
    case 'turn':
      tone(t, 110, 60, 0.22, 0.35);
      break;
    case 'ask':
      tone(t, 988, 988, 0.12, 0.2, 'square');
      tone(t + 0.13, 1319, 1319, 0.18, 0.18, 'square');
      break;
    case 'click':
      noise(t, 0.03, 0.15, 'highpass', 2500);
      break;
    case 'win':
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(t + i * 0.12, f, f, 0.5, 0.18, 'triangle'));
      tone(t, 130, 65, 0.4, 0.6);
      break;
    case 'lose':
      [392, 349, 311, 262].forEach((f, i) => tone(t + i * 0.22, f, f * 0.98, 0.5, 0.18, 'triangle'));
      tone(t + 0.8, 98, 60, 1.2, 0.4);
      break;
  }
}

/** What kind of weapon or armor a card is, for its sound and look. */
export type GearStyle = 'blade' | 'thunder' | 'blood' | 'polearm' | 'bow' | 'repeater' | 'leather' | 'rattan' | 'iron' | 'horse';
export function gearStyle(def?: string): GearStyle | null {
  switch (def) {
    case 'ironSword':
      return 'blade';
    case 'thunderSword':
      return 'thunder';
    case 'bloodSword':
      return 'blood';
    case 'longSpear':
    case 'piercer':
      return 'polearm';
    case 'greatBow':
    case 'veilBow':
      return 'bow';
    case 'repeater':
      return 'repeater';
    case 'rhinoArmor':
      return 'leather';
    case 'rattan':
      return 'rattan';
    case 'ironShield':
      return 'iron';
    case 'warHorse':
    case 'swiftHorse':
    case 'thunderHorse':
      return 'horse';
    default:
      return null;
  }
}

/**
 * The sound of a weapon or armor at work. `strike`: an attack with this weapon; `guard`: a blow stopped by
 * this armor; `equip`: putting it on.
 */
export function gearSfx(def: string | undefined, mode: 'strike' | 'guard' | 'equip'): boolean {
  const style = gearStyle(def);
  if (!style || !soundOn()) return false;
  unlock();
  if (!ctx || !master || ctx.state !== 'running') return true;
  const file = mode === 'equip' ? (style === 'horse' ? 'horse' : 'equip') : mode === 'guard' || ['leather', 'rattan', 'iron'].includes(style) ? `a-${style}` : `w-${style}`;
  const group: SoundGroup = mode === 'equip' ? 'cards' : 'battle';
  if (playFile(file, group)) return true;
  dest = synthGain.get(group) ?? master;
  const t = ctx.currentTime + 0.005;
  if (mode === 'equip') {
    // a buckle and a short shine
    noise(t, 0.05, 0.3, 'bandpass', 2200, 2200, 4);
    noise(t + 0.08, 0.05, 0.25, 'bandpass', 3000, 3000, 4);
    if (style === 'horse') {
      tone(t + 0.12, 300, 180, 0.12, 0.25, 'triangle');
      tone(t + 0.3, 300, 180, 0.12, 0.25, 'triangle');
    } else [880, 1319].forEach((f, i) => tone(t + 0.14 + i * 0.07, f, f, 0.3, 0.1, 'triangle'));
    return true;
  }
  switch (style) {
    case 'blade':
      noise(t, 0.2, 0.5, 'bandpass', 1200, 4500, 2);
      tone(t + 0.15, 2100, 1900, 0.5, 0.14, 'triangle'); // ringing steel
      tone(t + 0.15, 3150, 2950, 0.35, 0.06, 'sine');
      break;
    case 'thunder':
      noise(t, 0.18, 0.45, 'bandpass', 1200, 4500, 2);
      noise(t + 0.14, 0.35, 0.5, 'highpass', 4000, 1500); // crackle
      tone(t + 0.14, 90, 40, 0.5, 0.5, 'sawtooth');
      break;
    case 'blood':
      noise(t, 0.22, 0.5, 'bandpass', 900, 3000, 2);
      tone(t + 0.16, 140, 60, 0.4, 0.6); // heavy, wet thud
      noise(t + 0.16, 0.2, 0.4, 'lowpass', 700, 150);
      break;
    case 'polearm':
      noise(t, 0.32, 0.55, 'bandpass', 400, 1600, 1.5); // a long heavy whoosh
      tone(t + 0.28, 220, 110, 0.25, 0.5, 'triangle'); // thrust lands
      noise(t + 0.28, 0.08, 0.4, 'highpass', 2500);
      break;
    case 'bow':
      tone(t, 180, 120, 0.35, 0.35, 'triangle'); // string twang
      tone(t, 360, 240, 0.25, 0.12, 'sawtooth');
      noise(t + 0.05, 0.35, 0.3, 'bandpass', 3500, 1200, 6); // arrow whistle
      noise(t + 0.4, 0.06, 0.45, 'lowpass', 1500, 400); // arrow hits
      break;
    case 'repeater':
      for (let i = 0; i < 3; i++) {
        noise(t + i * 0.09, 0.03, 0.4, 'highpass', 3500); // click
        noise(t + i * 0.09 + 0.02, 0.12, 0.25, 'bandpass', 4000, 1500, 5); // thwip
      }
      break;
    case 'leather':
      tone(t, 150, 90, 0.25, 0.55); // a dull leather thud
      noise(t, 0.15, 0.4, 'lowpass', 600, 200);
      break;
    case 'rattan':
      [0, 0.07].forEach((d) => noise(t + d, 0.05, 0.5, 'bandpass', 900, 700, 8)); // woven wood clacks
      tone(t, 330, 300, 0.2, 0.15, 'square');
      break;
    case 'iron':
      // a bell-like clang: tones that are not in tune with each other
      [523, 1397, 2240, 3020].forEach((f, i) => tone(t, f, f * 0.995, 0.9 - i * 0.15, 0.13, i ? 'sine' : 'triangle'));
      noise(t, 0.05, 0.5, 'highpass', 3000);
      break;
    default:
      return false;
  }
  return true;
}

// any tap, from the menu on, opens the sound and starts loading the files, so they are ready when a game starts
window.addEventListener('pointerdown', () => unlock(), { passive: true });
