import { describe, expect, it } from 'vitest';
import { castRole, fitCast, type Cast } from './cast';
import { createGame, getPlayer, roleSet } from './engine';
import { playerView } from './view';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const seats = (n: number) => ids(n).map((id, i) => ({ id, name: id, isBot: i > 1 }));

describe('the host hands out the roles', () => {
  it('gives a free role, takes it back, and swaps when it is taken', () => {
    let c: Cast = castRole(ids(5), {}, 1, 'p1', 'spy');
    c = castRole(ids(5), c, 1, 'p2', 'ruler');
    expect(c).toEqual({ p1: 'spy', p2: 'ruler' });
    c = castRole(ids(5), c, 1, 'p1', 'ruler');
    expect(c).toEqual({ p1: 'ruler', p2: 'spy' });
    // the taker had no role: the one before goes back to chance
    c = castRole(ids(5), c, 1, 'p3', 'ruler');
    expect(c).toEqual({ p2: 'spy', p3: 'ruler' });
    expect(castRole(ids(5), c, 1, 'p3', null)).toEqual({ p2: 'spy' });
  });

  it('two rebels both fit at five players, a third one swaps', () => {
    let c: Cast = {};
    for (const id of ['p1', 'p2', 'p3']) c = castRole(ids(5), c, 1, id, 'rebel');
    expect(Object.values(c)).toEqual(['rebel', 'rebel']);
    expect(c.p3).toBe('rebel');
  });

  it('roles can be given before the room is full, and drop out when the table shrinks', () => {
    expect(castRole(ids(1), {}, 1, 'p1', 'loyal')).toEqual({ p1: 'loyal' });
    expect(fitCast(ids(7), { p1: 'loyal', p2: 'loyal' }, 1)).toEqual({ p1: 'loyal' });
    expect(fitCast(ids(8), { p1: 'loyal', p2: 'loyal' }, 1)).toEqual({ p1: 'loyal', p2: 'loyal' });
    expect(fitCast(ids(5), { p1: 'spy', p2: 'spy' }, 2)).toEqual({ p1: 'spy' });
  });

  it.each([4, 5, 6, 7, 8])('%i players: the game starts with exactly those roles and the usual set', (n) => {
    for (let seed = 1; seed <= 12; seed++) {
      const spies = seed % 2 ? 1 : 2;
      const roles: Cast = fitCast(ids(n), { p1: 'spy', p2: 'rebel', p4: 'ruler' }, spies);
      const s = createGame(seats(n), seed, { roles, spies });
      expect(Object.entries(roles).every(([id, r]) => getPlayer(s, id).role === r)).toBe(true);
      expect(s.players.map((p) => p.role).sort()).toEqual(roleSet(n, spies).sort());
      expect(s.players[0].id).toBe('p4');
      expect(s.phase).toBe('pick');
    }
  });

  it('nobody draws a role card, and only the ruler is known to the others', () => {
    const s = createGame(seats(5), 3, { roles: { p1: 'spy', p2: 'ruler' } });
    const v = playerView(s, 'p1');
    expect([v.rolesGiven, v.roleDrawn, v.myRole]).toEqual([true, true, 'spy']);
    expect(v.players.filter((p) => p.role).map((p) => p.id)).toEqual(['p2']);
    expect(JSON.stringify(playerView(s, 'p2').log)).not.toMatch(/ทรยศ/);
  });
});
