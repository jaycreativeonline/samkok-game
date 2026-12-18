/**
 * A small particle painter for the battle effects: fire, sparks and ink, drawn on a short-lived canvas over
 * one player's plaque. Painted, not emoji, so they look the same on every phone and computer.
 */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** ms lived, and ms it lives */
  age: number;
  life: number;
  size: number;
  /** how much the size grows over its life (1 = stays the same) */
  grow: number;
  /** pull down per second (negative floats up) */
  gravity: number;
  /** speed kept per second */
  drag: number;
  kind: 'fire' | 'glow' | 'ember' | 'smoke' | 'spark' | 'ink' | 'petal' | 'grain' | 'dust' | 'chip' | 'mote' | 'blood';
  /** rgb for kinds that take a colour */
  rgb?: string;
  spin?: number;
  seed: number;
}

type Add = (p: Partial<Particle> & Pick<Particle, 'kind'>) => void;

interface Burst {
  /** How long new particles keep coming (ms). */
  emitFor: number;
  /** Called every frame while emitting: t is ms since the start, w/h the plaque's size, origin at its centre. */
  emit: (add: Add, t: number, w: number, h: number) => void;
  /** Extra room around the plaque, in px, so sparks can fly out of it. */
  pad?: number;
  delay?: number;
  /** Keep everything inside the plaque (corner radius in px). */
  clip?: number;
  /** Extra class for the canvas (a soft blur for ink). */
  cls?: string;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Paints a burst of particles over a rect; returns how long it lasts. */
export function particles(layer: HTMLElement, r: DOMRect, b: Burst): number {
  const pad = b.pad ?? 80;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = r.width + pad * 2;
  const ch = r.height + pad * 2;
  const cv = document.createElement('canvas');
  cv.className = `fx-canvas ${b.cls ?? ''}`;
  cv.width = Math.round(cw * dpr);
  cv.height = Math.round(ch * dpr);
  Object.assign(cv.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${cw}px`, height: `${ch}px` });
  const g = cv.getContext('2d');
  if (!g) return 0;
  g.scale(dpr, dpr);
  const ps: Particle[] = [];
  const add: Add = (p) =>
    ps.push({ x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 800, size: 6, grow: 1, gravity: 0, drag: 1, seed: Math.random(), ...p });

  let start = 0;
  let prev = 0;
  const frame = (now: number) => {
    if (!start) {
      start = prev = now;
      layer.appendChild(cv);
    }
    const t = now - start;
    const dt = Math.min(50, now - prev) / 1000;
    prev = now;
    if (t < b.emitFor) b.emit(add, t, r.width, r.height);
    g.clearRect(0, 0, cw, ch);
    g.save();
    if (b.clip !== undefined) {
      g.beginPath();
      g.roundRect(pad, pad, r.width, r.height, b.clip);
      g.clip();
    }
    // smoke and ink first, glowing things on top
    for (const pass of [0, 1] as const) {
      g.globalCompositeOperation = pass ? 'lighter' : 'source-over';
      for (const p of ps) {
        const glowing = p.kind === 'fire' || p.kind === 'glow' || p.kind === 'ember' || p.kind === 'spark' || p.kind === 'mote';
        if (glowing !== !!pass) continue;
        draw(g, p, pad + r.width / 2, pad + r.height / 2);
      }
    }
    g.restore();
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.age += dt * 1000;
      if (p.age >= p.life) {
        ps.splice(i, 1);
        continue;
      }
      const k = Math.pow(p.drag, dt);
      p.vx *= k;
      p.vy = p.vy * k + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (t < b.emitFor || ps.length) requestAnimationFrame(frame);
    else cv.remove();
  };
  setTimeout(() => requestAnimationFrame(frame), b.delay ?? 0);
  return (b.delay ?? 0) + b.emitFor;
}

function draw(g: CanvasRenderingContext2D, p: Particle, ox: number, oy: number) {
  const f = p.age / p.life; // 0 → 1
  const x = ox + p.x;
  const y = oy + p.y;
  const s = p.size * (1 + (p.grow - 1) * f);
  switch (p.kind) {
    case 'fire': {
      // a tongue of flame, taller than wide: white-yellow at the root, orange, then a dark red that fades
      const a = f < 0.12 ? f / 0.12 : 1 - (f - 0.12) / 0.88;
      const hot = Math.max(0, 1 - f * 2);
      g.save();
      g.translate(x, y);
      g.rotate(Math.max(-0.5, Math.min(0.5, p.vx / 300)));
      g.scale(0.65, 1.7);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, s);
      grad.addColorStop(0, `rgba(255,${Math.round(200 + 55 * hot)},${Math.round(150 * hot)},${0.85 * a})`);
      grad.addColorStop(0.4, `rgba(255,${Math.round(100 + 70 * hot)},15,${0.6 * a})`);
      grad.addColorStop(1, 'rgba(150,25,0,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, s, 0, Math.PI * 2);
      g.fill();
      g.restore();
      break;
    }
    case 'glow': {
      const a = Math.sin(Math.PI * f) * 0.5;
      const grad = g.createRadialGradient(x, y, 0, x, y, s);
      grad.addColorStop(0, `rgba(${p.rgb ?? '255,140,40'},${a})`);
      grad.addColorStop(1, `rgba(${p.rgb ?? '255,60,0'},0)`);
      g.fillStyle = grad;
      g.fillRect(x - s, y - s, s * 2, s * 2);
      break;
    }
    case 'ember': {
      const flick = 0.55 + 0.45 * Math.sin(p.age / 40 + p.seed * 20);
      g.fillStyle = `rgba(255,${Math.round(170 + 60 * (1 - f))},80,${(1 - f) * flick})`;
      g.beginPath();
      g.arc(x, y, s, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'smoke': {
      const a = Math.sin(Math.PI * f) * 0.35;
      const grad = g.createRadialGradient(x, y, 0, x, y, s);
      grad.addColorStop(0, `rgba(40,32,28,${a})`);
      grad.addColorStop(1, 'rgba(40,32,28,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, s, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'spark': {
      // a streak along its path: white head, gold tail
      const len = Math.min(44, Math.hypot(p.vx, p.vy) * 0.06);
      const sp = Math.hypot(p.vx, p.vy) || 1;
      const tx = x - (p.vx / sp) * len;
      const ty = y - (p.vy / sp) * len;
      const a = 1 - f;
      const grad = g.createLinearGradient(x, y, tx, ty);
      grad.addColorStop(0, `rgba(255,255,235,${a})`);
      grad.addColorStop(0.4, `rgba(255,200,90,${a * 0.8})`);
      grad.addColorStop(1, 'rgba(255,120,30,0)');
      g.strokeStyle = grad;
      g.lineWidth = s;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(tx, ty);
      g.stroke();
      break;
    }
    case 'mote': {
      // a soft point of light that swells in and fades out
      const a = Math.sin(Math.PI * f) * (0.6 + 0.4 * Math.sin(p.age / 60 + p.seed * 10));
      const grad = g.createRadialGradient(x, y, 0, x, y, s);
      grad.addColorStop(0, `rgba(${p.rgb ?? '255,226,150'},${a})`);
      grad.addColorStop(1, `rgba(${p.rgb ?? '255,226,150'},0)`);
      g.fillStyle = grad;
      g.fillRect(x - s, y - s, s * 2, s * 2);
      break;
    }
    case 'petal':
    case 'grain':
    case 'chip': {
      // a small flat thing tumbling: a petal, a grain of rice, a splinter of rattan
      const a = f < 0.1 ? f / 0.1 : f > 0.75 ? (1 - f) / 0.25 : 1;
      const turn = p.seed * 6 + (p.age / 1000) * (p.spin ?? 4);
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.scale(1, p.kind === 'petal' ? Math.abs(Math.cos(turn * 1.3)) * 0.8 + 0.2 : 1);
      g.globalAlpha = a;
      g.fillStyle = `rgb(${p.rgb ?? '240,200,90'})`;
      g.beginPath();
      if (p.kind === 'chip') g.rect(-s, -s * 0.28, s * 2, s * 0.56);
      else g.ellipse(0, 0, s, s * (p.kind === 'grain' ? 0.45 : 0.62), 0, 0, Math.PI * 2);
      g.fill();
      if (p.kind === 'petal') {
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.beginPath();
        g.ellipse(-s * 0.3, 0, s * 0.45, s * 0.22, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      break;
    }
    case 'blood': {
      // a drop of blood stretched along its flight, dark at the edge, fading only at the very end
      const a = f > 0.75 ? (1 - f) / 0.25 : 1;
      const sp = Math.hypot(p.vx, p.vy);
      const ang = Math.atan2(p.vy, p.vx);
      const stretch = 1 + Math.min(2.2, sp / 260);
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      const grad = g.createRadialGradient(-s * 0.2, -s * 0.25, 0, 0, 0, s * stretch);
      grad.addColorStop(0, `rgba(235,50,50,${a})`);
      grad.addColorStop(0.6, `rgba(170,10,20,${a})`);
      grad.addColorStop(1, `rgba(90,0,8,${0.9 * a})`);
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(0, 0, s * stretch, s, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
      break;
    }
    case 'dust': {
      const a = Math.sin(Math.PI * f) * 0.45;
      const grad = g.createRadialGradient(x, y, 0, x, y, s);
      grad.addColorStop(0, `rgba(${p.rgb ?? '150,120,85'},${a})`);
      grad.addColorStop(1, `rgba(${p.rgb ?? '150,120,85'},0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, s, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'ink': {
      // a blot that soaks outward, its edge a little ragged, and fades at the very end
      const a = f > 0.8 ? (1 - f) / 0.2 : Math.min(1, f * 6);
      const grad = g.createRadialGradient(x, y, s * 0.2, x, y, s);
      grad.addColorStop(0, `rgba(12,9,8,${0.9 * a})`);
      grad.addColorStop(0.7, `rgba(16,12,10,${0.75 * a})`);
      grad.addColorStop(1, 'rgba(16,12,10,0)');
      g.fillStyle = grad;
      g.beginPath();
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const ang = (i / n) * Math.PI * 2;
        const rr = s * (0.9 + 0.1 * Math.sin(ang * 3 + p.seed * 9));
        if (i) g.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
        else g.moveTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
      }
      g.fill();
      break;
    }
  }
}

/** Sparks flying out of a hit, mostly away from where the blow came from. */
export function sparkBurst(layer: HTMLElement, r: DOMRect, n = 26, delay = 0, angle?: number) {
  return particles(layer, r, {
    delay,
    emitFor: 16,
    pad: 120,
    emit: (add) => {
      for (let i = 0; i < n; i++) {
        const a = angle === undefined ? rand(0, Math.PI * 2) : angle + rand(-1.1, 1.1);
        const v = rand(320, 900);
        add({ kind: 'spark', x: rand(-8, 8), y: rand(-8, 8), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(320, 680), size: rand(2.2, 4.2), gravity: 1100, drag: 0.12 });
      }
      // the flash where the blade bites
      add({ kind: 'glow', life: 260, size: 70 });
      for (let i = 0; i < 6; i++) {
        const a = rand(0, Math.PI * 2);
        add({ kind: 'ember', x: 0, y: 0, vx: Math.cos(a) * rand(60, 160), vy: Math.sin(a) * rand(60, 160), life: rand(500, 900), size: rand(1.4, 2.6), gravity: 200, drag: 0.4 });
      }
    },
  });
}

/** Blood spraying out of a cut, mostly away from the blow, falling in heavy drops with a few fine specks. */
export function bloodBurst(layer: HTMLElement, r: DOMRect, n = 26, delay = 0, angle?: number) {
  return particles(layer, r, {
    delay,
    emitFor: 60,
    pad: 140,
    emit: (add, t) => {
      const k = t < 20 ? n : Math.round(n / 3);
      for (let i = 0; i < k; i++) {
        const a = angle === undefined ? rand(0, Math.PI * 2) : angle + rand(-0.9, 0.9);
        const v = rand(180, 620);
        const big = Math.random() < 0.35;
        add({ kind: 'blood', x: rand(-10, 10), y: rand(-10, 10), vx: Math.cos(a) * v, vy: Math.sin(a) * v - rand(40, 160), life: rand(550, 950), size: big ? rand(3.6, 5.6) : rand(1.4, 2.8), gravity: 1300, drag: 0.35 });
      }
      if (t < 20) add({ kind: 'glow', rgb: '220,30,40', life: 300, size: 60 });
    },
  });
}

/** Fire taking hold of a plaque: flames rising from its lower edge, smoke and embers drifting up. */
/** `flames: false` leaves only the smoke and embers, for when a painted fire picture is shown. */
export function fireBurst(layer: HTMLElement, r: DOMRect, ms: number, delay = 0, flames = true) {
  return particles(layer, r, {
    delay,
    emitFor: ms,
    pad: 90,
    clip: 10,
    emit: (add, t, w, h) => {
      const fade = 1 - t / ms;
      const n = flames ? Math.round(8 * fade + 2) : 0;
      for (let i = 0; i < n; i++) {
        const x = rand(-w / 2, w / 2) * 0.92;
        add({ kind: 'fire', x, y: h / 2 - rand(0, h * 0.12), vx: rand(-25, 25) - x * 0.25, vy: rand(-230, -130), life: rand(450, 800), size: rand(9, 17), grow: 0.15, gravity: -160, drag: 0.5 });
      }
      if (t < 40 && flames) add({ kind: 'glow', y: h * 0.3, life: ms, size: w * 0.8 });
      if (Math.random() < 0.5 * fade) add({ kind: 'smoke', x: rand(-w / 2, w / 2) * 0.7, y: rand(-h / 4, h / 4), vx: rand(-15, 15), vy: rand(-70, -40), life: rand(900, 1400), size: rand(16, 26), grow: 2.4, drag: 0.8 });
      if (Math.random() < 0.7 * fade) add({ kind: 'ember', x: rand(-w / 2, w / 2), y: rand(0, h / 2), vx: rand(-50, 50), vy: rand(-220, -90), life: rand(700, 1300), size: rand(1, 2.4), gravity: -40, drag: 0.7 });
    },
  });
}

/** A cloud of dust thrown up around a plaque (a raiding band, a blow on leather). */
export function dustBurst(layer: HTMLElement, r: DOMRect, delay = 0, rgb = '150,120,85', n = 16) {
  return particles(layer, r, {
    delay,
    emitFor: 16,
    pad: 70,
    emit: (add, _t, w, h) => {
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        add({ kind: 'dust', rgb, x: Math.cos(a) * w * 0.25, y: h * rand(0, 0.4), vx: Math.cos(a) * rand(60, 180), vy: rand(-90, -10), life: rand(700, 1200), size: rand(14, 24), grow: 2.2, drag: 0.15 });
      }
    },
  });
}

