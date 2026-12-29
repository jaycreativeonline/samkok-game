/**
 * Finds the way a chain takes from one player's box to another without crossing anyone else's box.
 * Like a rope pulled tight: straight when nothing is in the way, else bent round the corners of the boxes between.
 */
export interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}
export interface Pt {
  x: number;
  y: number;
}
interface Node extends Pt {
  /** For a point on a box's edge: which box, and the way out of it. */
  own?: number;
  ox?: number;
  oy?: number;
  /** Extra length, so the middle of an edge is liked a little better than its ends. */
  bias?: number;
}
export interface Scene {
  boxes: Box[];
  /** Places a chain may cross but had better not (the status line, the hand, the log). */
  soft: Box[];
  bounds: Box;
}

const grow = (b: Box, m: number): Box => ({ l: b.l - m, t: b.t - m, r: b.r + m, b: b.b + m });
const inside = (p: Pt, b: Box) => p.x > b.l && p.x < b.r && p.y > b.t && p.y < b.b;

/** The length of the part of p–q that lies inside b (0 when it only touches the edge). */
export function crossing(p: Pt, q: Pt, b: Box): number {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  let t0 = 0;
  let t1 = 1;
  for (const [d, lo, hi] of [
    [dx, b.l - p.x, b.r - p.x],
    [dy, b.t - p.y, b.b - p.y],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (lo >= 0 || hi <= 0) return 0;
      continue;
    }
    t0 = Math.max(t0, Math.min(lo / d, hi / d));
    t1 = Math.min(t1, Math.max(lo / d, hi / d));
  }
  return t1 - t0 > 1e-6 ? (t1 - t0) * Math.hypot(dx, dy) : 0;
}

/** Cells other chains already run through, so two chains don't lie on top of each other. */
export class Used {
  private cells = new Set<string>();
  add(path: Pt[]) {
    walk(path, 5, (p) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) this.cells.add(`${Math.round(p.x / 8) + i},${Math.round(p.y / 8) + j}`);
    });
  }
  /** About how much of p–q runs along them. */
  along(p: Pt, q: Pt): number {
    if (!this.cells.size) return 0;
    let n = 0;
    walk([p, q], 8, (x) => {
      if (this.cells.has(`${Math.round(x.x / 8)},${Math.round(x.y / 8)}`)) n += 8;
    });
    return n;
  }
}

/** Calls f every `step` px along a path. */
export function walk(path: Pt[], step: number, f: (p: Pt, angle: number) => void) {
  let left = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (!len) continue;
    let at = left;
    for (; at <= len; at += step) f({ x: a.x + ((b.x - a.x) * at) / len, y: a.y + ((b.y - a.y) * at) / len }, Math.atan2(b.y - a.y, b.x - a.x));
    left = at - len;
  }
}

function ports(b: Box, own: number): Node[] {
  const out: Node[] = [];
  for (const f of [0.15, 0.32, 0.5, 0.68, 0.85]) {
    const x = b.l + (b.r - b.l) * f;
    const y = b.t + (b.b - b.t) * f;
    const bias = Math.abs(f - 0.5) * 24;
    out.push({ x, y: b.t, own, ox: 0, oy: -1, bias }, { x, y: b.b, own, ox: 0, oy: 1, bias }, { x: b.l, y, own, ox: -1, oy: 0, bias }, { x: b.r, y, own, ox: 1, oy: 0, bias });
  }
  return out;
}

/** Room kept between the middle of a chain and a box it passes; less where the boxes stand close together. */
const ROOM = [11, 7, 4, 2];

export function route(sc: Scene, from: number, to: number, used = new Used()): Pt[] {
  for (const room of ROOM) {
    const path = search(sc, from, to, used, room);
    if (path) return path;
  }
  // walled in on every side: straight across is all that is left
  const mid = (b: Box) => ({ x: (b.l + b.r) / 2, y: (b.t + b.b) / 2 });
  return [mid(sc.boxes[from]), mid(sc.boxes[to])];
}

