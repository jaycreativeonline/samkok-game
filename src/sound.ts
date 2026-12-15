/**
 * Sound effects, made in the browser with the Web Audio API: no sound files to download.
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
  | 'lose';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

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
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') void ctx.resume();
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
  o.connect(g).connect(master!);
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
  s.connect(f).connect(g).connect(master!);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.02);
}

const lastAt: Partial<Record<Sfx, number>> = {};

export function sfx(kind: Sfx) {
  if (!soundOn()) return;
  unlock();
  if (!ctx || !master || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  // the same sound many times at once (a burst of draws) is just noise: space them out
  const gap = kind === 'draw' ? 0.07 : 0.03;
  if ((lastAt[kind] ?? -1) > now - gap) return;
  lastAt[kind] = now;
  const t = now + 0.005;
  switch (kind) {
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
