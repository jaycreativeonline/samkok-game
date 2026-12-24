import { describe, expect, it } from 'vitest';
import { botAction } from './bot';
import { createGame } from './engine';
import { lean, noteDeed, readPlayers } from './suspicion';
import type { Card, GameState, Role } from './types';

/** p0 is the ruler, on turn in the play phase with one strike; `dead` roles are already out. */
function table(roles: Role[], dead: number[] = []): GameState {
  const s = createGame(roles.map((_, i) => ({ id: `p${i}`, name: `P${i}`, isBot: true })), 7, { pickGenerals: false });
  s.players.forEach((p, i) => {
    Object.assign(p, { id: `p${i}`, name: `P${i}`, role: roles[i], general: 'yanliang', hp: 4, maxHp: 4, hand: [], plans: [], equip: {}, delayed: [], alive: !dead.includes(i) });
  });
  s.players[0].hand = [{ id: 9001, def: 'strike', suit: 'spade', rank: 5 } as Card];
  // everyone in reach
  s.players[0].equip = { weapon: { id: 9002, def: 'greatBow', suit: 'heart', rank: 5 } as Card };
  Object.assign(s, { current: 0, phase: 'play', stack: [{ t: 'play' }], prompt: null, deeds: {}, turn: 10 });
  return s;
}
const read = (s: GameState, me: number, other: number) => readPlayers(s, s.players[me]).get(`p${other}`)!;
const attacks = (s: GameState, by: number, to: number, n = 1) => { for (let i = 0; i < n; i++) noteDeed(s, `p${by}`, `p${to}`, 'attack'); };

describe('telling who is who', () => {
  it('knows nothing before anyone acts', () => {
    const s = table(['ruler', 'loyal', 'rebel', 'rebel', 'spy']);
    for (const i of [1, 2, 3, 4]) expect(lean(read(s, 0, i), 'rebel')).toBeCloseTo(0);
  });

  it('takes whoever strikes the ruler for a rebel, and whoever strikes that one for no rebel', () => {
    const s = table(['ruler', 'loyal', 'rebel', 'rebel', 'spy']);
    attacks(s, 2, 0);
    attacks(s, 1, 2, 2);
    expect(read(s, 0, 2).odds.rebel).toBeGreaterThan(0.8);
    expect(lean(read(s, 0, 1), 'rebel')).toBeLessThan(-0.25);
  });

  it('is sure of the spy when nobody else is left, however helpful they were', () => {
    const s = table(['ruler', 'loyal', 'rebel', 'spy'], [1, 2]);
    s.players[1].alive = true;
    noteDeed(s, 'p3', 'p0', 'help', 4);
    s.players[1].alive = false;
    expect(read(s, 0, 3).odds.spy).toBe(1);
    expect(botAction(s, 'p0')).toMatchObject({ type: 'play', target: 'p3' });
  });

  it('a loyal alone with the ruler and the spy knows who the spy is', () => {
    const s = table(['ruler', 'loyal', 'rebel', 'spy'], [2]);
    expect(read(s, 1, 3).odds.spy).toBe(1);
  });

  it('the ruler does not turn on a loyal who fights the spy', () => {
    const s = table(['ruler', 'loyal', 'rebel', 'spy']);
    attacks(s, 3, 2, 4); // the spy hid by fighting the rebel
    noteDeed(s, 'p3', 'p0', 'help');
    s.players[2].alive = false;
    attacks(s, 1, 3, 3);
    for (const turn of [10, 60]) expect(botAction({ ...s, turn }, 'p0')).not.toMatchObject({ target: 'p1' });
  });

  it('once the rebels are gone, whoever strikes the ruler is the spy', () => {
    const s = table(['ruler', 'loyal', 'loyal', 'rebel', 'spy'], [3]);
    attacks(s, 4, 0);
    expect(read(s, 0, 4).odds.spy).toBeGreaterThan(0.95);
    expect(botAction(s, 'p0')).toMatchObject({ type: 'play', target: 'p4' });
  });

  it('never uses a hidden role: swapping two hidden roles changes nothing', () => {
    const a = table(['ruler', 'loyal', 'rebel', 'rebel', 'spy']);
    attacks(a, 2, 0);
    attacks(a, 4, 2);
    const b = structuredClone(a);
    b.players[1].role = 'spy';
    b.players[4].role = 'loyal';
    const [ra, rb] = [a, b].map((s) => [...readPlayers(s, s.players[0])]);
    rb.forEach(([id, r], i) => {
      expect(id).toBe(ra[i][0]);
      for (const k of ['loyal', 'rebel', 'spy'] as const) expect(r.odds[k]).toBeCloseTo(ra[i][1].odds[k]);
    });
  });

  it('works for games saved before deeds were kept', () => {
    const s = table(['ruler', 'loyal', 'rebel', 'rebel', 'spy']);
    delete s.deeds;
    expect(() => botAction(s, 'p0')).not.toThrow();
    noteDeed(s, 'p2', 'p0', 'attack');
    expect(s.deeds!.p2.p0).toEqual([1, 0, 0, 0]);
  });
});
