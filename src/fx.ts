import { CARD_DEFS, type Fx, type PlayerView } from '../shared/engine';
import { setFxProbe } from './pace';
import { cardFace } from './cardface';
import { portraitHtml, VIDEO_CLIPS, VIDEO_GENERALS } from './portraits';
import { cracksSvg } from './binds';
import { esc } from './dom';
import { gearSfx, gearStyle, sfx, tacticSfx, type Sfx } from './sound';
import { paced } from './speed';
import { bloodBurst, chipBurst, dustBurst, fireBurst, grainRain, motes, petalRain, sparkBurst } from './particles';
import { axeSvg, boltSvg, chainSvg, crackSvg, daoSvg, raidHandSvg, shieldSvg, sigilSvg, handshakeSvg, jianSvg, shakeHandSvg, spearSvg } from './fxart';

const gearName = (def: string) => CARD_DEFS[def as keyof typeof CARD_DEFS]?.name ?? '';

/**
 * Plays the engine's effect events (strike, guard, damage …) as short animations over the player panels.
 * Events arrive in batches (a bot burst online); they are queued and played one after another.
 */

/** How long a judgment stays up: close to the same on every screen, whatever speed each player chose. */
const judgeMs = () => Math.min(2600, Math.max(2000, paced(2600)));

export function createFxPlayer(root: HTMLElement, onJudged: () => void = () => {}) {
  let last: number | null = null;
  const queue: Fx[] = [];
  let busy = false;
  /** A judgment card is up in the middle right now. */
  let judgeUp = false;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  let layer = document.querySelector<HTMLDivElement>('.fx-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'fx-layer';
    document.body.appendChild(layer);
  }
  const L = layer;

  const panel = (id?: string) =>
    id ? root.querySelector<HTMLElement>(`.player[data-pid="${CSS.escape(id)}"]`) : null;
  const rectOf = (id?: string) => panel(id)?.getBoundingClientRect() ?? null;

  /** An absolutely placed element at a rect's centre. */
  const spawn = (cls: string, html: string, r: DOMRect, dx = 0, dy = 0) => {
    const el = document.createElement('div');
    el.className = `fx ${cls}`;
    el.innerHTML = html;
    el.style.left = `${r.left + r.width / 2 + dx}px`;
    el.style.top = `${r.top + r.height / 2 + dy}px`;
    L.appendChild(el);
    return el;
  };
  /** Remove an effect when its animation ends, and in any case soon after it should have (a stalled animation must never leave it on screen). */
  const done = (el: HTMLElement, a: Animation) => {
    const t = a.effect?.getComputedTiming();
    const end = Number(t?.endTime) || 4000;
    const kill = setTimeout(() => el.remove(), end + 1500);
    return a.finished.then(
      () => (clearTimeout(kill), el.remove()),
      () => (clearTimeout(kill), el.remove()),
    );
  };
  const shake = (id: string, strength = 8) =>
    panel(id)?.animate(
      [0, -strength, strength, -strength / 2, strength / 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: paced(380) },
    );
  const glow = (id: string, color: string) =>
    panel(id)?.animate(
      [{ boxShadow: `0 0 0 0 ${color}` }, { boxShadow: `0 0 0 6px ${color}, 0 0 28px 8px ${color}` }, { boxShadow: `0 0 0 0 ${color}` }],
      { duration: paced(700) },
    );
  const floatText = (r: DOMRect, text: string, cls: string) => {
    const el = spawn(`fx-float ${cls}`, text, r, 0, -10);
    done(el, el.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.3)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.55 }, { transform: 'translate(-50%,-150%)', opacity: 0 }], { duration: paced(1300), easing: 'ease-out' }));
  };

  /** Everyone still alive at the table, except `but`. */
  const livingPanels = (but?: string) =>
    [...root.querySelectorAll<HTMLElement>('.player[data-pid]:not(.dead)')].filter((p) => p.dataset.pid !== but);
  const nameOf = (id?: string) => {
    const el = panel(id)?.querySelector<HTMLElement>('.p-name');
    if (!el) return '';
    const c = panel(id)!.style.getPropertyValue('--pc') || 'var(--gold)';
    return `<b style="color:${c}">${esc(el.textContent?.trim() ?? '')}</b>`;
  };

  /** A volley of arrows falling at a slant onto a plaque. */
  const arrows = (r: DOMRect, n: number, delay: number) => {
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * r.width * 0.8;
      const y = (Math.random() - 0.5) * r.height * 0.6;
      const a = spawn('fx-arrow', '', r, x, y);
      done(
        a,
        a.animate(
          [
            { transform: 'translate(calc(-50% - 140px), calc(-50% - 220px)) rotate(-32deg)', opacity: 0 },
            { transform: 'translate(calc(-50% - 120px), calc(-50% - 190px)) rotate(-32deg)', opacity: 1, offset: 0.1 },
            { transform: 'translate(-50%, -50%) rotate(-32deg)', opacity: 1, offset: 0.55 },
            { transform: 'translate(-50%, -50%) rotate(-32deg)', opacity: 1, offset: 0.85 },
            { transform: 'translate(-50%, -50%) rotate(-32deg)', opacity: 0 },
          ],
          { duration: paced(1100), delay: delay + i * paced(70) + Math.random() * paced(80), easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'backwards' },
        ),
      );
    }
  };
  /** A jagged lightning bolt striking down onto a plaque, with a white flash. */
  /** Sparks where a blow lands, flying away from the attacker when `angle` is given. */
  const hitSparks = (r: DOMRect, n: number, delay = 0, angle?: number, _scale = 1) => sparkBurst(L, r, n, delay, angle);
  const bolt = (r: DOMRect, delay = 0, cls = '') => {
    // A fresh jagged bolt each time: a main stroke zig-zagging down, with two forked twigs.
    const jag = (x: number, y: number, x2: number, y2: number, steps: number, wob: number) => {
      let d = `M${x.toFixed(1)},${y.toFixed(1)}`;
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const px = x + (x2 - x) * f + (i < steps ? (Math.random() * 2 - 1) * wob : 0);
        d += ` L${px.toFixed(1)},${(y + (y2 - y) * f).toFixed(1)}`;
      }
      return d;
    };
    const main = jag(60, 0, 60 + (Math.random() * 20 - 10), 220, 9, 16);
    const t1 = jag(58, 70, 18, 140, 4, 8);
    const t2 = jag(62, 120, 104, 180, 4, 8);
    const paths = [main, t1, t2];
    const svg = `<svg viewBox="0 0 120 220" width="120" height="220">${paths.map((d, i) => `<path class="halo" d="${d}"${i ? ' opacity=".5"' : ''}/>`).join('')}<path class="core" d="${main}"/><path class="twig" d="${t1}"/><path class="twig" d="${t2}"/></svg>`;
    const el = spawn(`fx-bolt ${cls}`, svg, r, 0, -70);
    done(el, el.animate([{ opacity: 0, transform: 'translate(-50%,-80%) scaleY(0.2)' }, { opacity: 1, transform: 'translate(-50%,-50%) scaleY(1)', offset: 0.15 }, { opacity: 0.4, offset: 0.3 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], { duration: paced(900), delay, fill: 'backwards' }));
    const fl = spawn('fx-flash white', '', r);
    fl.style.width = `${r.width}px`;
    fl.style.height = `${r.height}px`;
    done(fl, fl.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.2 }, { opacity: 0 }], { duration: paced(600), delay: delay + paced(100), fill: 'backwards' }));
  };
  /** The round picture of a weapon or armor card. */
  const gearArt = (def: string, cls = '') =>
    `<span class="fx-gear-art ${cls}" style="background-image:url('${import.meta.env.BASE_URL}art/cards-shadow/${def}.jpg')"></span>`;
  /** One arrow (or crossbow bolt) flying from one plaque to another, pointing the way it goes. */
  const shoot = (from: DOMRect, to: DOMRect, ms: number, delay = 0, cls = 'fx-arrow', jitter = 0, spread = 0) => {
    const ox = from.left + from.width / 2;
    const oy = from.top + from.height / 2;
    let dx = to.left + to.width / 2 - ox + (Math.random() - 0.5) * jitter;
    let dy = to.top + to.height / 2 - oy + (Math.random() - 0.5) * jitter;
    // `spread` moves the landing point sideways, across the line of flight, so arrows can fly in a fan
    const len = Math.hypot(dx, dy) || 1;
    const [px, py] = [-dy / len, dx / len];
    dx += px * spread;
    dy += py * spread;
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI - 90; // arrows are drawn pointing down
    const a = spawn(cls, '', from);
    done(
      a,
      a.animate(
        [
          { transform: `translate(-50%,-50%) rotate(${ang}deg)`, opacity: 0 },
          { transform: `translate(-50%,-50%) rotate(${ang}deg)`, opacity: 1, offset: 0.08 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${ang}deg)`, opacity: 1, offset: 0.85 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${ang}deg)`, opacity: 0 },
        ],
        { duration: ms, delay, easing: 'cubic-bezier(.3,.1,.8,.6)', fill: 'backwards' },
      ),
    );
  };
  /**
   * The great bow's arrow: one heavy arrow spinning on its own length as it flies straight and fast,
   * leaving a white wake and rings of torn air along its path.
   */
  const greatShot = (from: DOMRect, to: DOMRect, ms: number) => {
    const ox = from.left + from.width / 2;
    const oy = from.top + from.height / 2;
    const dx = to.left + to.width / 2 - ox;
    const dy = to.top + to.height / 2 - oy;
    const dist = Math.hypot(dx, dy);
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
    // the wake: a streak that grows behind the arrow
    const wake = spawn('fx-airtrail', '', from);
    wake.style.height = `${dist}px`;
    done(
      wake,
      wake.animate(
        [
          { transform: `translate(-50%,0) rotate(${ang}deg) scaleY(0)`, opacity: 0.9 },
          { transform: `translate(-50%,0) rotate(${ang}deg) scaleY(1)`, opacity: 0.9, offset: 0.85 },
          { transform: `translate(-50%,0) rotate(${ang}deg) scaleY(1)`, opacity: 0 },
        ],
        { duration: ms + paced(260), easing: 'linear', fill: 'backwards' },
      ),
    );
    // the arrow: the outer box flies, the inner one flips side to side fast so it reads as spinning
    const a = spawn('fx-great', '<div class="fx-arrow big"></div>', from);
    const inner = a.firstElementChild as HTMLElement;
    inner.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(-1)' }], { duration: 70, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    done(
      a,
      a.animate(
        [
          { transform: `translate(-50%,-50%) rotate(${ang}deg)`, opacity: 0 },
          { transform: `translate(-50%,-50%) rotate(${ang}deg)`, opacity: 1, offset: 0.06 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${ang}deg)`, opacity: 1, offset: 0.9 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${ang}deg)`, opacity: 0 },
        ],
        { duration: ms / 0.9, easing: 'linear', fill: 'backwards' },
      ),
    );
    // rings of torn air, left behind as the arrow passes
    const rings = Math.max(3, Math.round(dist / 90));
    for (let i = 1; i <= rings; i++) {
      const f = i / (rings + 1);
      const ring = spawn('fx-airring', '', from, dx * f, dy * f);
      ring.style.rotate = `${ang}deg`;
      done(
        ring,
        ring.animate(
          [
            { transform: 'translate(-50%,-50%) scale(.25)', opacity: 0.95 },
            { transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 },
          ],
          { duration: paced(420), delay: ms * f, easing: 'ease-out', fill: 'backwards' },
        ),
      );
    }
  };
  /** Where an arrow lands: a sharp ring and a few chips. */
  const arrowHit = (r: DOMRect, delay: number, big = false) => {
    const ring = spawn(`fx-ring hit${big ? ' big' : ''}`, '', r);
    done(ring, ring.animate([{ transform: 'translate(-50%,-50%) scale(0.3)', opacity: 1 }, { transform: `translate(-50%,-50%) scale(${big ? 2.2 : 1.6})`, opacity: 0 }], { duration: paced(450), delay, easing: 'ease-out', fill: 'backwards' }));
    if (!reduced) chipBurst(L, r, delay, '210,190,150', big ? 16 : 6);
  };
  /** Blade strokes across a plaque; `kind` colours them. */
  const slashes = (r: DOMRect, angles: number[], kind: string, gap: number, widthScale = 1.1) =>
    angles.forEach((deg, i) => {
      const slash = spawn(`fx-slash ${kind}`, '', r);
      slash.style.width = `${r.width * widthScale}px`;
      done(
        slash,
        slash.animate(
          [
            { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(0)`, opacity: 1 },
            { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1)`, opacity: 1, offset: 0.35 },
            { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1)`, opacity: 1, offset: 0.7 },
            { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1.05)`, opacity: 0 },
          ],
          { duration: paced(650), delay: i * gap, easing: 'ease-out', fill: 'backwards' },
        ),
      );
    });
  /**
   * A curved sword stroke drawn across a plaque: a soft wide glow with a thin white-hot edge, swept on
   * from one end to the other. `tint` colours the glow.
   */
  let arcN = 0;
  /**
   * One straight sword cut across a plaque, drawn from end to end, held, then faded.
   * `hold` is how long it stays after it starts, so two cuts can stand together as an X.
   */
  const cut = (r: DOMRect, d: string, delay: number, hold: number, tint: string, deg = 0, scale = 1.2) => {
    const size = Math.max(r.width, r.height) * scale;
    const id = `cut${++arcN}`;
    const el = spawn(
      'fx-arc fx-cut',
      `<svg viewBox="0 0 200 200" width="${size}" height="${size}" style="transform:rotate(${deg}deg)">
        <defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${d.split(/[ ,MQ]+/)[1]}" y1="${d.split(/[ ,MQ]+/)[2]}" x2="${d.split(/[ ,MQ]+/)[5]}" y2="${d.split(/[ ,MQ]+/)[6]}"><stop offset="0" stop-color="rgba(${tint},0)"/><stop offset=".45" stop-color="rgba(${tint},.95)"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>
        <path class="glow" d="${d}" stroke="rgba(${tint},.55)" />
        <path class="edge" d="${d}" stroke="url(#${id})" />
        <path class="core" d="${d}" />
      </svg>`,
      r,
    );
    const len = 240;
    const draw = paced(170);
    el.querySelectorAll<SVGPathElement>('path').forEach((p) => {
      p.style.strokeDasharray = `${len}`;
      p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: draw, delay, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'both' });
    });
    const total = hold + paced(260);
    done(el, el.animate([{ opacity: 1 }, { opacity: 1, offset: hold / total }, { opacity: 0 }], { duration: total, delay, fill: 'both' }));
  };
  /**
   * Two cuts that make an X: the first from top left, then the second from top right once the first is done.
   * Each cut throws sparks, or blood for the blood sword.
   */
  const crossCut = (r: DOMRect, tint: string, away?: number, spray: 'sparks' | 'blood' = 'sparks') => {
    const gap = paced(240);
    const hit = (n: number, delay: number) => (spray === 'blood' ? bloodBurst(L, r, n + 8, delay, away) : sparkBurst(L, r, n, delay, away));
    cut(r, 'M34,30 Q96,92 168,172', 0, gap + paced(320), tint);
    hit(14, paced(150));
    cut(r, 'M166,30 Q104,92 32,172', gap, paced(320), tint);
    hit(18, gap + paced(150));
    return gap;
  };
  /** A spear's thrust: one white line running straight through the plaque along the line of attack. */
  const thrustLine = (r: DOMRect, deg: number) => cut(r, 'M0,100 Q100,100 200,100', 0, paced(380), '255,255,255', deg, 1.5);
  /**
   * The target's guard breaks: a shield pops up, cracks down the middle, and its two halves fly apart
   * while metal chips scatter.
   */
  const shieldBreak = (r: DOMRect, delay: number) => {
    const s = Math.min(r.width * 0.62, 120);
    const halves = [
      ['polygon(0 0, 52% 0, 44% 22%, 56% 40%, 46% 60%, 55% 80%, 48% 100%, 0 100%)', -1],
      ['polygon(52% 0, 100% 0, 100% 100%, 48% 100%, 55% 80%, 46% 60%, 56% 40%, 44% 22%)', 1],
    ] as const;
    const pop = paced(240);
    const hold = paced(200);
    halves.forEach(([clip, side]) => {
      const el = spawn('fx-emblem shield fx-shatter', shieldSvg(), r);
      el.style.width = `${s}px`;
      el.style.height = `${s}px`;
      el.style.clipPath = clip;
      const total = pop + hold + paced(620);
      done(
        el,
        el.animate(
          [
            { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 },
            { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: pop / total },
            { transform: `translate(calc(-50% + ${side * 3}px),-50%) scale(1)`, opacity: 1, offset: (pop + hold) / total, easing: 'cubic-bezier(.3,.6,.6,1)' },
            { transform: `translate(calc(-50% + ${side * s * 0.9}px),calc(-50% + ${s * 0.7}px)) rotate(${side * 38}deg) scale(.9)`, opacity: 0 },
          ],
          { duration: total, delay, fill: 'backwards' },
        ),
      );
    });
    // the crack itself flashing white just before it splits
    const crack = spawn('fx-crack-line', '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="52,0 44,22 56,40 46,60 55,80 48,100" /></svg>', r);
    crack.style.width = `${s}px`;
    crack.style.height = `${s}px`;
    done(crack, crack.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: pop + hold + paced(200), delay, fill: 'backwards' }));
    if (!reduced) {
      chipBurst(L, r, delay + pop + hold, '200,205,215', 16);
      sparkBurst(L, r, 14, delay + pop + hold);
    }
  };
  /**
   * A band of raiders hurls its weapons: axes, a broadsword and a spear come spinning in from all sides
   * trailing ghost images, bite into the plaque with sparks and a crack, quiver, then tumble off.
   */
  const thrownWeapons = (r: DOMRect, delay: number) => {
    const kinds: [() => string, number, number][] = [
      [axeSvg, 0.62, 90 / 170],
      [daoSvg, 0.7, 44 / 170],
      [axeSvg, 0.62, 90 / 170],
      [spearSvg, 0.78, 30 / 180],
    ];
    const base = Math.max(150, Math.min(r.height, 250)) * 0.5; // half size: they read as thrown weapons, not giant ones
    kinds.forEach(([art, size, aspect], i) => {
      const from = (i / kinds.length) * Math.PI * 2 + Math.random() * 0.8 - 2.2;
      const dist = 280 + Math.random() * 80;
      const sx = Math.cos(from) * dist;
      const sy = Math.sin(from) * dist;
      // where it lands: spread over the plaque; the head bites in, so the centre sits back along the flight
      const ex = (Math.random() - 0.5) * r.width * 0.5;
      const ey = (Math.random() - 0.5) * r.height * 0.4;
      const h = Math.round(size * base);
      const w = Math.round(h * aspect);
      const spins = (Math.random() < 0.5 ? -1 : 1) * (360 + Math.floor(Math.random() * 2) * 180);
      const dir = Math.atan2(-sy, -sx);
      const land = (dir * 180) / Math.PI + 90; // head first, pointing along its flight
      const back = h * 0.32;
      const lx = ex - Math.cos(dir) * back;
      const ly = ey - Math.sin(dir) * back;
      const t = delay + i * paced(120);
      const fly = paced(560);
      const at = (x: number, y: number, deg: number, s = 1) => `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) rotate(${deg}deg) scale(${s})`;
      const flight = [
        { transform: at(sx, sy, land - spins, 0.85), opacity: 0 },
        { transform: at(sx * 0.82, sy * 0.82, land - spins * 0.82, 0.9), opacity: 1, offset: 0.15 },
        { transform: at(lx, ly, land, 1), opacity: 1 },
      ];
      // two fading ghosts follow the weapon in, a trail of its spin
      [0.4, 0.2].forEach((alpha, g) => {
        const ghost = spawn('fx-thrown ghost', art(), r);
        Object.assign(ghost.style, { width: `${w}px`, height: `${h}px` });
        done(ghost, ghost.animate(flight.map((k, j) => ({ ...k, opacity: j ? alpha : 0 })), { duration: fly, delay: t + (g + 1) * paced(28), easing: 'cubic-bezier(.45,0,.9,.55)', fill: 'backwards' }));
      });
      const el = spawn('fx-thrown', art(), r);
      Object.assign(el.style, { width: `${w}px`, height: `${h}px` });
      const hold = paced(900);
      done(
        el,
        el.animate(
          [
            ...flight.map((k) => ({ ...k, offset: k.offset === undefined ? undefined : (k.offset * fly) / (fly + hold) })).slice(0, 2),
            { transform: at(lx, ly, land, 1), opacity: 1, offset: fly / (fly + hold) },
            // the weapon quivers where it stuck
            { transform: at(lx, ly, land + 7, 1), opacity: 1, offset: (fly + hold * 0.08) / (fly + hold) },
            { transform: at(lx, ly, land - 5, 1), opacity: 1, offset: (fly + hold * 0.16) / (fly + hold) },
            { transform: at(lx, ly, land + 3, 1), opacity: 1, offset: (fly + hold * 0.24) / (fly + hold) },
            { transform: at(lx, ly, land, 1), opacity: 1, offset: (fly + hold * 0.6) / (fly + hold) },
            // then works loose and tumbles down
            { transform: at(lx - Math.cos(dir) * 12, ly + 70, land + (spins > 0 ? 50 : -50), 0.95), opacity: 0 },
          ],
          { duration: fly + hold, delay: t, easing: 'cubic-bezier(.45,0,.9,.55)', fill: 'backwards' },
        ),
      );
      // a crack where the head bit in, and sparks thrown back the way it came
      const crack = spawn('fx-crack', crackSvg(), r, ex, ey);
      crack.style.transform = `translate(-50%,-50%) rotate(${Math.random() * 360}deg)`;
      done(crack, crack.animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: hold, delay: t + fly, fill: 'backwards' }));
      const hit = new DOMRect(r.left + r.width / 2 + ex - 20, r.top + r.height / 2 + ey - 20, 40, 40);
      sparkBurst(L, hit, 14, t + fly, dir + Math.PI);
    });
  };
  /** A painted shape that drops onto a plaque, holds, and fades. */
  const emblem = (r: DOMRect, html: string, cls: string, delay = 0, ms = 900) => {
    const el = spawn(`fx-emblem ${cls}`, html, r);
    done(
      el,
      el.animate(
        [
          { transform: 'translate(-50%,-50%) scale(1.9)', opacity: 0, easing: 'cubic-bezier(.3,1.3,.5,1)' },
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.3 },
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.75 },
          { transform: 'translate(-50%,-50%) scale(1.06)', opacity: 0 },
        ],
        { duration: paced(ms), delay, fill: 'backwards' },
      ),
    );
    return el;
  };
  /** Two swords swinging in to cross over a plaque, striking sparks where they meet. */
  const crossSwords = (r: DOMRect, delay: number) => {
    // two Chinese broadswords swing in from either side and lock blade on blade, a third of the way down from
    // the tips; each turns about that point, which sits a little above the plaque's middle
    const h = Math.min(r.height * 0.95, 210);
    const pivot = 30; // % from the top of the sword: on the blade, well above the guard (at 70%)
    for (const side of [-1, 1]) {
      const el = spawn('fx-sword', jianSvg(), r, 0, -r.height * 0.06);
      el.style.height = `${h}px`;
      el.style.width = `${(h * 20) / 200}px`;
      // the tassel keeps swinging as the sword moves, and settles while the blades are locked
      el.querySelector<SVGGElement>('.jian-tassel')?.animate(
        [
          { transform: `rotate(${side * 34}deg)` },
          { transform: `rotate(${side * -22}deg)`, offset: 0.35 },
          { transform: `rotate(${side * 14}deg)`, offset: 0.55 },
          { transform: `rotate(${side * -8}deg)`, offset: 0.75 },
          { transform: `rotate(${side * 5}deg)` },
        ],
        { duration: paced(1100), delay, easing: 'ease-in-out', fill: 'both' },
      );
      el.style.transformOrigin = `50% ${pivot}%`;
      // mirror one so both edges face the middle
      const m = side < 0 ? ' scaleX(-1)' : '';
      const at = (x: number, deg: number) => `translate(calc(-50% + ${x}px), -${pivot}%) rotate(${deg}deg)${m}`;
      done(
        el,
        el.animate(
          [
            { transform: at(side * 110, side * 85), opacity: 0 },
            { transform: at(0, side * 34), opacity: 1, offset: 0.3, easing: 'ease-out' },
            { transform: at(side * -5, side * 30), opacity: 1, offset: 0.4 },
            { transform: at(0, side * 32), opacity: 1, offset: 0.8 },
            { transform: at(0, side * 32), opacity: 0 },
          ],
          { duration: paced(1100), delay, easing: 'ease-in', fill: 'backwards' },
        ),
      );
    }
    // sparks where the blades meet
    const meet = new DOMRect(r.x, r.y - r.height * 0.06, r.width, r.height);
    hitSparks(meet, 30, delay + paced(320), undefined, 0.8);
    setTimeout(() => glow0(meet), delay + paced(320));
  };
  const glow0 = (r: DOMRect) => {
    const fl = spawn('fx-flash white', '', r, 0, -r.height * 0.12);
    fl.style.width = `${r.width * 0.7}px`;
    fl.style.height = `${r.width * 0.7}px`;
    done(fl, fl.animate([{ opacity: 0 }, { opacity: 0.8, offset: 0.15 }, { opacity: 0 }], { duration: paced(420) }));
  };
  /** Gold chains wrapping a plaque in a cross. */
  const chains = (r: DOMRect, delay: number) => {
    const len = Math.hypot(r.width, r.height) * 1.02;
    [-1, 1].forEach((side, i) => {
      const deg = (Math.atan2(r.height, r.width) * 180) / Math.PI * side;
      const el = spawn('fx-chain', chainSvg(Math.round(len / 15)), r);
      el.style.width = `${len}px`;
      done(
        el,
        el.animate(
          [
            { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(0)`, opacity: 1 },
            { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1)`, opacity: 1, offset: 0.25, easing: 'ease-out' },
            { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1)`, opacity: 1, offset: 0.85 },
            { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1)`, opacity: 0 },
          ],
          { duration: paced(1300), delay: delay + i * paced(120), fill: 'backwards' },
        ),
      );
    });
  };
  /**
   * An alliance: a red hand flies from the one who offers it to the target, where the target's own hand is
   * already held out waiting; they meet, grip in a real handshake and shake twice.
   * Without an offering player the target's plaque just shows the handshake.
   */
  const clasp = (to: DOMRect, from: DOMRect | null, delay: number) => {
    // sized from the plaque's height as well as its width: plaques on the board are short and wide
    const w = Math.min(to.height * 0.55, to.width * 0.42, 90);
    const h = (w * 90) / 120;
    const fly = from ? paced(700) : 0;
    // the offered hand arrives on the side it comes from, so it faces the waiting hand
    const fromRight = !!from && from.left + from.width / 2 > to.left + to.width / 2;
    const s = fromRight ? -1 : 1; // which way the offered hand points
    const gapX = w * 0.42;
    const dy = to.height * 0.04;
    const size = (el: HTMLElement, ww: number, hh: number) => {
      el.style.width = `${ww}px`;
      el.style.height = `${hh}px`;
    };
    const flip = (k: number) => (k < 0 ? ' scaleX(-1)' : '');
    // the target's hand, held out and waiting
    const wait = spawn('fx-emblem shake', shakeHandSvg('palm'), to, s * gapX, dy);
    size(wait, w, h);
    const waitEnd = fly + paced(60);
    done(
      wait,
      wait.animate(
        [
          { transform: `translate(-50%,-50%) scale(.6)${flip(-s)}`, opacity: 0 },
          { transform: `translate(-50%,-50%) scale(1)${flip(-s)}`, opacity: 1, offset: 0.25 },
          { transform: `translate(-50%,calc(-50% - 3px)) scale(1)${flip(-s)}`, opacity: 1, offset: 0.6 },
          { transform: `translate(-50%,-50%) scale(1)${flip(-s)}`, opacity: 1, offset: 0.9 },
          { transform: `translate(calc(-50% - ${s * gapX * 0.55}px),-50%) scale(1)${flip(-s)}`, opacity: 1 },
        ],
        { duration: Math.max(waitEnd, paced(300)), delay, fill: 'backwards' },
      ),
    );
    // the offered hand flying over from the other player
    if (from) {
      const hand = spawn('fx-emblem shake', shakeHandSvg('back'), from);
      size(hand, w, h);
      const ex = to.left + to.width / 2 + s * -gapX - (from.left + from.width / 2);
      const ey = to.top + to.height / 2 + dy - (from.top + from.height / 2);
      done(
        hand,
        hand.animate(
          [
            { transform: `translate(-50%,-50%) scale(.7)${flip(s)}`, opacity: 0 },
            { transform: `translate(-50%,-50%) scale(1)${flip(s)}`, opacity: 1, offset: 0.15 },
            { transform: `translate(calc(-50% + ${ex * 0.55}px), calc(-50% + ${ey * 0.55 - 26}px)) scale(1.05)${flip(s)}`, opacity: 1, offset: 0.6 },
            { transform: `translate(calc(-50% + ${ex}px), calc(-50% + ${ey}px)) scale(1)${flip(s)}`, opacity: 1, offset: 0.9 },
            { transform: `translate(calc(-50% + ${ex + s * gapX * 0.55}px), calc(-50% + ${ey}px)) scale(1)${flip(s)}`, opacity: 1 },
          ],
          { duration: waitEnd, delay, easing: 'ease-in-out', fill: 'backwards' },
        ),
      );
    }
    // the grip: one handshake picture takes the place of both hands, then shakes twice
    const cw = w * 1.9;
    const grip = spawn('fx-emblem shake', handshakeSvg(), to, 0, dy);
    size(grip, cw, (cw * 140) / 240);
    const g = (y: number, k = 1) => `translate(-50%,calc(-50% + ${y}px)) scale(${k})${flip(s)}`;
    const ms = paced(1100);
    done(
      grip,
      grip.animate(
        [
          { transform: g(0, 0.92), opacity: 0 },
          { transform: g(0, 1.04), opacity: 1, offset: 0.08 },
          { transform: g(0), opacity: 1, offset: 0.12 },
          { transform: g(-9), opacity: 1, offset: 0.2 },
          { transform: g(7), opacity: 1, offset: 0.34 },
          { transform: g(-7), opacity: 1, offset: 0.48 },
          { transform: g(5), opacity: 1, offset: 0.62 },
          { transform: g(0), opacity: 1, offset: 0.85 },
          { transform: g(0), opacity: 0 },
        ],
        { duration: ms, delay: delay + waitEnd - paced(110), easing: 'ease-in-out', fill: 'backwards' },
      ),
    );
    setTimeout(() => glow0(to), delay + waitEnd);
    return waitEnd + ms;
  };
  /** The red seal pressed onto a fallen general's plaque. */
  /**
   * A general falls: cracks run out across the box from one point with chips flying off, a pale ghost of
   * the portrait rises out of it trailing wisps, and a red "สิ้นชีพ" seal slams down. Until the seal lands
   * the box keeps its colour (the board has already drawn it as fallen): at that moment it turns grey with
   * the same cracks and seal left on it. Returns how long it runs.
   */
  const fall = (pid: string, r: DOMRect): number => {
    const hold = document.createElement('style');
    hold.textContent = `.player[data-pid="${CSS.escape(pid)}"] .death { visibility: hidden; }`;
    document.head.appendChild(hold);
    const crackT = paced(520);
    const soulT = paced(380);
    const sealAt = paced(1350);
    // the cracks, drawn over the box in step
    const ck = spawn('fx-cracks', cracksSvg(pid), r);
    Object.assign(ck.style, { width: `${r.width}px`, height: `${r.height}px` });
    ck.style.setProperty('--grow', `${crackT}ms`);
    done(ck, ck.animate([{ opacity: 1 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }], { duration: sealAt + paced(120) }));
    const svg = ck.querySelector<SVGElement>('svg')!;
    const ix = r.left + (Number(svg.dataset.cx) / 100) * r.width;
    const iy = r.top + (Number(svg.dataset.cy) / 100) * r.height;
    const impact = new DOMRect(ix - 20, iy - 20, 40, 40);
    shake(pid, 10);
    chipBurst(L, impact, paced(60), '205,175,115', 22);
    dustBurst(L, impact, paced(60), '120,110,100', 12);
    // the soul: a pale copy of the portrait drifts up out of the frame, swaying, and fades
    const img = panel(pid)?.querySelector<HTMLImageElement>('.p-portrait img');
    const pr = panel(pid)?.querySelector('.p-portrait')?.getBoundingClientRect();
    if (img && pr) {
      const ghost = spawn('fx-ghost', `<img src="${esc(img.currentSrc || img.src)}" alt="">`, pr);
      Object.assign(ghost.style, { width: `${pr.width}px`, height: `${pr.height}px` });
      const up = Math.max(60, r.height * 0.8);
      done(
        ghost,
        ghost.animate(
          [
            { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 },
            { transform: 'translate(-50%,-56%) scale(1.02)', opacity: 0.7, offset: 0.18 },
            { transform: `translate(calc(-50% - 6px), calc(-50% - ${up * 0.5}px)) scale(1.06)`, opacity: 0.5, offset: 0.55 },
            { transform: `translate(calc(-50% + 5px), calc(-50% - ${up}px)) scale(1.1)`, opacity: 0 },
          ],
          { duration: paced(1700), delay: soulT, easing: 'ease-out', fill: 'backwards' },
        ),
      );
      // wisps curling up beside it
      for (let i = 0; i < 7; i++) {
        const w = spawn('fx-wisp', '', pr, (Math.random() - 0.5) * pr.width * 0.8, pr.height * (0.1 + Math.random() * 0.3));
        const s = 8 + Math.random() * 10;
        Object.assign(w.style, { width: `${s}px`, height: `${s * 1.6}px` });
        const sway = (Math.random() - 0.5) * 40;
        done(
          w,
          w.animate(
            [
              { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 },
              { transform: `translate(calc(-50% + ${sway * 0.4}px), calc(-50% - 20px)) scale(1)`, opacity: 0.85, offset: 0.25 },
              { transform: `translate(calc(-50% + ${sway}px), calc(-50% - ${up * 0.9 + Math.random() * 30}px)) scale(.4)`, opacity: 0 },
            ],
            { duration: paced(1200 + Math.random() * 600), delay: soulT + paced(i * 110), easing: 'ease-out', fill: 'backwards' },
          ),
        );
      }
    }
    // the seal slams down; the box drains to grey as it lands
    // the same size and place as the seal the box keeps, so the stamp turns into it
    const keep = panel(pid)?.querySelector<HTMLElement>('.dead-seal');
    const kr = keep?.getBoundingClientRect();
    const st = spawn('fx-dead-seal', '<b>สิ้นชีพ</b>', kr && kr.width ? kr : r);
    if (keep) st.style.setProperty('--fs', getComputedStyle(keep).fontSize);
    done(
      st,
      st.animate(
        [
          { transform: 'translate(-50%,-50%) rotate(-16deg) scale(2.8)', opacity: 0, easing: 'cubic-bezier(.5,0,.75,0)' },
          { transform: 'translate(-50%,-50%) rotate(-10deg) scale(0.94)', opacity: 1, offset: 0.55 },
          { transform: 'translate(-50%,-50%) rotate(-10deg) scale(1)', opacity: 1, offset: 0.7 },
          { transform: 'translate(-50%,-50%) rotate(-10deg) scale(1)', opacity: 0 },
        ],
        { duration: paced(560), delay: sealAt - paced(300), fill: 'backwards' },
      ),
    );
    window.setTimeout(() => {
      hold.remove();
      shake(pid, 5);
      dustBurst(L, r, 0, '140,130,120', 14);
    }, sealAt);
    window.setTimeout(() => hold.remove(), sealAt + 4000); // never leave the box hidden
    return sealAt + paced(400);
  };
  /** A badge with the gear's picture and a few words, over a plaque. */
  const gearTag = (r: DOMRect, def: string, label: string, cls: string, ms: number) => {
    const el = spawn(`fx-pill fx-gear-tag ${cls}`, `${gearArt(def)}<span>${esc(label)}</span>`, r, 0, -r.height / 2);
    done(el, el.animate([{ transform: 'translate(-50%,-50%) scale(0.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.08)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.8 }, { transform: 'translate(-50%,-70%) scale(1)', opacity: 0 }], { duration: ms }));
  };

  /** Only one notice in the middle of the screen at a time: a new one clears the old. */
  let centre: HTMLElement | null = null;
  const takeCentre = (el: HTMLElement) => {
    const old = centre;
    if (old && old.isConnected) {
      old.getAnimations().forEach((a) => a.cancel());
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }).onfinish = () => old.remove();
    }
    centre = el;
  };
  /** A notice across the middle of the screen that the whole table sees. */
  const announce = (html: string, cls: string, ms: number) => {
    const el = document.createElement('div');
    takeCentre(el);
    el.className = `fx-announce ${cls}`;
    el.innerHTML = html;
    L.appendChild(el);
    done(el, el.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(0.85)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.04)', offset: 0.12 }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)', offset: 0.85 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1)' }], { duration: ms }));
  };

  /** The picture for each tactic, after its name has flown across. */
  function tacticScene(e: Fx, to: DOMRect, from: DOMRect | null, at: number): number {
    switch (e.tactic) {
      case 'volley': {
        livingPanels(e.from).forEach((p, i) => arrows(p.getBoundingClientRect(), 8, at + i * paced(90)));
        setTimeout(() => livingPanels(e.from).forEach((p) => shake(p.dataset.pid!, 5)), at + paced(600));
        return at + paced(1300);
      }
      case 'barbarian': {
        livingPanels(e.from).forEach((p, i) => {
          const r = p.getBoundingClientRect();
          if (reduced) shake(p.dataset.pid!, 5);
          else {
            thrownWeapons(r, at + i * paced(80));
            dustBurst(L, r, at + i * paced(80) + paced(560), '150,120,85', 10);
          }
          setTimeout(() => shake(p.dataset.pid!, 7), at + i * paced(80) + paced(560));
        });
        return at + paced(1500);
      }
      case 'feast':
        livingPanels().forEach((p, i) => {
          if (!reduced) petalRain(L, p.getBoundingClientRect(), paced(900), at + i * paced(60));
          setTimeout(() => glow(p.dataset.pid!, 'rgba(90,200,120,0.8)'), at + i * paced(60));
        });
        return at + paced(1100);
      case 'supply':
        if (!reduced) grainRain(L, to, paced(800), at);
        glow(e.to, 'rgba(240,205,110,0.8)');
        return at + paced(1000);
      case 'sabotage':
        if (reduced) glow(e.to, 'rgba(255,110,20,.8)');
        else {
fireBurst(L, to, paced(1100), at);
          setTimeout(() => panel(e.to)?.animate([{ boxShadow: '0 0 0 0 rgba(255,120,30,0)' }, { boxShadow: 'inset 0 -30px 40px -10px rgba(255,110,20,.75), 0 0 26px 6px rgba(255,90,20,.6)', offset: 0.25 }, { boxShadow: 'inset 0 -24px 34px -10px rgba(255,140,40,.55), 0 0 18px 4px rgba(255,90,20,.45)', offset: 0.7 }, { boxShadow: '0 0 0 0 rgba(255,120,30,0)' }], { duration: paced(1400) }), at);
        }
        setTimeout(() => shake(e.to, 6), at + paced(200));
        return at + paced(1200);
      case 'raid': {
        // an empty hand reaches out from the raider to the target (the card comes back with it as a 'steal' effect)
        if (!from) {
          emblem(to, raidHandSvg('grip'), 'hand raid', at, 700);
          return at + paced(800);
        }
        const el = spawn('fx-steal reach', raidHand, from);
        // open while it reaches, snaps shut on the target
        handPoses(el, [[0, 'open'], [0.74, 'open'], [0.78, 'grip'], [1, 'grip']], paced(850), at);
        const dx = to.left + to.width / 2 - (from.left + from.width / 2);
        const dy = to.top + to.height / 2 - (from.top + from.height / 2);
        done(
          el,
          el.animate(
            [
              { transform: 'translate(-50%,-50%) scale(0.6)', opacity: 0 },
              { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.15 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.15)`, opacity: 1, offset: 0.74 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.88)`, opacity: 1, offset: 0.82 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.95)`, opacity: 1, offset: 0.9 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.85)`, opacity: 0 },
            ],
            { duration: paced(850), delay: at, easing: 'ease-in-out', fill: 'backwards' },
          ),
        );
        setTimeout(() => shake(e.to, 4), at + paced(700));
        return at + paced(900);
      }
      case 'duel': {
        if (reduced) {
          glow(e.to, 'rgba(255,214,140,.8)');
          if (e.from) glow(e.from, 'rgba(255,214,140,.8)');
          return at + paced(600);
        }
        crossSwords(to, at);
        if (from) crossSwords(from, at + paced(150));
        return at + paced(1150);
      }
      case 'alliance':
        if (reduced) {
          glow(e.to, 'rgba(255,200,110,0.8)');
          return at + paced(600);
        } else {
          const len = clasp(to, from, at);
          const meet = at + len - paced(1100);
          motes(L, to, paced(800), meet, '255,214,140');
          setTimeout(() => glow(e.to, 'rgba(255,200,110,0.8)'), meet);
          return at + len;
        }
      case 'lightning':
        dustBurst(L, to, at, '70,72,96', 10);
        bolt(to, at + paced(250));
        return at + paced(1100);
      case 'confine':
        if (reduced) glow(e.to, 'rgba(217,180,74,.8)');
        else chains(to, at);
        setTimeout(() => shake(e.to, 4), at + paced(330));
        return at + paced(1100);
      default:
        return at;
    }
  }

  /**
   * Attack clips are loaded fully into memory as soon as the board opens, with a player element
   * already holding its first frame, so a strike starts the clip at once instead of waiting for it to load.
   */
  const warm = new Map<string, { url: string; idle: HTMLVideoElement | null }>();
  const makeVideo = (url: string) => {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    // never let a phone take the clip full screen (iOS does that to a video without these)
    for (const a of ['playsinline', 'webkit-playsinline', 'muted', 'disablepictureinpicture', 'disableremoteplayback']) v.setAttribute(a, '');
    v.setAttribute('controlslist', 'nofullscreen nodownload noremoteplayback');
    v.preload = 'auto';
    v.src = url;
    v.load();
    return v;
  };
  /** Loads the special-attack clips of the generals in this game (only those), so they start at once. */
  const warmUp = (generals: (string | undefined)[]) => {
    if (reduced) return;
    const keys = generals.flatMap((k) => (k && VIDEO_GENERALS[`${k}-peng`] ? [k, `${k}-peng`] : [k]));
    const extra = generals.includes('sunquangod') ? Object.values(VIDEO_CLIPS) : [];
    for (const src of [...keys.map((key) => (key ? VIDEO_GENERALS[key]?.attack : undefined)), ...extra]) {
      if (!src || warm.has(src)) continue;
      warm.set(src, { url: src, idle: makeVideo(src) });
      fetch(src)
        .then((r) => (r.ok ? r.blob() : Promise.reject()))
        .then((b) => {
          const url = URL.createObjectURL(b);
          warm.set(src, { url, idle: makeVideo(url) });
        })
        .catch(() => {});
    }
  };
  /** A ready-to-play element for this clip (the warm one, or a fresh one from memory if it is busy). */
  const clip = (src: string): HTMLVideoElement => {
    const w = warm.get(src);
    if (!w) return makeVideo(src);
    const v = w.idle ?? makeVideo(w.url);
    w.idle = null;
    return v;
  };
  const putBack = (src: string, v: HTMLVideoElement) => {
    const w = warm.get(src);
    v.pause();
    v.remove();
    if (w && !w.idle && v.src === w.url) {
      v.currentTime = 0;
      w.idle = v;
    }
  };

  /** Strikes already shown with their special-attack clip (replayed without it). */
  const noCut = new WeakSet<Fx>();
  /** The attacker's special-attack clip, played in their own portrait slot, a little enlarged. Returns how long it runs. */
  const cutIn = (e: Fx): number => {
    if (reduced || noCut.has(e) || !e.from || e.from === e.to) return 0;
    // the portrait's own key: a general with forms (ซุนกวนเทพ) strikes with the clip of the form he is in
    const g = panel(e.from)?.querySelector<HTMLElement>('img.portrait[data-g]')?.dataset.g ?? panel(e.from)?.dataset.g;
    return portraitClip(e.from, g ? VIDEO_GENERALS[g]?.attack : undefined);
  };
  /** Plays a clip in this player's portrait slot, a little enlarged. Returns how long it runs. */
  const portraitClip = (pid: string, src: string | undefined, dur = 3000): number => {
    if (reduced) return 0;
    const slot = panel(pid)?.querySelector<HTMLElement>('.p-portrait');
    if (!src || !slot) return 0;
    const r = slot.getBoundingClientRect();
    if (r.width < 4) return 0;
    const ms = paced(dur);
    const grow = slot.closest('.mine') ? 1.25 : 1.6;
    const box = document.createElement('div');
    box.className = 'cutin-slot';
    Object.assign(box.style, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px`, width: `${r.width}px`, height: `${r.height}px` });
    const v = clip(src);
    v.currentTime = 0;
    box.appendChild(v);
    document.body.appendChild(box);
    v.playbackRate = Math.min(2, Math.max(0.5, dur / ms));
    v.play().catch(() => {});
    let gone = false;
    const finish = () => {
      if (gone) return;
      gone = true;
      clearTimeout(kill);
      putBack(src, v);
      box.remove();
    };
    box
      .animate(
        [
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
          { transform: `translate(-50%,-50%) scale(${grow})`, opacity: 1, offset: 0.05 },
          { transform: `translate(-50%,-50%) scale(${grow})`, opacity: 1, offset: 0.9 },
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 },
        ],
        { duration: ms + paced(250), easing: 'ease-out' },
      )
      .finished.then(finish, finish);
    // never leave the enlarged portrait on screen, even if the animation stalls
    const kill = setTimeout(finish, ms + paced(250) + 1500);
    return ms + paced(150);
  };

  /** Steps of the raider's hand: which pose shows at each point (opacity of the open and gripping hands). */
  const handPoses = (el: HTMLElement, steps: [number, 'open' | 'grip'][], ms: number, delay = 0) => {
    const open = el.querySelector<HTMLElement>('.rh-open');
    const grip = el.querySelector<HTMLElement>('.rh-grip');
    const frames = (want: 'open' | 'grip') => steps.map(([offset, pose]) => ({ offset, opacity: pose === want ? 1 : 0 }));
    open?.animate(frames('open'), { duration: ms, delay, fill: 'both', easing: 'steps(1, end)' });
    grip?.animate(frames('grip'), { duration: ms, delay, fill: 'both', easing: 'steps(1, end)' });
  };
  const raidHand = `<span class="fs-hand"><i class="rh-open">${raidHandSvg('open')}</i><i class="rh-grip">${raidHandSvg('grip')}</i></span>`;
  /** Raid: the hand grips a face-down card at the target and carries it back to the raider. */
  function steal(e: Fx): number {
    const from = rectOf(e.from);
    const to = rectOf(e.to);
    sfx('draw');
    if (!from || !to) return 0;
    const el = spawn('fx-steal', `<span class="fs-card"></span>${raidHand}`, from);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const ms = paced(1250);
    // the fist holds the card all the way back, then opens over the raider and lets it drop
    handPoses(el, [[0, 'grip'], [0.8, 'grip'], [0.82, 'open'], [1, 'open']], ms);
    el.querySelector<HTMLElement>('.fs-card')?.animate(
      [
        { transform: 'translateY(0) rotate(0deg)', opacity: 1 },
        { transform: 'translateY(0) rotate(0deg)', opacity: 1, offset: 0.82 },
        { transform: 'translateY(34px) rotate(8deg)', opacity: 0 },
      ],
      { duration: ms, easing: 'ease-in', fill: 'both' },
    );
    done(
      el,
      el.animate(
        [
          { transform: 'translate(-50%,-50%) scale(0.7) rotate(0deg)', opacity: 0 },
          { transform: 'translate(-50%,-40%) scale(1.05) rotate(-4deg)', opacity: 1, offset: 0.18 },
          { transform: 'translate(-50%,-60%) scale(1.1) rotate(3deg)', opacity: 1, offset: 0.32 },
          { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 30}px)) scale(1.1) rotate(-6deg)`, opacity: 1, offset: 0.62 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.95) rotate(0deg)`, opacity: 1, offset: 0.8 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% - 10px + ${dy}px)) scale(1) rotate(0deg)`, opacity: 1, offset: 0.9 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% - 16px + ${dy}px)) scale(0.9) rotate(0deg)`, opacity: 0 },
        ],
        { duration: ms, easing: 'ease-in-out' },
      ),
    );
    return ms + paced(100);
  }

  /** The general deck on the table: its cards split into two halves, riffle back together, then square up. */
  const shuffleGenerals = (pile: HTMLElement, delay = 0): number => {
    const r = pile.getBoundingClientRect();
    const ms = paced(900);
    const w = r.width;
    for (let i = 0; i < 8; i++) {
      const left = i % 2 === 0;
      const el = spawn('fx-gback', '', r);
      Object.assign(el.style, { width: `${w}px`, height: `${r.height}px`, zIndex: String(10 + i) });
      const out = (left ? -1 : 1) * w * 0.62;
      const tilt = left ? -9 : 9;
      const at = (x: number, y: number, deg: number) => `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) rotate(${deg}deg)`;
      done(
        el,
        el.animate(
          [
            { transform: at(0, -i * 0.6, 0), opacity: 1 },
            { transform: at(out, -4, tilt), opacity: 1, offset: 0.3 },
            { transform: at(out, -4, tilt), opacity: 1, offset: 0.36 + i * 0.03 },
            { transform: at(0, -i * 0.6, 0), opacity: 1, offset: 0.7 + i * 0.02 },
            { transform: at(0, 0, 0), opacity: 1, offset: 0.92 },
            { transform: at(0, 0, 0), opacity: 0 },
          ],
          { duration: ms, delay, easing: 'ease-in-out', fill: 'backwards' },
        ),
      );
    }
    pile.animate([{ opacity: 1 }, { opacity: 0, offset: 0.05 }, { opacity: 0, offset: 0.92 }, { opacity: 1 }], { duration: ms, delay });
    [0.3, 0.45, 0.55, 0.65, 0.72].forEach((f) => setTimeout(() => sfx('draw'), delay + ms * f));
    return ms;
  };
  /** จอเจ๋า draws forms: the general deck is shuffled, then the backs fly one by one to his plaque. */
  const drawForms = (e: Fx): number => {
    const pile = root.querySelector<HTMLElement>('.gdeck-pile');
    const to = rectOf(e.to);
    if (!pile || !to) return 0;
    const shuffled = shuffleGenerals(pile);
    const from = pile.getBoundingClientRect();
    const n = Math.max(1, Number(e.label) || 1);
    const gap = paced(220);
    const fly = paced(620);
    for (let i = 0; i < n; i++) {
      const el = spawn('fx-gback', '', from);
      Object.assign(el.style, { width: `${from.width}px`, height: `${from.height}px` });
      const dx = to.left + to.width / 2 - (from.left + from.width / 2) + (i - (n - 1) / 2) * 14;
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      const lift = Math.min(80, Math.abs(dy) * 0.3 + 30);
      const delay = shuffled + i * gap;
      setTimeout(() => sfx('draw'), delay);
      done(
        el,
        el.animate(
          [
            { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 },
            { transform: 'translate(-50%,calc(-50% - 8px)) scale(1.05)', opacity: 1, offset: 0.1 },
            { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - lift}px)) scale(1.15) rotate(-6deg)`, opacity: 1, offset: 0.55 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6) rotate(0deg)`, opacity: 1, offset: 0.9 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.5)`, opacity: 0 },
          ],
          { duration: fly, delay, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'backwards' },
        ),
      );
    }
    setTimeout(() => glow(e.to, '#a77bff'), shuffled + (n - 1) * gap + fly * 0.9);
    return shuffled + (n - 1) * gap + fly;
  };
  /** A form is spent: its card turns face up over his plaque, showing who it was, then burns away to ash. */
  const spendForm = (e: Fx): number => {
    const r = rectOf(e.to);
    if (!r || !e.label) return 0;
    const h = Math.min(150, Math.max(96, r.height * 1.1));
    const w = (h * 5) / 7;
    const el = spawn('fx-gspent', `<div class="fg-inner"><div class="fg-back"></div><div class="fg-front">${portraitHtml(e.label)}</div></div>`, r, 0, -r.height * 0.2);
    Object.assign(el.style, { width: `${w}px`, height: `${h}px` });
    const ms = paced(1500);
    sfx('draw');
    el.querySelector<HTMLElement>('.fg-inner')!.animate(
      [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(0deg)', offset: 0.15 }, { transform: 'rotateY(180deg)', offset: 0.4 }, { transform: 'rotateY(180deg)' }],
      { duration: ms, easing: 'ease-in-out', fill: 'both' },
    );
    done(
      el,
      el.animate(
        [
          { transform: 'translate(-50%,-50%) scale(0.5)', opacity: 0, filter: 'none' },
          { transform: 'translate(-50%,-60%) scale(1)', opacity: 1, filter: 'none', offset: 0.15 },
          { transform: 'translate(-50%,-62%) scale(1.05)', opacity: 1, filter: 'none', offset: 0.65 },
          { transform: 'translate(-50%,-80%) scale(1.1)', opacity: 0, filter: 'grayscale(1) brightness(0.4) blur(3px)' },
        ],
        { duration: ms, easing: 'ease-in', fill: 'both' },
      ),
    );
    setTimeout(() => dustBurst(L, new DOMRect(r.left + r.width / 2 - w / 2, r.top + r.height * 0.3 - h * 0.3, w, h * 0.6), 0, '150,120,200', 16), ms * 0.7);
    return ms;
  };

  /** จอเจ๋า throws forms away face down (no one sees who they were): the backs rise off his plaque and burn to ash. */
  const burnForms = (e: Fx): number => {
    const r = rectOf(e.to);
    if (!r) return 0;
    const n = Math.max(1, Number(e.label) || 1);
    const h = Math.min(120, Math.max(80, r.height * 0.9));
    const w = (h * 2) / 3;
    const ms = paced(1100);
    sfx('draw');
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * (w * 0.7);
      const el = spawn('fx-gback', '', r, dx, -r.height * 0.1);
      Object.assign(el.style, { width: `${w}px`, height: `${h}px` });
      const tilt = (i - (n - 1) / 2) * 10;
      done(
        el,
        el.animate(
          [
            { transform: `translate(-50%,-50%) scale(0.5) rotate(0deg)`, opacity: 0, filter: 'none' },
            { transform: `translate(-50%,-70%) scale(1) rotate(${tilt}deg)`, opacity: 1, filter: 'none', offset: 0.25 },
            { transform: `translate(-50%,-72%) scale(1) rotate(${tilt}deg)`, opacity: 1, filter: 'sepia(1) saturate(3) brightness(1.3)', offset: 0.55 },
            { transform: `translate(-50%,-95%) scale(1.05) rotate(${tilt * 1.5}deg)`, opacity: 0, filter: 'grayscale(1) brightness(0.3) blur(3px)' },
          ],
          { duration: ms, delay: i * paced(120), easing: 'ease-in', fill: 'both' },
        ),
      );
    }
    setTimeout(() => {
      fireBurst(L, new DOMRect(r.left + r.width / 2 - w, r.top + r.height * 0.2 - h * 0.3, w * 2, h * 0.6), paced(700), 0, false);
      dustBurst(L, new DOMRect(r.left + r.width / 2 - w, r.top + r.height * 0.2 - h * 0.3, w * 2, h * 0.6), paced(150), '150,120,200', 16);
    }, ms * 0.45);
    return ms + paced(150);
  };

  /** The newest effects received: online, your own copy of a lost card may come a moment after the effect itself. */
  let latest: Fx[] = [];

  /**
   * A card is destroyed (แดงทลาย, เผาเสบียง): it floats from its owner to the middle of the screen, then shatters
   * or burns away. Its owner sees which card it was; everyone else a card back.
   */
  const destroy = (e: Fx): number => {
    const src = rectOf(e.to);
    if (!src) return 0;
    const card = e.card ?? latest.find((x) => x.n === e.n)?.card;
    const mine = !!root.querySelector(`.mine .player[data-pid="${CSS.escape(e.to)}"]`);
    const face = card ? cardFace(card, 'fd-face') : '<div class="fd-back"></div>';
    const box = document.createElement('div');
    box.className = `fx-destroy ${e.burn ? 'burn' : 'break'}`;
    takeCentre(box);
    box.innerHTML = `
      <div class="fd-title">${mine ? `การ์ดของ<b>คุณ</b>` : `การ์ดของ ${nameOf(e.to)}`} ${e.burn ? 'ถูกเผา' : 'ถูกทำลาย'}!</div>
      <div class="fd-card"><div class="fd-whole">${face}</div></div>
      <div class="fd-by">${card ? `<b>${esc(gearName(card.def))}</b> · ` : ''}${esc(e.label ?? '')} ของ ${nameOf(e.from)}</div>`;
    L.appendChild(box);
    const slot = box.querySelector<HTMLElement>('.fd-card')!;
    const whole = box.querySelector<HTMLElement>('.fd-whole')!;
    const r = slot.getBoundingClientRect();
    const [fly, hold, gone] = [paced(520), paced(e.burn ? 420 : 620), paced(e.burn ? 1150 : 900)];
    const at = fly + hold;
    const total = at + gone;
    sfx('flip');
    // the words fade in and out around the card; the card itself is never faded with them
    box.querySelectorAll<HTMLElement>('.fd-title, .fd-by').forEach((t) =>
      t.animate([{ opacity: 0 }, { opacity: 0, offset: 0.12 }, { opacity: 1, offset: 0.24 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], { duration: total, fill: 'both' }),
    );
    const [dx, dy] = [src.left + src.width / 2 - (r.left + r.width / 2), src.top + src.height / 2 - (r.top + r.height / 2)];
    done(
      box,
      slot.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(.25) rotate(-14deg)`, opacity: 0 },
          { transform: `translate(${dx * 0.85}px, ${dy * 0.85}px) scale(.4) rotate(-10deg)`, opacity: 1, offset: (fly * 0.2) / total },
          { transform: 'translate(0,0) scale(1.06) rotate(2deg)', opacity: 1, offset: (fly * 0.88) / total, easing: 'ease-out' },
          { transform: 'none', opacity: 1, offset: fly / total },
          { transform: 'none', opacity: 1 },
        ],
        { duration: total, easing: 'ease-in-out', fill: 'both' },
      ),
    );
    // a tremble just before it goes
    whole.animate([0, -3, 3, -4, 4, -3, 0].map((x) => ({ transform: `translateX(${x}px) rotate(${x * 0.4}deg)` })), { duration: paced(260), delay: at - paced(260) });
    setTimeout(() => {
      if (!box.isConnected) return;
      if (e.burn) burnAway(whole, r, gone);
      else shatter(slot, whole, r, gone);
    }, at);
    return total - paced(150);
  };

  /** The card breaks into jagged pieces that fly apart and fall. */
  const shatter = (slot: HTMLElement, whole: HTMLElement, r: DOMRect, ms: number) => {
    const [cols, rows] = [4, 5];
    // a crooked grid of points; the corners and edges stay on the card's outline
    const pt = Array.from({ length: rows + 1 }, (_, y) =>
      Array.from({ length: cols + 1 }, (_, x) => [
        (100 * x) / cols + (x && x < cols ? (Math.random() - 0.5) * 16 : 0),
        (100 * y) / rows + (y && y < rows ? (Math.random() - 0.5) * 13 : 0),
      ]),
    );
    sfx('nullify');
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const [a, b, c, d] = [pt[y][x], pt[y][x + 1], pt[y + 1][x + 1], pt[y + 1][x]];
        for (const tri of (x + y) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
          const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
          const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
          const el = whole.cloneNode(true) as HTMLElement;
          el.classList.add('fd-shard');
          el.style.clipPath = `polygon(${tri.map(([px, py]) => `${px}% ${py}%`).join(',')})`;
          el.style.transformOrigin = `${cx}% ${cy}%`;
          slot.appendChild(el);
          const vx = ((cx - 50) / 50) * r.width * (0.7 + Math.random() * 0.8);
          const vy = ((cy - 50) / 50) * r.height * (0.35 + Math.random() * 0.5) - r.height * 0.12;
          const spin = (Math.random() - 0.5) * 420;
          el.animate(
            [
              { transform: 'none', opacity: 1, filter: 'brightness(2.4)' },
              { transform: `translate(${vx * 0.12}px,${vy * 0.12}px) rotate(${spin * 0.04}deg)`, opacity: 1, filter: 'brightness(1.2)', offset: 0.16, easing: 'cubic-bezier(.2,.7,.5,1)' },
              { transform: `translate(${vx * 0.8}px,${vy * 0.8 + r.height * 0.08}px) rotate(${spin * 0.55}deg)`, opacity: 1, filter: 'none', offset: 0.6, easing: 'ease-in' },
              { transform: `translate(${vx}px,${vy + r.height * 0.7}px) rotate(${spin}deg) scale(.7)`, opacity: 0, filter: 'none' },
            ],
            { duration: ms, fill: 'both' },
          );
        }
      }
    whole.style.visibility = 'hidden';
    sparkBurst(L, r, 22);
    chipBurst(L, r, 0, '216,178,90', 18);
  };

  /** Fire eats the card from the bottom up, a glowing edge running ahead of it. */
  const burnAway = (whole: HTMLElement, r: DOMRect, ms: number) => {
    const ember = whole.cloneNode(true) as HTMLElement;
    ember.classList.add('fd-ember');
    whole.parentElement!.insertBefore(ember, whole);
    // both layers keep the same ragged bottom edge; the card's is a little higher, so the ember shows below it
    const jag = Array.from({ length: 6 }, () => Array.from({ length: 15 }, () => (Math.random() - 0.5) * 12));
    const frame = (k: number, lift: number) => {
      const y = 108 - (k / 5) * 118 - lift;
      return { clipPath: `polygon(0% 0%, 100% 0%, ${jag[k].map((j, i) => `${100 - (i * 100) / 14}% ${Math.max(0, y + j).toFixed(1)}%`).join(', ')})` };
    };
    const steps = [0, 1, 2, 3, 4, 5];
    whole.animate(steps.map((k) => frame(k, 7)), { duration: ms * 0.86, fill: 'both' });
    whole.animate([{ filter: 'none' }, { filter: 'sepia(.9) brightness(.55)' }], { duration: ms * 0.86, fill: 'both' });
    ember.animate(steps.map((k) => frame(k, 0)), { duration: ms * 0.86, fill: 'both' });
    sfx('sabotage');
    // the flames climb with the edge, then ash drifts off
    const band = (f: number) => new DOMRect(r.left, r.top + r.height * (1 - f) - r.height * 0.3, r.width, r.height * 0.3);
    for (const f of [0, 0.25, 0.5, 0.75]) fireBurst(L, band(f), ms * 0.3, ms * 0.8 * f);
    dustBurst(L, new DOMRect(r.left, r.top, r.width, r.height * 0.6), ms * 0.6, '70,62,56', 14);
  };

  function play(e: Fx): number {
    if (e.clip && VIDEO_CLIPS[e.clip] && !noCut.has(e)) {
      const ms = portraitClip(e.to, VIDEO_CLIPS[e.clip], 4000);
      const again = { ...e };
      noCut.add(again);
      return Math.max(ms, play(again));
    }
    if (e.kind === 'formsBurn') return burnForms(e);
    if (e.kind === 'destroy') return destroy(e);
    if (e.kind === 'steal') return steal(e);
    if (e.kind === 'forms') return drawForms(e);
    if (e.kind === 'formSpent') return spendForm(e);
    if (e.kind === 'strike') {
      const cut = cutIn(e);
      if (cut) {
        const again = { ...e };
        noCut.add(again);
        // the strike flies the moment the clip starts, not after it,
        // and what follows (the guard, the damage) goes on as usual while the clip finishes
        play(again);
        return paced(1150);
      }
    }
    const to = rectOf(e.to);
    const sound: Record<string, Sfx> = { strike: 'strike', guard: 'guard', damage: 'damage', heal: 'heal', die: 'die', tactic: 'tactic', nullify: 'nullify', move: 'ask' };
    // a weapon or armor at work has its own sound; everything else the usual one
    // (armor that failed must not sound like armor that held)
    const armorFailed = e.kind === 'gear' && e.good === false && ['leather', 'rattan', 'iron'].includes(gearStyle(e.gear) ?? '');
    const gearMode = armorFailed ? null : e.kind === 'strike' ? 'strike' : e.kind === 'guard' ? 'guard' : e.kind === 'gear' ? (e.label?.startsWith('สวม') ? 'equip' : ['leather', 'rattan', 'iron'].includes(gearStyle(e.gear) ?? '') ? 'guard' : 'strike') : null;
    // a judgment that goes wrong sounds like what it brings: the lightning strikes, the chains close
    const judged: Sfx = e.good ? 'judgeGood' : e.label === 'ฟ้าผ่า' ? 'lightning' : e.label === 'กักบริเวณ' ? 'confine' : 'judgeBad';
    if (e.kind === 'strike' && e.el === 'thunder') sfx('lightning');
    if (!(gearMode && e.gear && gearSfx(e.gear, gearMode)))
      sfx(e.kind === 'judge' ? judged : e.kind === 'gear' ? 'click' : e.kind === 'tactic' ? tacticSfx(e.tactic) : sound[e.kind]);
    if (!to) return 0;
    const from = e.from && e.from !== e.to ? rectOf(e.from) : null;
    const travel = (html: string, cls: string, ms: number) => {
      const el = spawn(cls, html, from!);
      const dx = to.left + to.width / 2 - (from!.left + from!.width / 2);
      const dy = to.top + to.height / 2 - (from!.top + from!.height / 2);
      done(
        el,
        el.animate(
          [
            { transform: 'translate(-50%,-50%) scale(0.6)', opacity: 0.2 },
            { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5}px)) scale(1.2)`, opacity: 1, offset: 0.5 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`, opacity: 1 },
          ],
          { duration: ms, easing: 'ease-in' },
        ),
      );
    };
    switch (e.kind) {
      case 'strike': {
        const style = gearStyle(e.gear);
        const fly = paced(style === 'bow' ? 520 : 380);
        // bows: the repeater looses two bolts one after the other, the great bow one spinning arrow,
        // the veil bow three arrows at once in a fan
        const gap = paced(260);
        const great = e.gear === 'greatBow';
        if (from && style === 'repeater') [0, 1].forEach((i) => shoot(from, to, paced(300), i * gap, 'fx-arrow fx-bolt-small', 14));
        else if (from && style === 'bow' && great) greatShot(from, to, paced(380));
        else if (from && style === 'bow') [-1, 0, 1].forEach((k) => shoot(from, to, fly, 0, 'fx-arrow fx-shot', 0, k * 60));
        else if (from && e.el && !style) shoot(from, to, fly, 0, e.el === 'fire' ? 'fx-qi fx-fireball' : 'fx-qi fx-sparkball');
        else if (from && e.gear) travel(gearArt(e.gear, 'flying'), 'fx-icon', fly);
        else if (from) shoot(from, to, fly, 0, 'fx-qi');
        // a fire strike leaves a trail of flame behind its weapon, a thunder strike crackles
        if (from && e.el && style) shoot(from, to, fly, 0, e.el === 'fire' ? 'fx-qi fx-fireball' : 'fx-qi fx-sparkball');
        const land = from ? (style === 'repeater' ? paced(300) : style === 'bow' && great ? paced(380) : fly) : 0;
        setTimeout(() => {
          const away = from ? Math.atan2(to.top - from.top, to.left - from.left) : undefined;
          switch (style) {
            case 'repeater':
              // each bolt sticks in turn
              arrowHit(to, 0);
              arrowHit(to, gap);
              break;
            case 'bow':
              if (great) {
                arrowHit(to, 0, true);
                if (!reduced) sparkBurst(L, to, 20, 0, away);
              } else arrowHit(to, 0);
              break;
            case 'polearm': {
              // one white line straight through, along the line of attack; the armour-piercer also breaks the guard
              const deg = from ? (Math.atan2(to.top - from.top, to.left - from.left) * 180) / Math.PI : 0;
              if (reduced) slashes(to, [deg], 'thrust', 0, 1.5);
              else {
                thrustLine(to, deg);
                sparkBurst(L, to, 16, paced(120), away);
              }
              if (e.gear === 'piercer') shieldBreak(to, paced(60));
              break;
            }
            case 'thunder':
              if (reduced) slashes(to, [-28, 24], 'thunder', paced(140));
              else {
                crossCut(to, '255,214,60', away);
                bolt(to, paced(300), 'gold');
              }
              break;
            case 'blood':
              if (reduced) slashes(to, [-28, 24, 0], 'blood', paced(110));
              else crossCut(to, '225,30,40', away, 'blood');
              glow(e.to, 'rgba(200,30,40,0.85)');
              break;
            default:
              if (reduced) slashes(to, [-28, 24], 'steel', paced(140));
              else crossCut(to, '255,255,255', away);
          }
          if (e.el === 'fire') {
            // the blow bursts into flame
            if (!style) crossCut(to, '255,120,40', away);
            if (!reduced) fireBurst(L, to, paced(800));
            glow(e.to, 'rgba(255,90,30,0.9)');
            floatText(to, '🔥 ไฟ', 'fx-word fx-fire');
          } else if (e.el === 'thunder') {
            if (!style) crossCut(to, '140,200,255', away);
            if (!reduced) bolt(to, paced(120), 'blue');
            glow(e.to, 'rgba(120,180,255,0.9)');
            floatText(to, '⚡ ไฟฟ้า', 'fx-word fx-thunder');
          }
          if (e.gear) gearTag(to, e.gear, gearName(e.gear), 'weapon', paced(900));
          shake(e.to, style === 'polearm' ? 13 : 10);
        }, land);
        return land + paced(e.gear ? 850 : 750);
      }
      case 'guard': {
        const style = gearStyle(e.gear);
        const el = spawn(e.gear ? 'fx-icon fx-big' : 'fx-emblem shield', e.gear ? gearArt(e.gear, `big ${style ?? ''}`) : shieldSvg(), to);
        done(
          el,
          el.animate(
            [
              { transform: 'translate(-50%,-50%) scale(0.3)', opacity: 0 },
              { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 1, offset: 0.35 },
              { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.7 },
              { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 },
            ],
            { duration: paced(e.gear ? 950 : 800) },
          ),
        );
        const ring = spawn(`fx-ring ${style ?? ''}`, '', to);
        done(ring, ring.animate([{ transform: 'translate(-50%,-50%) scale(0.4)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(2.2)', opacity: 0 }], { duration: paced(700), easing: 'ease-out' }));
        if (!reduced) {
          if (style === 'iron') hitSparks(to, 22, paced(150), undefined, 0.8);
          else if (style === 'rattan') chipBurst(L, to, paced(150));
          else if (style === 'leather') dustBurst(L, to, paced(150), '140,100,70', 12);
          else sparkBurst(L, to, 14, paced(150));
        }
        if (e.gear) gearTag(to, e.gear, e.label ?? `${gearName(e.gear)} ช่วยรับ`, 'armor', paced(1000));
        glow(e.to, style === 'iron' ? 'rgba(200,215,235,0.9)' : style === 'leather' ? 'rgba(170,110,60,0.85)' : style === 'rattan' ? 'rgba(170,190,90,0.85)' : 'rgba(217,180,74,0.8)');
        return paced(e.gear ? 950 : 800);
      }
      case 'gear': {
        if (!e.gear) {
          // a mark without a piece of gear behind it (god tokens, forms, chains): just its words
          if (!e.label) return 0;
          floatText(to, e.label, `fx-word ${e.good === false ? 'fx-dmg' : 'fx-tokgain'}`);
          glow(e.to, e.good === false ? 'rgba(255,90,74,.8)' : 'rgba(217,180,74,.8)');
          return paced(700);
        }
        const style = gearStyle(e.gear);
        if (style === 'leather' && e.good === false) {
          // rhino armor that did not hold: a small grey, crossed-out tag, nothing that looks like a block
          gearTag(to, e.gear, e.label ?? gearName(e.gear), 'off', paced(1500));
          return paced(900);
        }
        gearTag(to, e.gear, e.label ?? gearName(e.gear), e.good === false ? 'bad' : e.good ? 'good' : '', paced(1500));
        if (style === 'thunder' && !reduced) bolt(to);
        glow(e.to, e.good === false ? 'rgba(255,90,74,.8)' : 'rgba(217,180,74,.8)');
        if (e.good === false) shake(e.to, 6);
        return paced(900);
      }
      case 'damage': {
        // fire and thunder damage from anything (a fire raid, chains catching, Zhou Yu's skills)
        if (e.el === 'fire' && !reduced) fireBurst(L, to, paced(700));
        if (e.el === 'thunder' && !reduced) bolt(to, 0, 'blue');
        const flash = spawn(`fx-flash ${e.el ?? ''}`, '', to);
        flash.style.width = `${to.width}px`;
        flash.style.height = `${to.height}px`;
        done(flash, flash.animate([{ opacity: 0.85 }, { opacity: 0.6, offset: 0.4 }, { opacity: 0 }], { duration: paced(700) }));
        floatText(to, e.label ?? '-1', 'fx-dmg');
        shake(e.to, 6);
        return paced(700);
      }
      case 'heal':
        floatText(to, e.label ?? '+1', 'fx-heal');
        glow(e.to, 'rgba(90,200,120,0.8)');
        return paced(500);
      case 'die': {
        if (reduced) return 0; // the box simply shows its cracks and seal
        return fall(e.to!, to);
      }
      case 'tactic': {
        const label = esc(e.label ?? '');
        if (reduced) {
          const el = spawn('fx-pill', label, to, 0, -to.height / 2);
          done(el, el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: paced(1000) }));
          return paced(600);
        }
        if (from) {
          travel(label, 'fx-pill', paced(520));
          return tacticScene(e, to, from, paced(480));
        }
        const el = spawn('fx-pill', label, to, 0, -to.height / 2);
        done(el, el.animate([{ transform: 'translate(-50%,-50%) scale(0.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.1)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-70%) scale(1)', opacity: 0 }], { duration: paced(1000) }));
        return Math.max(paced(600), tacticScene(e, to, null, paced(250)));
      }
      case 'move': {
        // a delayed card (lightning) leaves one player for the next: the whole table is told
        if (from) travel(boltSvg('fx-bolt-fly'), 'fx-icon', paced(900));
        announce(`${boltSvg()} <b>${esc(e.label ?? '')}</b> ย้ายจาก ${nameOf(e.from)} ไปหา ${nameOf(e.to)}`, 'warn', paced(2400));
        setTimeout(() => {
          if (!reduced) bolt(to);
          glow(e.to, 'rgba(255,214,59,0.85)');
        }, from ? paced(900) : 0);
        return paced(1900);
      }
      case 'nullify': {
        const el = spawn('fx-emblem sigil', sigilSvg(), to);
        done(
          el,
          el.animate(
            [
              { transform: 'translate(-50%,-50%) scale(2) rotate(-90deg)', opacity: 0 },
              { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1, offset: 0.3, easing: 'ease-out' },
              { transform: 'translate(-50%,-50%) scale(1) rotate(20deg)', opacity: 1, offset: 0.72 },
              { transform: 'translate(-50%,-50%) scale(1.35) rotate(24deg)', opacity: 0 },
            ],
            { duration: paced(1000) },
          ),
        );
        // the sigil shatters into gold
        if (!reduced) hitSparks(to, 26, paced(720), undefined, 0.9);
        return paced(800);
      }
      case 'judge': {
        if (e.label === 'ฟ้าผ่า' && !e.good && !reduced) bolt(to, paced(900));
        // a small tag over the judged player…
        const el = spawn(`fx-pill ${e.good ? 'good' : 'bad'}`, e.good ? '✓' : '✗', to, 0, -to.height / 2);
        done(el, el.animate([{ transform: 'translate(-50%,-50%) rotateY(90deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotateY(0)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.85 }, { transform: 'translate(-50%,-50%)', opacity: 0 }], { duration: judgeMs() }));
        glow(e.to, e.good ? 'rgba(111,224,143,.8)' : 'rgba(255,90,74,.8)');
        // …and the card itself, big in the middle, so the whole table sees what came up
        if (e.card) {
          const c = e.card;
          const name = panel(e.to)?.querySelector('.p-name')?.textContent?.trim() ?? '';
          const box = document.createElement('div');
          box.className = `judge-reveal ${e.good ? 'good' : 'bad'}`;
          takeCentre(box);
          box.innerHTML = `
            <div class="jr-title"><b>${esc(name)}</b> เปิดการ์ดตัดสิน${e.label ? ` · ${esc(e.label)}` : ''}</div>
            <div class="jr-card-wrap">${cardFace(c, 'jr-card')}</div>
            <div class="jr-result">${e.label === 'เกราะหนังแรด' ? (e.good ? '✓ สีแดง — เกราะกันได้' : '✗ สีดำ — เกราะกันไม่ได้') : `${e.good ? '✓ ผลดีต่อ' : '✗ ผลร้ายต่อ'} ${esc(name)}`}</div>`;
          L.appendChild(box);
          const card = box.querySelector<HTMLElement>('.jr-card')!;
          if (!reduced) card.animate([{ transform: 'rotateY(180deg) scale(.7)' }, { transform: 'rotateY(0) scale(1.08)', offset: 0.7 }, { transform: 'rotateY(0) scale(1)' }], { duration: paced(650), easing: 'ease-out', fill: 'backwards' });
          done(box, box.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], { duration: judgeMs() }));
        }
        // the last one stays up in full; before another, it makes way a little sooner
        return e.card ? (queue.some((x) => x.kind === 'judge') ? judgeMs() * 0.75 : judgeMs()) : paced(800);
      }
    }
    return 0;
  }

  const judging = () => judgeUp || queue.some((e) => e.kind === 'judge');

  const next = () => {
    if (judgeUp) {
      judgeUp = false;
      // everyone has seen the last result: the table may go on
      if (!judging()) onJudged();
    }
    const e = queue.shift();
    if (!e) {
      busy = false;
      return;
    }
    busy = true;
    judgeUp = e.kind === 'judge';
    let wait = 0;
    try {
      wait = play(e);
    } catch (err) {
      console.error('fx', err); // a broken effect must never hold up the table
    }
    setTimeout(next, wait);
  };

  setFxProbe(() => busy || queue.length > 0 || !!(centre && centre.isConnected), judging);

  /** Drop the oldest effects beyond `max`, but never a judgment: everyone gets to see those. */
  const trim = (list: Fx[], max: number) => {
    let extra = list.length - max;
    return extra <= 0 ? list : list.filter((e) => e.kind === 'judge' || extra-- <= 0);
  };

  return {
    /** A judgment is on show, or about to be. */
    judging,
    update(v: PlayerView) {
      warmUp((v.players ?? []).map((p) => p.general));
      const list = v.fx ?? [];
      latest = list;
      const top = list.length ? list[list.length - 1].n : 0;
      if (last !== null && reduced) {
        // no animations wanted, but a judgment is still shown to everyone
        queue.push(...list.filter((e) => e.n > last! && e.kind === 'judge'));
        last = Math.max(last, top);
        if (queue.length && !busy) {
          busy = true;
          setTimeout(next, 30);
        }
        return;
      }
      if (last === null) {
        last = top; // nothing replays when the board first opens
        // ...except จอเจ๋า's first forms, dealt as the game starts, so everyone sees the general deck at work
        if (!reduced && v.turn <= 1 && v.phase === 'play') {
          queue.push(...list.filter((e) => e.kind === 'forms'));
          if (queue.length && !busy) {
            busy = true;
            setTimeout(next, 600);
          }
        }
        return;
      }
      const fresh = list.filter((e) => e.n > last! && e.kind !== 'draw'); // draws fly in draw.ts
      last = Math.max(last, top);
      // far behind (tab was hidden): only the last few are worth showing
      queue.push(...trim(fresh, 12));
      queue.splice(0, queue.length, ...trim(queue, 16));
      if (!busy) {
        busy = true;
        setTimeout(next, 30); // let the board render first
      }
    },
    stop() {
      queue.length = 0;
      judgeUp = false;
      L.innerHTML = '';
    },
  };
}
