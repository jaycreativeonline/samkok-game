/**
 * ⛓️ โซ่ตรวน and 🔥⛓️ โซ่เพลิง drawn as real chains between the portraits of everyone chained:
 * an SVG layer over the table, redrawn after every board render and on resize.
 */
const LINK = 13; // px between links

function linksBetween(x1: number, y1: number, x2: number, y2: number, cls: string): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return '';
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const n = Math.max(2, Math.floor(len / LINK));
  let out = '';
  for (let i = 0; i <= n; i++) {
    const x = x1 + (dx * i) / n;
    const y = y1 + (dy * i) / n;
    // links alternate: one seen face-on (an open ring), the next edge-on (a bar)
    out +=
      i % 2 === 0
        ? `<ellipse class="${cls} lk-face" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="8.5" ry="4.6" transform="rotate(${deg.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`
        : `<ellipse class="${cls} lk-edge" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="8" ry="1.7" transform="rotate(${deg.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }
  return out;
}

export function drawChains(root: HTMLElement) {
  root.querySelector('.chain-layer')?.remove();
  const panels = [...root.querySelectorAll<HTMLElement>('.player[data-pid]')];
  // seat order: the number badge on each box
  const seat = (p: HTMLElement) => Number(p.querySelector('.seat-no')?.textContent ?? 0);
  const groups: [string, string, number][] = [
    ['chained', 'lk-iron', 0],
    ['fire-chained', 'lk-fire', 1],
  ];
  const box = (p: HTMLElement) => p.getBoundingClientRect();
  /** Where the line from the centre of r toward (tx,ty) leaves r: the chain starts at the box's edge. */
  const edge = (r: DOMRect, tx: number, ty: number) => {
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = tx - cx;
    const dy = ty - cy;
    const k = Math.min(dx ? r.width / 2 / Math.abs(dx) : Infinity, dy ? r.height / 2 / Math.abs(dy) : Infinity, 1);
    return { x: cx + dx * k, y: cy + dy * k };
  };
  let body = '';
  for (const [cls, lk, k] of groups) {
    const list = panels.filter((p) => p.classList.contains(cls)).sort((a, b) => seat(a) - seat(b));
    if (list.length < 2) continue;
    const pts = list.map(box);
    // two kinds of chain on the same players run side by side instead of on top of each other
    const both = panels.some((p) => p.classList.contains('chained')) && panels.some((p) => p.classList.contains('fire-chained'));
    const off = both ? (k === 0 ? -5 : 5) : 0;
    const ring = pts.length > 2 ? [...pts, pts[0]] : pts;
    for (let i = 0; i < ring.length - 1; i++) {
      const ra = ring[i];
      const rb = ring[i + 1];
      const ca = { x: ra.left + ra.width / 2, y: ra.top + ra.height / 2 };
      const cb = { x: rb.left + rb.width / 2, y: rb.top + rb.height / 2 };
      const a = edge(ra, cb.x, cb.y);
      const b = edge(rb, ca.x, ca.y);
      const len = Math.hypot(cb.x - ca.x, cb.y - ca.y) || 1;
      const nx = (-(cb.y - ca.y) / len) * off;
      const ny = ((cb.x - ca.x) / len) * off;
      // a hook bolted to each box, then the links across the gap
      const hook = (q: { x: number; y: number }) => `<circle class="lk-bolt ${lk}" cx="${(q.x + nx).toFixed(1)}" cy="${(q.y + ny).toFixed(1)}" r="4.5"/>`;
      body += `<g class="chain-run ${lk}-run">${linksBetween(a.x + nx, a.y + ny, b.x + nx, b.y + ny, lk)}${hook(a)}${hook(b)}</g>`;
    }
  }
  if (!body) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'chain-layer');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<defs><filter id="lk-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${body}`;
  root.appendChild(svg);
}

/** Keeps the chains in place when the window changes size. */
export function watchChains(root: HTMLElement) {
  let t = 0;
  const again = () => {
    cancelAnimationFrame(t);
    t = requestAnimationFrame(() => drawChains(root));
  };
  window.addEventListener('resize', again);
  window.addEventListener('scroll', again, true);
}
