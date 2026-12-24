import type { GameState, Player, Role } from './types';

/**
 * Who is who? Bots read this from public information only: the open roles (the ruler and the dead), how many of each
 * role are left, and who has attacked or helped whom so far.
 *
 * Every way of dealing the hidden roles among the living is weighed against what each player did. Deeds are kept as
 * they happened, so an attack on someone who later turns out to be loyal counts for what it was.
 */

type Hidden = Exclude<Role, 'ruler'>;
const HIDDEN: Hidden[] = ['loyal', 'rebel', 'spy'];

/** Deeds of one player towards another: attacks and help while rebels may live, then the same once they are gone. */
export type Deeds = [attacks: number, help: number, lateAttacks: number, lateHelp: number];

/** How well a deed fits a role (log weights): FIT[deed][doer][target]. */
const FIT: Record<Hidden, Record<Role, number>>[] = [
  // attacks while rebels may live: the spy fights them too, and a loyal may strike a friend on a hunch,
  // so only attacks on the ruler say much about loyal or spy
  {
    loyal: { ruler: -3, loyal: -0.1, rebel: 0.5, spy: 0.2 },
    rebel: { ruler: 1.2, loyal: 0.4, rebel: -1, spy: 0.3 },
    spy: { ruler: -0.6, loyal: 0.1, rebel: 0.5, spy: 0 },
  },
  // help while rebels may live
  {
    loyal: { ruler: 0.6, loyal: 0.2, rebel: -0.4, spy: 0 },
    rebel: { ruler: -2, loyal: -0.5, rebel: 0.6, spy: 0 },
    spy: { ruler: 0.5, loyal: 0.1, rebel: -0.2, spy: 0 },
  },
  // attacks once the rebels are gone: only the spy still has a reason to hit the ruler
  {
    loyal: { ruler: -4, loyal: 0, rebel: 0, spy: 0.6 },
    rebel: { ruler: 0, loyal: 0, rebel: 0, spy: 0 },
    spy: { ruler: 1, loyal: 0.6, rebel: 0, spy: 0 },
  },
  // help once the rebels are gone
  {
    loyal: { ruler: 1, loyal: 0.3, rebel: 0, spy: -0.4 },
    rebel: { ruler: 0, loyal: 0, rebel: 0, spy: 0 },
    spy: { ruler: -0.8, loyal: -0.3, rebel: 0, spy: 0 },
  },
];

/** Doing the same thing again says less each time. */
const weight = (n: number) => Math.sqrt(Math.min(n, 6));

const isOpen = (p: Player) => p.role === 'ruler' || !p.alive;

export function rebelsMayRemain(s: GameState): boolean {
  return s.players.some((p) => p.alive && p.role === 'rebel');
}

/** Remember an attack on, or help for, another player. */
export function noteDeed(s: GameState, by: string, to: string, kind: 'attack' | 'help', times = 1) {
  if (by === to) return;
  const row = ((s.deeds ??= {})[by] ??= {});
  const d = (row[to] ??= [0, 0, 0, 0]);
  d[(kind === 'attack' ? 0 : 1) + (rebelsMayRemain(s) ? 0 : 2)] += times;
}

export interface Read {
  /** How likely each role is, 0–1. */
  odds: Record<Hidden, number>;
  /** The same if nobody had done anything yet. */
  base: Record<Hidden, number>;
}

/** What `me` (who knows only their own role) makes of every living player whose role is hidden. */
export function readPlayers(s: GameState, me: Player): Map<string, Read> {
  const unknown = s.players.filter((p) => !isOpen(p) && p.id !== me.id);
  const left: Record<Hidden, number> = { loyal: 0, rebel: 0, spy: 0 };
  // how many of each role are still out there is public: the roles in play are known, and so are the dead
  for (const p of unknown) left[p.role as Hidden]++;
  const n = unknown.length;
  const role = new Map<string, Role>(s.players.filter((p) => isOpen(p) || p.id === me.id).map((p) => [p.id, p.role]));
  const deeds = unknown.map((p) => Object.entries(s.deeds?.[p.id] ?? {}));

  const sum = unknown.map(() => ({ loyal: 0, rebel: 0, spy: 0 }));
  let total = 0;
  const deal = (i: number) => {
    if (i === n) {
      let fit = 0;
      unknown.forEach((p, k) => {
        const as = role.get(p.id) as Hidden;
        for (const [to, d] of deeds[k]) {
          const target = role.get(to);
          if (target) d.forEach((times, kind) => times && (fit += weight(times) * FIT[kind][as][target]));
        }
      });
      const w = Math.exp(fit);
      total += w;
      unknown.forEach((p, k) => (sum[k][role.get(p.id) as Hidden] += w));
      return;
    }
    for (const r of HIDDEN) {
      if (!left[r]) continue;
      left[r]--;
      role.set(unknown[i].id, r);
      deal(i + 1);
      left[r]++;
    }
  };
  const base = { loyal: left.loyal / n, rebel: left.rebel / n, spy: left.spy / n };
  deal(0);
  return new Map(
    unknown.map((p, k) => [p.id, { base, odds: { loyal: sum[k].loyal / total, rebel: sum[k].rebel / total, spy: sum[k].spy / total } }]),
  );
}

/** How far the odds of a role moved from where they started: 1 = surely that role, −1 = surely not, 0 = no idea. */
export function lean(r: Read, role: Hidden): number {
  const [odds, base] = [r.odds[role], r.base[role]];
  if (base >= 1) return 1;
  if (base <= 0) return -1;
  return odds >= base ? (odds - base) / (1 - base) : (odds - base) / base;
}