/** Splinters, chips or glints thrown off a blow; `rgb` colours them. */
export function chipBurst(layer: HTMLElement, r: DOMRect, delay = 0, rgb = '176,140,80', n = 14) {
  return particles(layer, r, {
    delay,
    emitFor: 16,
    pad: 90,
    emit: (add) => {
      for (let i = 0; i < n; i++) {
        const a = rand(-Math.PI, 0);
        const v = rand(160, 420);
        add({ kind: 'chip', rgb, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(600, 1000), size: rand(3, 6), gravity: 900, drag: 0.5, spin: rand(-14, 14) });
      }
    },
  });
}

/** Petals drifting down over a plaque, with motes of gold light (a feast). */
export function petalRain(layer: HTMLElement, r: DOMRect, ms: number, delay = 0) {
  const tints = ['244,170,190', '250,200,212', '236,140,160', '255,226,150'];
  return particles(layer, r, {
    delay,
    emitFor: ms,
    pad: 40,
    emit: (add, t, w, h) => {
      if (Math.random() < 0.6) add({ kind: 'petal', rgb: tints[Math.floor(rand(0, 3))], x: rand(-w / 2, w / 2), y: -h / 2 - 10, vx: rand(-30, 30), vy: rand(50, 110), life: rand(1100, 1600), size: rand(4, 7), gravity: 20, drag: 0.7, spin: rand(-5, 5) });
      if (Math.random() < 0.5) add({ kind: 'mote', x: rand(-w / 2, w / 2), y: rand(0, h / 2), vy: rand(-70, -30), life: rand(700, 1200), size: rand(5, 10) });
      if (t < 30) add({ kind: 'glow', rgb: '255,210,190', life: ms, size: w * 0.55, y: 0 });
    },
  });
}

