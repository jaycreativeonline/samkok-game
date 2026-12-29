import type { GameState, Player } from './types';

/**
 * ⛓️ โซ่ตรวน: the card binds two players to each other, and a chain is everyone bound together that way, straight or
 * through others: A–B and C–D are two chains, A–B and B–C one. (🔥⛓️ โซ่เพลิง is a single chain, see Player.fireChain.)
 */
export type Link = [string, string];

/** Who is bound to whom. Games begun before links were kept have only the marks: those players are all on one chain. */
export function ironLinks(s: Pick<GameState, 'links'> & { players: Pick<Player, 'id' | 'chained'>[] }): Link[] {
  const on = s.players.filter((p) => p.chained).map((p) => p.id);
  const links = (s.links ?? []).filter(([a, b]) => on.includes(a) && on.includes(b));
  const loose = on.filter((id) => !links.some((l) => l.includes(id)));
  return [...links, ...loose.slice(1).map((id, i): Link => [loose[i], id])];
}

/** Everyone on the same chain as this player, themselves included (empty when not chained). */
export function chainOf(s: Parameters<typeof ironLinks>[0], id: string): string[] {
  if (!s.players.find((p) => p.id === id)?.chained) return [];
  const links = ironLinks(s);
  const found = [id];
  for (const x of found) for (const l of links) if (l.includes(x)) for (const y of l) if (!found.includes(y)) found.push(y);
  return found;
}

/** Binds two players; whoever they were already chained to comes along. */
export function bind(s: GameState, a: string, b: string) {
  s.links = [...ironLinks(s), [a, b]];
  for (const p of s.players) if (p.id === a || p.id === b) p.chained = true;
}

/** Takes players off their chain. The rest of it stays together; anyone left alone falls off too, and is returned. */
export function release(s: GameState, ids: string[]): Player[] {
  const mates = new Set(ids.flatMap((id) => chainOf(s, id)));
  let links = ironLinks(s);
  for (const id of ids) {
    const near = links.filter((l) => l.includes(id)).map(([a, b]) => (a === id ? b : a));
    links = links.filter((l) => !l.includes(id));
    for (const x of near.slice(1)) links.push([near[0], x]);
  }
  s.links = links;
  const alone = s.players.filter((p) => mates.has(p.id) && !ids.includes(p.id) && !links.some((l) => l.includes(p.id)));
  for (const p of s.players) if (ids.includes(p.id) || alone.includes(p)) p.chained = false;
  return alone;
}
