/**
 * What stays on a player's box while a delayed tactic sits in front of them:
 * - confine: gold-and-iron chains along all four edges with a padlock hanging at one corner
 * - lightning: crackling bolts running round the edges, flickering
 * Drawn as part of the board (it re-renders often), so it must look right from any frame: every
 * animation here loops, and the lightning's shape comes from the card id so it does not jump on re-render.
 */

/** A padlock, iron body with a gold shackle and keyhole. */
function padlockSvg(): string {
  return `<svg viewBox="0 0 40 48" aria-hidden="true">
    <path d="M11,22 L11,14 Q11,4 20,4 Q29,4 29,14 L29,22" fill="none" stroke="#1a120b" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M11,22 L11,14 Q11,4 20,4 Q29,4 29,14 L29,22" fill="none" stroke="#f0c75a" stroke-width="4.5" stroke-linecap="round"/>
    <rect x="4" y="20" width="32" height="25" rx="5" fill="#c9982e" stroke="#1a120b" stroke-width="2.2"/>
    <rect x="7" y="23" width="26" height="4" rx="2" fill="#fbe29a" opacity=".75"/>
    <circle cx="20" cy="32" r="4" fill="#120c08"/>
    <path d="M18.4,33 L17.6,40 L22.4,40 L21.6,33 Z" fill="#120c08"/>
    <circle cx="9" cy="41" r="1.4" fill="#7a5512"/><circle cx="31" cy="41" r="1.4" fill="#7a5512"/>
  </svg>`;
}

/** Small seeded random, so a card always gets the same bolt shape. */
function seeded(seed: number) {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/** A jagged loop round the box, in a 0–100 square stretched over it. */
function boltLoop(seed: number, inset: number, wob: number): string {
  const r = seeded(seed);
  const pts: [number, number][] = [];
  const side = (x0: number, y0: number, x1: number, y1: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const f = i / n;
      const jx = y0 === y1 ? 0 : (r() * 2 - 1) * wob;
      const jy = x0 === x1 ? 0 : (r() * 2 - 1) * wob;
      pts.push([x0 + (x1 - x0) * f + jx, y0 + (y1 - y0) * f + jy]);
    }
  };
  const a = inset;
  const b = 100 - inset;
  side(a, a, b, a, 14);
  side(b, a, b, b, 8);
  side(b, b, a, b, 14);
  side(a, b, a, a, 8);
  return `M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')} Z`;
}

function lightningHtml(seed: number): string {
  const loops = [boltLoop(seed, 2, 2.4), boltLoop(seed + 7, 3, 3), boltLoop(seed + 13, 1.5, 2)];
  return `<div class="bind bind-lightning" aria-hidden="true">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      ${loops.map((d, i) => `<path class="bl-halo l${i}" d="${d}"/><path class="bl-core l${i}" d="${d}"/>`).join('')}
    </svg>
    <i class="bl-spark s0"></i><i class="bl-spark s1"></i><i class="bl-spark s2"></i>
  </div>`;
}

function chainsHtml(): string {
  return `<div class="bind bind-confine" aria-hidden="true">
    <i class="bc-edge top"></i><i class="bc-edge bottom"></i><i class="bc-edge left"></i><i class="bc-edge right"></i>
    <span class="bc-lock">${padlockSvg()}</span>
  </div>`;
}

/** The overlays for a player's delayed tactics (by card kind and id). */
export function bindsHtml(delayed: { kind: string; id: number }[]): string {
  return delayed
    .map((c) => (c.kind === 'confine' ? chainsHtml() : c.kind === 'lightning' ? lightningHtml(c.id) : ''))
    .join('');
}

/* ---------------------------------------------------------------- a fallen general ---------------- */

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/**
 * Cracks across a fallen general's box: jagged lines running out from one point of impact, with a few
 * branches and a broken ring round the impact. The shape comes from the player's id, so the cracks drawn
 * by the death effect and the ones left on the box afterwards are the same lines.
 */
export function cracksSvg(pid: string): string {
  const r = seeded(hash(pid) % 2147483646 || 7);
  const cx = 30 + r() * 25;
  const cy = 35 + r() * 30;
  const paths: string[] = [];
  const rays = 7;
  for (let i = 0; i < rays; i++) {
    let a = (i / rays) * Math.PI * 2 + (r() - 0.5) * 0.6;
    let x = cx;
    let y = cy;
    let d = `M${x.toFixed(1)},${y.toFixed(1)}`;
    const steps = 4 + Math.floor(r() * 3);
    for (let s = 0; s < steps; s++) {
      a += (r() - 0.5) * 0.7;
      const len = 7 + r() * 11;
      x += Math.cos(a) * len;
      y += Math.sin(a) * len * 1.15;
      d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
      if (s === 1 && r() < 0.7) {
        // a branch splitting off
        const b = a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.5);
        const bx = x + Math.cos(b) * (6 + r() * 8);
        const by = y + Math.sin(b) * (6 + r() * 8);
        paths.push(`M${x.toFixed(1)},${y.toFixed(1)} L${bx.toFixed(1)},${by.toFixed(1)} L${(bx + Math.cos(b + 0.4) * 5).toFixed(1)},${(by + Math.sin(b + 0.4) * 5).toFixed(1)}`);
      }
    }
    paths.unshift(d);
  }
  // the broken ring round the impact
  let ring = '';
  for (let k = 0; k <= 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const rr = 5 + r() * 3;
    const p = `${(cx + Math.cos(a) * rr * 1.25).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`;
    ring += k === 0 || r() < 0.25 ? ` M${p}` : ` L${p}`;
  }
  paths.push(ring.trim());
  const lines = paths.map((d, i) => `<path d="${d}" pathLength="1" style="--i:${i}"/>`).join('');
  return `<svg class="cracks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" data-cx="${cx.toFixed(1)}" data-cy="${cy.toFixed(1)}">
    <g class="ck-dark">${lines}</g><g class="ck-light">${lines}</g></svg>`;
}

/** What stays on a fallen general's box: drained of colour, cracked, with a red "สิ้นชีพ" seal. */
export function deathHtml(pid: string): string {
  return `<div class="death" aria-label="สิ้นชีพ"><i class="death-veil"></i>${cracksSvg(pid)}<span class="dead-seal"><b>สิ้นชีพ</b></span></div>`;
}