/** Golden grain pouring onto a plaque (royal supplies). */
export function grainRain(layer: HTMLElement, r: DOMRect, ms: number, delay = 0) {
  return particles(layer, r, {
    delay,
    emitFor: ms,
    pad: 40,
    emit: (add, _t, w, h) => {
      for (let i = 0; i < 3; i++) add({ kind: 'grain', rgb: ['240,205,110', '226,180,80', '255,232,160'][i], x: rand(-w * 0.35, w * 0.35), y: -h / 2 - rand(0, 30), vx: rand(-20, 20), vy: rand(80, 160), life: rand(700, 1000), size: rand(2.4, 3.6), gravity: 700, drag: 0.6, spin: rand(-10, 10) });
      if (Math.random() < 0.4) add({ kind: 'mote', x: rand(-w / 2, w / 2), y: rand(0, h / 2), vy: rand(-40, -10), life: rand(600, 1000), size: rand(5, 9) });
    },
  });
}

/** Points of gold light rising off a plaque. */
export function motes(layer: HTMLElement, r: DOMRect, ms: number, delay = 0, rgb = '255,226,150') {
  return particles(layer, r, {
    delay,
    emitFor: ms,
    pad: 40,
    emit: (add, _t, w, h) => {
      if (Math.random() < 0.7) add({ kind: 'mote', rgb, x: rand(-w / 2, w / 2), y: rand(-h / 4, h / 2), vy: rand(-80, -30), vx: rand(-15, 15), life: rand(700, 1200), size: rand(5, 11) });
    },
  });
}
