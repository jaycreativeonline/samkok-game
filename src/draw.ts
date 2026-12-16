import { sfx } from './sound';
import type { PlayerView } from '../shared/engine/view';

/**
 * Card-draw animation: when cards are drawn, card backs leave the deck pile and fly
 * to where they land. In your own hand the card then turns face up; for other players
 * the backs fly to their plaque.
 */

/** Ids of my cards still in the air: the hand hides them until they land. */
export const arriving = new Set<number>();

/** Where the player just tapped the floating deck: the next draw flies out from there. */
let tapOrigin: { rect: DOMRect; at: number } | null = null;
export function setDrawOrigin(rect: DOMRect) {
  tapOrigin = { rect, at: Date.now() };
}

export function createDrawPlayer(root: HTMLElement, rerender: () => void) {
  let lastHand: number[] | null = null;

  /**
   * One card back flying from `from` to `to`. The card is laid out at its landing size and
   * scaled down to the deck card's size at the start, so it grows smoothly in flight and
   * lands at exactly the size of the card it becomes: no jump in size at either end.
   */
  function fly(from: DOMRect, to: DOMRect, delay: number, small: boolean, done?: () => void, face?: HTMLElement) {
    const el = document.createElement('div');
    el.className = `fly-card${small ? ' small' : ''}${face ? ' flip3d' : ''}`;
    let inner: HTMLElement | null = null;
    if (face) {
      // two-sided: the back shows in flight, the face is waiting behind it
      el.innerHTML = '<div class="fc-inner"><div class="fc-back"></div><div class="fc-front"><div class="in-game fc-scope"><div class="hand fc-hand"></div></div></div></div>';
      el.querySelector('.fc-hand')!.appendChild(face);
      inner = el.querySelector<HTMLElement>('.fc-inner');
    }
    el.style.left = `${to.left}px`;
    el.style.top = `${to.top}px`;
    el.style.width = `${to.width}px`;
    el.style.height = `${to.height}px`;
    // (outside the board, which is redrawn often; the face sits in a little in-game hand of its own so it looks the same)
    document.body.appendChild(el);
    setTimeout(() => sfx('draw'), delay);
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const s0 = from.width / to.width;
    const sMid = (s0 + 1) / 2 + 0.08;
    const lift = Math.min(70, Math.abs(dy) * 0.25 + 20);
    const anim = el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${s0})`, opacity: 0, offset: 0 },
        { transform: `translate(${dx * 0.92}px, ${dy * 0.92 - 6}px) scale(${s0 * 1.04})`, opacity: 1, offset: 0.1 },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(${sMid}) rotate(-3deg)`, opacity: 1, offset: 0.55 },
        { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1, offset: 1 },
      ],
      { duration: small ? 560 : 720, delay, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'both' },
    );
    anim.onfinish = () => {
      if (inner) {
        // land face down, then turn face up; the real card is shown the moment the turn ends
        inner.animate(
          [{ transform: 'rotateY(0deg) translateY(0)' }, { transform: 'rotateY(-90deg) translateY(-8px)', offset: 0.5 }, { transform: 'rotateY(-180deg) translateY(0)' }],
          { duration: 420, easing: 'ease-in-out', fill: 'forwards' },
        ).onfinish = () => {
          done?.();
          el.remove();
        };
        return;
      }
      done?.();
      // cross-fade into the real card instead of popping
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: small ? 160 : 260, easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove();
    };
  }

  /** A box the size of one small card back, centred on an element. */
  function smallBox(el: Element) {
    const r = el.getBoundingClientRect();
    const w = 22;
    const h = 32;
    return new DOMRect(r.left + r.width / 2 - w / 2, r.top + r.height / 2 - h / 2, w, h);
  }

  /** Draws are told by the game itself ('draw' effects), so a card counts however it came off the deck. */
  let lastFx: number | null = null;

  return {
    /** Call after each render with the new view. */
    update(v: PlayerView) {
      const list = v.fx ?? [];
      const top = list.length ? list[list.length - 1].n : 0;
      const fresh = lastFx === null ? [] : list.filter((e) => e.kind === 'draw' && e.n > lastFx!);
      lastFx = lastFx === null ? top : Math.max(lastFx, top);
      const drawn = new Map<string, number>();
      for (const e of fresh) drawn.set(e.to, (drawn.get(e.to) ?? 0) + (Number(e.label) || 1));
      const deck = root.querySelector('.deck-pile');
      if (deck && lastHand && v.phase === 'play' && drawn.size) {
        const tapped = tapOrigin && Date.now() - tapOrigin.at < 4000 ? tapOrigin.rect : null;
        tapOrigin = null;
        const from = tapped ?? (deck.querySelector('.cb') ?? deck).getBoundingClientRect();
        // deal round-robin from the current player, like a real dealer: card i to seat k
        const n = v.players.length;
        const order = (pid: string) => {
          const seat = v.players.find((p) => p.id === pid)!.seat;
          return (seat - v.current + n) % n;
        };
        const gap = 110;
        const delayFor = (pid: string, i: number) => (i * n + order(pid)) * gap;
        // my own new cards: drawn cards go to the end of the hand
        const mine = drawn.get(v.you) ?? 0;
        const newIds = v.hand.map((c) => c.id).filter((id) => !lastHand!.includes(id));
        newIds.slice(-mine || newIds.length).slice(0, mine).forEach((id, i) => {
          const target = root.querySelector<HTMLElement>(`.hand .card[data-id="${id}"]`);
          if (!target) return;
          arriving.add(id);
          const face = target.cloneNode(true) as HTMLElement;
          face.classList.remove('arriving', 'selected', 'discarding');
          target.classList.add('arriving');
          fly(from, target.getBoundingClientRect(), delayFor(v.you, i), false, () => {
            arriving.delete(id);
            const t = root.querySelector<HTMLElement>(`.hand .card[data-id="${id}"]`);
            if (t) {
              t.classList.remove('arriving');
              t.classList.add('landed');
              setTimeout(() => t.classList.remove('landed'), 400);
            }
            if (arriving.size === 0) rerender();
          }, face);
        });
        // everyone else: backs to their plaque
        for (const p of v.players) {
          if (p.id === v.you) continue;
          const gained = drawn.get(p.id) ?? 0;
          if (gained <= 0) continue;
          const plaque = root.querySelector<HTMLElement>(`.player[data-pid="${p.id}"] .hand-backs`) ?? root.querySelector<HTMLElement>(`.player[data-pid="${p.id}"]`);
          if (!plaque) continue;
          for (let i = 0; i < Math.min(gained, 4); i++) fly(from, smallBox(plaque), delayFor(p.id, i), true);
        }
      }
      lastHand = [...v.hand, ...v.plans].map((c) => c.id);
    },
  };
}