function search(sc: Scene, from: number, to: number, used: Used, room: number): Pt[] | null {
  const wide = sc.boxes.map((b) => grow(b, room));
  const ok = (p: Pt) => p.x >= sc.bounds.l && p.x <= sc.bounds.r && p.y >= sc.bounds.t && p.y <= sc.bounds.b;
  const corners: Node[] = [];
  const add = (b: Box) => {
    for (const p of [{ x: b.l, y: b.t }, { x: b.r, y: b.t }, { x: b.l, y: b.b }, { x: b.r, y: b.b }]) if (ok(p) && !wide.some((w) => inside(p, w))) corners.push(p);
  };
  for (const b of sc.boxes) {
    add(grow(b, room + 0.5));
    // a second lane further out, for a second chain going the same way
    add(grow(b, room + 13));
  }
  for (const b of sc.soft) add(grow(b, 7));
  const starts = ports(sc.boxes[from], from);
  const ends = ports(sc.boxes[to], to).filter(ok);
  const nodes: Node[] = [...starts, ...corners, ...ends];

  // `under`: no use looking further once it costs this much
  const cost = (a: Node, b: Node, under: number): number => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let c = len + 14 + (a.bias ?? 0) + (b.bias ?? 0);
    if (c >= under) return Infinity;
    // a chain leaves (and reaches) a box outward, not sliding along its edge
    for (const [p, q] of [[a, b], [b, a]]) if (p.own !== undefined && (q.x - p.x) * p.ox! + (q.y - p.y) * p.oy! < Math.max(0.3 * len, 0.1)) return Infinity;
    for (let i = 0; i < sc.boxes.length; i++) if (crossing(a, b, a.own === i || b.own === i ? grow(sc.boxes[i], -0.5) : wide[i])) return Infinity;
    for (const s of sc.soft) c += crossing(a, b, s) * 3;
    return c + used.along(a, b) * 4;
  };

  // Dijkstra over the points that can see each other
  const n = nodes.length;
  const dist = nodes.map((_, i) => (i < starts.length && ok(nodes[i]) ? 0 : Infinity));
  const prev = new Array<number>(n).fill(-1);
  const done = new Array<boolean>(n).fill(false);
  let best = Infinity;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) return null;
    done[u] = true;
    if (u >= n - ends.length) {
      const path: Pt[] = [];
      for (let i = u; i >= 0; i = prev[i]) path.unshift({ x: nodes[i].x, y: nodes[i].y });
      return path;
    }
    for (let v = starts.length; v < n; v++) {
      if (done[v]) continue;
      const d = dist[u] + cost(nodes[u], nodes[v], Math.min(dist[v], best) - dist[u]);
      if (d < dist[v]) {
        dist[v] = d;
        if (v >= n - ends.length) best = Math.min(best, d);
        prev[v] = u;
      }
    }
  }
}

export const lengthOf = (path: Pt[]) => path.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - path[i].x, p.y - path[i].y), 0);

/** Rounds the bends, so the links turn instead of snapping round a corner. */
export function rounded(path: Pt[], radius = 9): Pt[] {
  const out: Pt[] = [path[0]];
  for (let i = 1; i + 1 < path.length; i++) {
    const [a, p, b] = [path[i - 1], path[i], path[i + 1]];
    const toward = (q: Pt) => {
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const k = Math.min(radius, len / 2) / len;
      return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
    };
    const [s, e] = [toward(a), toward(b)];
    for (let j = 0; j <= 5; j++) {
      const t = j / 5;
      out.push({ x: (1 - t) ** 2 * s.x + 2 * t * (1 - t) * p.x + t * t * e.x, y: (1 - t) ** 2 * s.y + 2 * t * (1 - t) * p.y + t * t * e.y });
    }
  }
  out.push(path[path.length - 1]);
  return out;
}

/** Chains for a group: every box joined to the rest by the shortest ways round, each chain in its own lane. `joined`: pairs already chained. */
export function linkUp(sc: Scene, group: number[], used = new Used(), joined: [number, number][] = []): { a: number; b: number; path: Pt[] }[] {
  const team = new Map(group.map((g) => [g, g]));
  const join = (a: number, b: number) => {
    const [ta, tb] = [team.get(a)!, team.get(b)!];
    if (ta === tb) return false;
    for (const [k, t] of team) if (t === tb) team.set(k, ta);
    return true;
  };
  for (const [a, b] of joined) join(a, b);
  const pairs: { a: number; b: number; len: number }[] = [];
  for (let i = 0; i < group.length; i++)
    for (let j = i + 1; j < group.length; j++) if (team.get(group[i]) !== team.get(group[j])) pairs.push({ a: group[i], b: group[j], len: lengthOf(route(sc, group[i], group[j])) });
  pairs.sort((x, y) => x.len - y.len);
  const out: { a: number; b: number; path: Pt[] }[] = [];
  for (const { a, b } of pairs) {
    if (!join(a, b)) continue;
    const path = route(sc, a, b, used);
    used.add(path);
    out.push({ a, b, path });
  }
  return out;
}

