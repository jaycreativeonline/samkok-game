import { MIN_PLAYERS, roleSet } from './engine';
import type { Role } from './types';

/**
 * Rooms where the host hands out the roles. A cast names the role of some players (by id); everyone else is dealt
 * one of those left. It never goes beyond the role set of the table.
 */
export type Cast = Record<string, Role>;

const setFor = (players: number, spies?: number) => roleSet(Math.max(players, MIN_PLAYERS), spies);

/** The part of a cast that these players and this role set have room for (first come, first kept). */
export function fitCast(ids: string[], cast: Cast | null | undefined, spies?: number): Cast {
  const left = setFor(ids.length, spies);
  const out: Cast = {};
  for (const id of ids) {
    const at = cast?.[id] ? left.indexOf(cast[id]) : -1;
    if (at >= 0) out[id] = left.splice(at, 1)[0];
  }
  return out;
}

/** Gives one player a role (null: left to chance). When all of that role are taken, its last holder gets this player's old one. */
export function castRole(ids: string[], cast: Cast | null | undefined, spies: number | undefined, id: string, role: Role | null): Cast {
  const out = fitCast(ids, cast, spies);
  const old = out[id];
  delete out[id];
  if (!role || !ids.includes(id)) return out;
  const room = setFor(ids.length, spies).filter((r) => r === role).length;
  const holders = ids.filter((x) => out[x] === role);
  if (!room) return fitCast(ids, cast, spies);
  if (holders.length >= room) {
    const last = holders[holders.length - 1];
    if (old) out[last] = old;
    else delete out[last];
  }
  out[id] = role;
  return out;
}
