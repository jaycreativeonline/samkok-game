import type { Fx, PlayerView } from '../shared/engine';
import { paced } from './speed';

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

  /** Plays one effect; resolves when the next one may start. */
  function play(e: Fx): number {
    const to = rectOf(e.to);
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
        const fly = paced(380);
        if (from) travel('⚔️', 'fx-icon', fly);
        setTimeout(() => {
          // two crossing blade strokes, the second a beat after the first
          [-28, 24].forEach((deg, i) => {
            const slash = spawn('fx-slash', '', to);
            slash.style.width = `${to.width * 1.1}px`;
            done(
              slash,
              slash.animate(
                [
                  { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(0)`, opacity: 1 },
                  { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1)`, opacity: 1, offset: 0.35 },
                  { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1)`, opacity: 1, offset: 0.7 },
                  { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1.05)`, opacity: 0 },
                ],
                { duration: paced(650), delay: i * paced(140), easing: 'ease-out', fill: 'backwards' },
              ),
            );
          });
          shake(e.to, 10);
        }, from ? fly : 0);
        return (from ? fly : 0) + paced(750);
      }
      case 'guard': {
        const el = spawn('fx-icon fx-big', '🛡️', to);
        done(
          el,
          el.animate(
            [
              { transform: 'translate(-50%,-50%) scale(0.3)', opacity: 0 },
              { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 1, offset: 0.35 },
              { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.7 },
              { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 },
            ],
            { duration: paced(800) },
          ),
        );
        const ring = spawn('fx-ring', '', to);
        done(ring, ring.animate([{ transform: 'translate(-50%,-50%) scale(0.4)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(2.2)', opacity: 0 }], { duration: paced(700), easing: 'ease-out' }));
        glow(e.to, 'rgba(217,180,74,0.8)');
        return paced(800);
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
        if (from) {
          travel(label, 'fx-pill', paced(520));
          return paced(600);
        }
        const el = spawn('fx-pill', label, to, 0, -to.height / 2);
        done(el, el.animate([{ transform: 'translate(-50%,-50%) scale(0.5)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.1)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-70%) scale(1)', opacity: 0 }], { duration: paced(1000) }));
        return paced(600);
      }
      case 'nullify': {
        const el = spawn('fx-icon fx-big', '🚫', to);
        done(el, el.animate([{ transform: 'translate(-50%,-50%) scale(2.2) rotate(-20deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: paced(900) }));
        return paced(600);
      }
      case 'judge': {
        const el = spawn(`fx-pill ${e.good ? 'good' : 'bad'}`, `🎴 ${e.label ?? ''} ${e.good ? '✓' : '✗'}`, to, 0, -to.height / 2);
        done(el, el.animate([{ transform: 'translate(-50%,-50%) rotateY(90deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotateY(0)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-50%)', opacity: 1, offset: 0.8 }, { transform: 'translate(-50%,-50%)', opacity: 0 }], { duration: paced(1300) }));
        return paced(800);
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

  return {
    update(v: PlayerView) {
      const list = v.fx ?? [];
      const top = list.length ? list[list.length - 1].n : 0;
      if (last === null || reduced) {
        last = top; // nothing replays when the board first opens
        return;
      }
      const fresh = list.filter((e) => e.n > last!);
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
