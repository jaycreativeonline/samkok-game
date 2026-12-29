/**
 * ⛓️ โซ่ตรวน and 🔥⛓️ โซ่เพลิง drawn as real chains between the boxes of those bound to each other:
 * an SVG layer over the table, redrawn after every board render and on resize. The chains go round
 * the other players' boxes, never over them (src/chainroute.ts finds the way), and keep that way from turn to turn.
 */
import { type Box, type Pt, type Scene, ChainMemory, lengthOf, rounded, walk } from './chainroute';

const LINK = 13; // px between links

function linksAlong(path: Pt[], cls: string): string {
  const curve = rounded(path);
  const len = lengthOf(curve);
  if (len < 1) return '';
  const step = len / Math.max(1, Math.round(len / LINK));
  let i = 0;
  let out = '';
  walk(curve, step - 1e-6, (p, angle) => {
    const at = `cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" transform="rotate(${((angle * 180) / Math.PI).toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})"`;
    // links alternate: one seen face-on (an open ring), the next edge-on (a bar)
    out += i++ % 2 === 0 ? `<ellipse class="${cls} lk-face" rx="8.5" ry="4.6" ${at}/>` : `<ellipse class="${cls} lk-edge" rx="8" ry="1.7" ${at}/>`;
  });
  return out;
}

const KINDS = ['lk-iron', 'lk-fire'];

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { l: r.left, t: r.top, r: r.right, b: r.bottom };
};

/** The last drawing, kept while nothing has moved: the board re-renders far more often than chains change. */
let last = { key: '', body: '' };
let memory = new ChainMemory();

/** The pairs on iron chains at the last render, for drawing again when only the window changes. */
let pairs: [string, string][] = [];

export function drawChains(root: HTMLElement, links = pairs) {
  pairs = links;
  root.querySelector('.chain-layer')?.remove();
  const panels = [...root.querySelectorAll<HTMLElement>('.player[data-pid]')];
  const here = new Set(panels.map((p) => p.dataset.pid!));
  const burning = panels.flatMap((p) => (p.classList.contains('fire-chained') && !p.classList.contains('dead') ? [p.dataset.pid!] : []));
  // iron runs between each two that were bound; the fire chain goes round everyone on it
  const groups: string[][][] = [links.filter((l) => l.every((id) => here.has(id))), burning.length > 1 ? [burning] : []];
  if (!groups.some((g) => g.length)) {
    memory = new ChainMemory();
    return;
  }

  const boxes = panels.map(boxOf);
  const soft = [...root.querySelectorAll('.status-slot, .deck-pile, .gdeck-pile, .discard-pile, .hand, .log-wrap')].map(boxOf).filter((b) => b.r > b.l && b.b > b.t);
  const bounds: Box = { l: 6, t: Math.min(...boxes.map((b) => b.t)) - 14, r: document.documentElement.clientWidth - 6, b: Math.max(...boxes.map((b) => b.b)) + 14 };
  const key = JSON.stringify([groups, boxes, soft, bounds], (_, x) => (typeof x === 'number' ? Math.round(x) : x));
  if (key !== last.key) {
    const sc: Scene = { boxes, soft, bounds };
    // a phone's height changes by itself as its address bar comes and goes
    const size = `${window.innerWidth}${window.innerWidth > 640 ? `x${window.innerHeight}` : ''}`;
    const ids = panels.map((p) => p.dataset.pid!);
    const body = memory
      .paths(sc, ids, groups, size)
      .map((paths, k) => {
        const lk = KINDS[k];
        return paths
          .map((path) => {
            // a hook bolted to each box, the links between
            const hook = (q: Pt) => `<circle class="lk-bolt ${lk}" cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="4.5"/>`;
            return `<g class="chain-run ${lk}-run">${linksAlong(path, lk)}${hook(path[0])}${hook(path[path.length - 1])}</g>`;
          })
          .join('');
      })
      .join('');
    last = { key, body };
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'chain-layer');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<defs><filter id="lk-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${last.body}`;
  root.appendChild(svg);
}

/** Keeps the chains in place when the window changes size, something scrolls, or late fonts move the boxes. */
export function watchChains(root: HTMLElement) {
  let t = 0;
  const again = () => {
    cancelAnimationFrame(t);
    t = requestAnimationFrame(() => drawChains(root));
  };
  window.addEventListener('resize', again);
  window.addEventListener('scroll', again, true);
  void document.fonts?.ready.then(again);
}