/** A point of a chain, held by the box nearest to it, so the chain moves with the boxes and keeps its shape. */
interface Held {
  box: string;
  fx: number;
  fy: number;
  dx: number;
  dy: number;
}

function hold(p: Pt, boxes: Box[], ids: string[], own?: number): Held {
  const near = (b: Box): Pt => ({ x: Math.min(b.r, Math.max(b.l, p.x)), y: Math.min(b.b, Math.max(b.t, p.y)) });
  const far = (b: Box) => Math.hypot(near(b).x - p.x, near(b).y - p.y);
  const i = own ?? boxes.reduce((best, b, k) => (far(b) < far(boxes[best]) ? k : best), 0);
  const b = boxes[i];
  const q = near(b);
  return { box: ids[i], fx: (q.x - b.l) / (b.r - b.l || 1), fy: (q.y - b.t) / (b.b - b.t || 1), dx: p.x - q.x, dy: p.y - q.y };
}

function placed(h: Held[], boxes: Box[], ids: string[]): Pt[] | null {
  const out: Pt[] = [];
  for (const { box, fx, fy, dx, dy } of h) {
    const b = boxes[ids.indexOf(box)];
    if (!b) return null;
    out.push({ x: b.l + (b.r - b.l) * fx + dx, y: b.t + (b.b - b.t) * fy + dy });
  }
  return out;
}

/** No box in the way of the path, its own two only touched at the ends. */
const isClear = (path: Pt[], boxes: Box[]) => path.slice(1).every((q, i) => boxes.every((b) => !crossing(path[i], q, grow(b, -1))));

interface Link {
  a: string;
  b: string;
  /** Ways it has taken so far, the first one liked best. */
  ways: Held[][];
}

/**
 * Remembers who is chained to whom and the way each chain takes. The board is drawn again at every step and its boxes
 * shift a little each time; a chain only looks for another way when a box has really moved across its own,
 * and takes the old one again as soon as that is free.
 */
export class ChainMemory {
  private links: Link[][] = [];
  private size = '';

  /** `kinds`: for each kind of chain, the groups to join up (the ids of everyone in each). `size`: anything that lays the table out anew (the window). */
  paths(sc: Scene, ids: string[], kinds: string[][][], size: string): Pt[][][] {
    if (size !== this.size) this.links = [];
    this.size = size;
    const used = new Used();
    return kinds.map((groups, k) => {
      const kept = (this.links[k] ?? []).filter((l) => groups.some((g) => g.includes(l.a) && g.includes(l.b)));
      const out = kept.map((l) => {
        const path = this.wayOf(l, sc, ids, used);
        used.add(path);
        return path;
      });
      const at = (id: string) => ids.indexOf(id);
      for (const g of groups) {
        const joined = kept.filter((l) => g.includes(l.a) && g.includes(l.b)).map((l): [number, number] => [at(l.a), at(l.b)]);
        for (const { a, b, path } of linkUp(sc, g.map(at), used, joined)) {
          kept.push({ a: ids[a], b: ids[b], ways: [this.held(path, sc, ids, a, b)] });
          out.push(path);
        }
      }
      this.links[k] = kept;
      return out;
    });
  }

  private held(path: Pt[], sc: Scene, ids: string[], a: number, b: number): Held[] {
    return path.map((p, i) => hold(p, sc.boxes, ids, i === 0 ? a : i === path.length - 1 ? b : undefined));
  }

  private wayOf(l: Link, sc: Scene, ids: string[], used: Used): Pt[] {
    for (const w of l.ways) {
      const path = placed(w, sc.boxes, ids);
      if (path && isClear(path, sc.boxes)) return path;
    }
    const [a, b] = [ids.indexOf(l.a), ids.indexOf(l.b)];
    const path = route(sc, a, b, used);
    l.ways = [...l.ways.slice(0, 3), this.held(path, sc, ids, a, b)];
    return path;
  }
}
