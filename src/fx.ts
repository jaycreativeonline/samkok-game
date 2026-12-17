import { CARD_DEFS, type Fx, type PlayerView } from '../shared/engine';
import { setFxProbe } from './pace';
import { cardFace } from './cardface';
import { VIDEO_GENERALS } from './portraits';
import { esc } from './dom';
import { gearSfx, gearStyle, sfx, type Sfx } from './sound';
import { paced } from './speed';

const gearName = (def: string) => CARD_DEFS[def as keyof typeof CARD_DEFS]?.name ?? '';

/**
 * Plays the engine's effect events (strike, guard, damage …) as short animations over the player panels.
 * Events arrive in batches (a bot burst online); they are queued and played one after another.
 */

export function createFxPlayer(root: HTMLElement) {
  let last: number | null = null;
  const queue: Fx[] = [];
  let busy = false;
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
  const done = (el: HTMLElement, a: Animation) => a.finished.then(() => el.remove(), () => el.remove());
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
  /** Emoji that pop out of a plaque and scatter. */
  const burst = (r: DOMRect, icons: string[], n: number, delay = 0, spread = 70) => {
    for (let i = 0; i < n; i++) {
      const el = spawn('fx-icon fx-small', icons[i % icons.length], r);
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const dx = Math.cos(ang) * spread * (0.6 + Math.random() * 0.6);
      const dy = Math.sin(ang) * spread * (0.6 + Math.random() * 0.6) - 20;
      done(
        el,
        el.animate(
          [
            { transform: 'translate(-50%,-50%) scale(0.3)', opacity: 0 },
            { transform: `translate(calc(-50% + ${dx * 0.6}px), calc(-50% + ${dy * 0.6}px)) scale(1.2)`, opacity: 1, offset: 0.3 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`, opacity: 0 },
          ],
          { duration: paced(1000), delay: delay + i * paced(40), easing: 'ease-out', fill: 'backwards' },
        ),
      );
    }
  };
  /** One big icon that lands on a plaque. */
  const stamp = (r: DOMRect, icon: string, delay = 0, ms = 900) => {
    const el = spawn('fx-icon fx-big', icon, r);
    done(
      el,
      el.animate(
        [
          { transform: 'translate(-50%,-50%) scale(2.4)', opacity: 0 },
          { transform: 'translate(-50%,-50%) scale(0.9)', opacity: 1, offset: 0.3 },
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.75 },
          { transform: 'translate(-50%,-50%) scale(1.1)', opacity: 0 },
        ],
        { duration: paced(ms), delay, fill: 'backwards' },
      ),
    );
  };
  /** A jagged lightning bolt striking down onto a plaque, with a white flash. */
  const bolt = (r: DOMRect, delay = 0) => {
    const el = spawn('fx-bolt', '<svg viewBox="0 0 60 200" width="60" height="200"><polygon points="34,0 8,96 28,96 14,200 54,78 32,78 48,0" /></svg>', r, 0, -70);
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
  const shoot = (from: DOMRect, to: DOMRect, ms: number, delay = 0, cls = 'fx-arrow', jitter = 0) => {
    const ox = from.left + from.width / 2;
    const oy = from.top + from.height / 2;
    const dx = to.left + to.width / 2 - ox + (Math.random() - 0.5) * jitter;
    const dy = to.top + to.height / 2 - oy + (Math.random() - 0.5) * jitter;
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
          burst(r, ['🪓', '🗡️', '💢'], 5, at + i * paced(80), 60);
          setTimeout(() => shake(p.dataset.pid!, 7), at + i * paced(80) + paced(200));
        });
        return at + paced(1200);
      }
      case 'feast':
        livingPanels().forEach((p, i) => {
          burst(p.getBoundingClientRect(), ['🍖', '🍶', '🥟', '✨'], 6, at + i * paced(60), 55);
          setTimeout(() => glow(p.dataset.pid!, 'rgba(90,200,120,0.8)'), at + i * paced(60));
        });
        return at + paced(1100);
      case 'supply':
        burst(to, ['🌾', '📦', '🌾'], 6, at, 60);
        return at + paced(900);
      case 'sabotage':
        burst(to, ['🔥', '🔥', '💨'], 8, at, 50);
        stamp(to, '🔥', at);
        setTimeout(() => shake(e.to, 6), at + paced(200));
        return at + paced(1000);
      case 'raid': {
        // an empty hand reaches out from the raider to the target (the card comes back with it as a 'steal' effect)
        if (!from) {
          stamp(to, '✋', at, 700);
          return at + paced(800);
        }
        const el = spawn('fx-steal reach', '<span class="fs-hand">✋</span>', from);
        const dx = to.left + to.width / 2 - (from.left + from.width / 2);
        const dy = to.top + to.height / 2 - (from.top + from.height / 2);
        done(
          el,
          el.animate(
            [
              { transform: 'translate(-50%,-50%) scale(0.6)', opacity: 0 },
              { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.15 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.1)`, opacity: 1, offset: 0.75 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.85)`, opacity: 1, offset: 0.9 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.85)`, opacity: 0 },
            ],
            { duration: paced(850), delay: at, easing: 'ease-in-out', fill: 'backwards' },
          ),
        );
        setTimeout(() => shake(e.to, 4), at + paced(700));
        return at + paced(900);
      }
      case 'duel': {
        stamp(to, '⚔️', at);
        if (from) stamp(from, '⚔️', at);
        burst(to, ['💥', '✨'], 6, at + paced(250), 45);
        return at + paced(1000);
      }
      case 'alliance':
        stamp(to, '🤝', at);
        glow(e.to, 'rgba(111,182,255,0.8)');
        if (e.from) glow(e.from, 'rgba(111,182,255,0.8)');
        return at + paced(900);
      case 'lightning':
        stamp(to, '⛈️', at, 1100);
        bolt(to, at + paced(250));
        return at + paced(1100);
      case 'confine':
        stamp(to, '🔒', at, 1000);
        burst(to, ['⛓️', '⛓️'], 4, at + paced(150), 45);
        return at + paced(1000);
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
    v.preload = 'auto';
    v.src = url;
    v.load();
    return v;
  };
  if (!reduced) {
    for (const g of Object.values(VIDEO_GENERALS)) {
      const src = g.attack;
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
  }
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
    const g = panel(e.from)?.dataset.g;
    const src = g ? VIDEO_GENERALS[g]?.attack : undefined;
    const slot = panel(e.from)?.querySelector<HTMLElement>('.p-portrait');
    if (!src || !slot) return 0;
    const r = slot.getBoundingClientRect();
    if (r.width < 4) return 0;
    const ms = paced(3000);
    const grow = slot.closest('.mine') ? 1.25 : 1.6;
    const box = document.createElement('div');
    box.className = 'cutin-slot';
    Object.assign(box.style, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px`, width: `${r.width}px`, height: `${r.height}px` });
    const v = clip(src);
    v.currentTime = 0;
    box.appendChild(v);
    document.body.appendChild(box);
    v.playbackRate = Math.min(2, Math.max(0.5, 3000 / ms));
    v.play().catch(() => {});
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
      .finished.then(
        () => (putBack(src, v), box.remove()),
        () => (putBack(src, v), box.remove()),
      );
    return ms + paced(150);
  };

  /** Raid: the hand grips a face-down card at the target and carries it back to the raider. */
  function steal(e: Fx): number {
    const from = rectOf(e.from);
    const to = rectOf(e.to);
    sfx('draw');
    if (!from || !to) return 0;
    const el = spawn('fx-steal', '<span class="fs-card"></span><span class="fs-hand">✋</span>', from);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const ms = paced(1150);
    done(
      el,
      el.animate(
        [
          { transform: 'translate(-50%,-50%) scale(0.7) rotate(0deg)', opacity: 0 },
          { transform: 'translate(-50%,-40%) scale(1.05) rotate(-4deg)', opacity: 1, offset: 0.18 },
          { transform: 'translate(-50%,-60%) scale(1.1) rotate(3deg)', opacity: 1, offset: 0.32 },
          { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 30}px)) scale(1.1) rotate(-6deg)`, opacity: 1, offset: 0.62 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.9) rotate(0deg)`, opacity: 1, offset: 0.9 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.7) rotate(0deg)`, opacity: 0 },
        ],
        { duration: ms, easing: 'ease-in-out' },
      ),
    );
    return ms + paced(100);
  }

  function play(e: Fx): number {
    if (e.kind === 'steal') return steal(e);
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
    const gearMode = e.kind === 'strike' ? 'strike' : e.kind === 'guard' ? 'guard' : e.kind === 'gear' ? (e.label?.startsWith('สวม') ? 'equip' : ['leather', 'rattan', 'iron'].includes(gearStyle(e.gear) ?? '') ? 'guard' : 'strike') : null;
    if (!(gearMode && e.gear && gearSfx(e.gear, gearMode))) sfx(e.kind === 'judge' ? (e.good ? 'judgeGood' : 'judgeBad') : e.kind === 'gear' ? 'click' : sound[e.kind]);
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
        if (from && style === 'bow') shoot(from, to, fly, 0, 'fx-arrow fx-shot');
        else if (from && style === 'repeater') [0, 1, 2].forEach((i) => shoot(from, to, paced(300), i * paced(90), 'fx-arrow fx-bolt-small', 40));
        else if (from) travel(e.gear ? gearArt(e.gear, 'flying') : '⚔️', 'fx-icon', fly);
        const land = from ? (style === 'repeater' ? paced(480) : fly) : 0;
        setTimeout(() => {
          switch (style) {
            case 'bow':
            case 'repeater': {
              // the arrow sticks: a sharp ring of dust, no blade strokes
              const ring = spawn('fx-ring hit', '', to);
              done(ring, ring.animate([{ transform: 'translate(-50%,-50%) scale(0.3)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }], { duration: paced(450), easing: 'ease-out' }));
              break;
            }
            case 'polearm': {
              // one long thrust along the line of attack
              const deg = from ? (Math.atan2(to.top - from.top, to.left - from.left) * 180) / Math.PI : 0;
              slashes(to, [deg], 'thrust', 0, 1.5);
              break;
            }
            case 'thunder':
              slashes(to, [-28, 24], 'thunder', paced(140));
              if (!reduced) bolt(to, paced(120));
              break;
            case 'blood':
              slashes(to, [-28, 24, 0], 'blood', paced(110));
              glow(e.to, 'rgba(200,30,40,0.85)');
              break;
            default:
              slashes(to, [-28, 24], style === 'blade' ? 'steel' : '', paced(140));
          }
          if (e.gear) gearTag(to, e.gear, gearName(e.gear), 'weapon', paced(900));
          shake(e.to, style === 'polearm' ? 13 : 10);
        }, land);
        return land + paced(e.gear ? 850 : 750);
      }
      case 'guard': {
        const style = gearStyle(e.gear);
        const el = spawn('fx-icon fx-big', e.gear ? gearArt(e.gear, `big ${style ?? ''}`) : '🛡️', to);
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
        if (style === 'iron' || style === 'leather' || style === 'rattan') burst(to, [style === 'iron' ? '✨' : style === 'rattan' ? '🍂' : '💨'], 6, paced(150), 60);
        if (e.gear) gearTag(to, e.gear, e.label ?? `${gearName(e.gear)} ช่วยรับ`, 'armor', paced(1000));
        glow(e.to, style === 'iron' ? 'rgba(200,215,235,0.9)' : style === 'leather' ? 'rgba(170,110,60,0.85)' : style === 'rattan' ? 'rgba(170,190,90,0.85)' : 'rgba(217,180,74,0.8)');
        return paced(e.gear ? 950 : 800);
      }
      case 'gear': {
        if (!e.gear) return 0;
        const style = gearStyle(e.gear);
        gearTag(to, e.gear, e.label ?? gearName(e.gear), e.good === false ? 'bad' : e.good ? 'good' : '', paced(1500));
        if (style === 'thunder' && !reduced) bolt(to);
        glow(e.to, e.good === false ? 'rgba(255,90,74,.8)' : 'rgba(217,180,74,.8)');
        if (e.good === false) shake(e.to, 6);
        return paced(900);
      }
      case 'damage': {
        const flash = spawn('fx-flash', '', to);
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
        const el = spawn('fx-icon fx-big', '💀', to);
        done(el, el.animate([{ transform: 'translate(-50%,-50%) scale(2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.4 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: paced(1200) }));
        return paced(900);
      }
      case 'tactic': {
        const label = `🎴 ${e.label ?? ''}`;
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
        if (from) travel('⚡', 'fx-icon fx-big', paced(900));
        announce(`⚡ <b>${esc(e.label ?? '')}</b> ย้ายจาก ${nameOf(e.from)} ไปหา ${nameOf(e.to)}`, 'warn', paced(2400));
        setTimeout(() => {
          stamp(to, '⛈️', 0, 1000);
          glow(e.to, 'rgba(255,214,59,0.85)');
        }, from ? paced(900) : 0);
        return paced(1900);
      }
      case 'nullify': {
        const el = spawn('fx-icon fx-big', '🚫', to);
        done(el, el.animate([{ transform: 'translate(-50%,-50%) scale(2.2) rotate(-20deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: paced(900) }));
        return paced(600);
      }
      case 'judge': {
        if (e.label === 'ฟ้าผ่า' && !e.good && !reduced) bolt(to, paced(900));
        // a small tag over the judged player…
        const el = spawn(`fx-pill ${e.good ? 'good' : 'bad'}`, `🎴 ${e.good ? '✓' : '✗'}`, to, 0, -to.height / 2);
        done(el, el.animate([{ transform: 'translate(-50%,-50%) rotateY(90deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotateY(0)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.85 }, { transform: 'translate(-50%,-50%)', opacity: 0 }], { duration: paced(2600) }));
        glow(e.to, e.good ? 'rgba(111,224,143,.8)' : 'rgba(255,90,74,.8)');
        // …and the card itself, big in the middle, so the whole table sees what came up
        if (e.card) {
          const c = e.card;
          const name = panel(e.to)?.querySelector('.p-name')?.textContent?.trim() ?? '';
          const box = document.createElement('div');
          box.className = `judge-reveal ${e.good ? 'good' : 'bad'}`;
          takeCentre(box);
          box.innerHTML = `
            <div class="jr-title">🎴 <b>${esc(name)}</b> เปิดการ์ดตัดสิน${e.label ? ` · ${esc(e.label)}` : ''}</div>
            <div class="jr-card-wrap">${cardFace(c, 'jr-card')}</div>
            <div class="jr-result">${e.good ? '✓ ผลดีต่อ' : '✗ ผลร้ายต่อ'} ${esc(name)}</div>`;
          L.appendChild(box);
          const card = box.querySelector<HTMLElement>('.jr-card')!;
          card.animate([{ transform: 'rotateY(180deg) scale(.7)' }, { transform: 'rotateY(0) scale(1.08)', offset: 0.7 }, { transform: 'rotateY(0) scale(1)' }], { duration: paced(650), easing: 'ease-out', fill: 'backwards' });
          done(box, box.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }], { duration: paced(2600) }));
        }
        return paced(e.card ? 1900 : 800);
      }
    }
    return 0;
  }

  const next = () => {
    const e = queue.shift();
    if (!e) {
      busy = false;
      return;
    }
    busy = true;
    const wait = play(e);
    setTimeout(next, wait);
  };

  setFxProbe(() => busy || queue.length > 0 || !!(centre && centre.isConnected));

  return {
    update(v: PlayerView) {
      const list = v.fx ?? [];
      const top = list.length ? list[list.length - 1].n : 0;
      if (last === null || reduced) {
        last = top; // nothing replays when the board first opens
        return;
      }
      const fresh = list.filter((e) => e.n > last! && e.kind !== 'draw'); // draws fly in draw.ts
      last = Math.max(last, top);
      // far behind (tab was hidden): only the last few are worth showing
      queue.push(...fresh.slice(-12));
      if (queue.length > 16) queue.splice(0, queue.length - 16);
      if (!busy) setTimeout(next, 30); // let the board render first
    },
    stop() {
      queue.length = 0;
      L.innerHTML = '';
    },
  };
}
