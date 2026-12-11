/** How fast bot moves and the action log play out. Saved in this browser. */
export type Speed = 'slow' | 'normal' | 'fast';

export const SPEED_LABEL: Record<Speed, string> = { slow: 'ช้า', normal: 'ปกติ', fast: 'เร็ว' };
const FACTOR: Record<Speed, number> = { slow: 1.7, normal: 1, fast: 0.45 };

export function getSpeed(): Speed {
  const v = localStorage.getItem('speed');
  return v === 'slow' || v === 'fast' ? v : 'normal';
}

export function setSpeed(v: Speed) {
  localStorage.setItem('speed', v);
}

/** Milliseconds scaled by the current speed. */
export const paced = (ms: number) => Math.round(ms * FACTOR[getSpeed()]);
