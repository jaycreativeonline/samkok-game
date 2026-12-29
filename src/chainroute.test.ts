import { describe, expect, it } from 'vitest';
import { type Box, type Scene, ChainMemory, crossing, linkUp, rounded, route } from './chainroute';

const box = (l: number, t: number, r: number, b: number): Box => ({ l, t, r, b });
// real tables, measured in the browser
const TABLES: Record<string, Scene> = {
  'desktop, 8 players': {
    boxes: [box(196, 138, 379, 234), box(385, 120, 575, 240), box(581, 138, 764, 234), box(774, 254, 956, 370), box(774, 380, 956, 476), box(50, 593, 310, 852), box(4, 380, 186, 476), box(4, 264, 186, 360)],
    soft: [box(97, 522, 840, 566), box(28, 505, 82, 575), box(960, 90, 1270, 545), box(320, 620, 960, 820)],
    bounds: box(6, 106, 1274, 866),
  },
  'desktop, 5 players': {
    boxes: [box(253, 190, 471, 293), box(485, 170, 712, 301), box(726, 190, 944, 293), box(50, 593, 310, 852), box(16, 322, 235, 425)],
    soft: [box(97, 522, 840, 566)],
    bounds: box(6, 156, 1274, 866),
  },
  'phone, 8 players': {
    boxes: [box(261, 103, 382, 191), box(261, 201, 382, 276), box(261, 286, 382, 360), box(8, 436, 390, 571), box(8, 286, 129, 360), box(8, 201, 129, 276), box(8, 103, 129, 191), box(135, 103, 255, 191)],
    soft: [box(50, 380, 380, 405)],
    bounds: box(6, 89, 384, 585),
  },
};

describe.each(Object.entries(TABLES))('chains go round the players: %s', (_, sc) => {
  const n = sc.boxes.length;
  const over = (path: { x: number; y: number }[], skip: number[]) =>
    sc.boxes.flatMap((b, i) => (!skip.includes(i) && path.slice(1).some((p, k) => crossing(path[k], p, b) > 0.01) ? [i + 1] : []));

  it('between any two players, never over a third (nor back over their own boxes)', () => {
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const path = rounded(route(sc, a, b));
        expect(over(path, [a, b]), `${a + 1} to ${b + 1}`).toEqual([]);
        for (const k of [a, b]) expect(path.slice(1).reduce((m, p, i) => m + crossing(path[i], p, sc.boxes[k]), 0), `${a + 1} to ${b + 1}`).toBeLessThan(2);
      }
  });

  it('two groups at once: everyone joined, nobody covered', () => {
    for (let cut = 2; cut <= n - 2; cut++) {
      const all = Array.from({ length: n }, (_, i) => (i * 3) % n).filter((x, i, l) => l.indexOf(x) === i);
      const groups = [all.slice(0, cut), all.slice(cut)];
      for (const g of groups) {
        const runs = linkUp(sc, g);
        expect(runs).toHaveLength(Math.max(0, g.length - 1));
        for (const { path: r } of runs) {
          const owners = sc.boxes.flatMap((b, i) => ([r[0], r[r.length - 1]].some((p) => p.x >= b.l && p.x <= b.r && p.y >= b.t && p.y <= b.b) ? [i] : []));
          expect(over(rounded(r), owners)).toEqual([]);
        }
      }
    }
  });

  it('keeps its shape from turn to turn while the boxes shift a little', () => {
    const ids = sc.boxes.map((_, i) => `p${i}`);
    for (let g = 0; g < 12; g++) {
      const group = ids.filter((_, i) => (i * 5 + g * 3) % 7 < 3);
      if (group.length < 2) continue;
      const mem = new ChainMemory();
      const first = mem.paths(sc, ids, [[group], []], 'w')[0];
      // on each player's turn: his box grows by a line of marks, the row moves, a turn flag gets in the way
      for (let turn = 0; turn < n; turn++) {
        const boxes = sc.boxes.map((b, i) => (i === turn ? box(b.l, b.t - 3, b.r, b.b + 5) : b));
        const now = mem.paths({ ...sc, boxes, soft: [...sc.soft, box(boxes[turn].l + 40, boxes[turn].t - 12, boxes[turn].l + 120, boxes[turn].t + 8)] }, ids, [[group], []], 'w')[0];
        expect(now.map((p) => p.length)).toEqual(first.map((p) => p.length));
        now.forEach((p, i) => p.forEach((q, j) => expect(Math.hypot(q.x - first[i][j].x, q.y - first[i][j].y)).toBeLessThan(6)));
      }
      expect(mem.paths(sc, ids, [[group], []], 'w')[0]).toEqual(first);
    }
  });

  it('one more player chained: the chains already there stay; one let go: only his go', () => {
    const ids = sc.boxes.map((_, i) => `p${i}`);
    const mem = new ChainMemory();
    const two = mem.paths(sc, ids, [[['p0', 'p2']]], 'w')[0];
    const three = mem.paths(sc, ids, [[['p0', 'p2', 'p3']]], 'w')[0];
    expect(three).toHaveLength(2);
    expect(three[0]).toEqual(two[0]);
    expect(mem.paths(sc, ids, [[['p0', 'p2']]], 'w')[0]).toEqual(two);
  });

  it('pairs bound apart are drawn apart, each between its own two', () => {
    const ids = sc.boxes.map((_, i) => `p${i}`);
    const mem = new ChainMemory();
    const touches = (path: { x: number; y: number }[], i: number) => [path[0], path[path.length - 1]].some((p) => { const b = sc.boxes[i]; return p.x >= b.l - 0.01 && p.x <= b.r + 0.01 && p.y >= b.t - 0.01 && p.y <= b.b + 0.01; });
    const one = mem.paths(sc, ids, [[['p0', 'p3']], []], 'w')[0];
    const two = mem.paths(sc, ids, [[['p0', 'p3'], ['p1', 'p4']], []], 'w')[0];
    expect(two).toHaveLength(2);
    expect(two[0]).toEqual(one[0]);
    expect([0, 3].every((i) => touches(two[0], i)) && [1, 4].every((i) => touches(two[1], i))).toBe(true);
    // bound to p3, not to whoever is nearest
    const three = mem.paths(sc, ids, [[['p0', 'p3'], ['p1', 'p4'], ['p2', 'p3']], []], 'w')[0];
    expect(touches(three[2], 2) && touches(three[2], 3)).toBe(true);
  });

  it('a box moved across a chain: it goes round, and comes back when the way is free', () => {
    const ids = sc.boxes.map((_, i) => `p${i}`);
    const mem = new ChainMemory();
    const first = mem.paths(sc, ids, [[['p0', 'p3']]], 'w')[0];
    const boxes = sc.boxes.map((b) => box(b.l, b.t * 0.8, b.r, b.t * 0.8 + (b.b - b.t)));
    const now = mem.paths({ ...sc, boxes }, ids, [[['p0', 'p3']]], 'w')[0][0];
    expect(boxes.some((b, i) => i !== 0 && i !== 3 && now.slice(1).some((q, k) => crossing(now[k], q, box(b.l + 1, b.t + 1, b.r - 1, b.b - 1)) > 0.01))).toBe(false);
    expect(mem.paths(sc, ids, [[['p0', 'p3']]], 'w')[0]).toEqual(first);
  });
});
