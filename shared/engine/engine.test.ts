import { describe, expect, it } from 'vitest';
import { botAction } from './bot';
import { applyAction, createGame, currentActor, GameError, getPlayer, roleSet, sandboxGive, sandboxHeal, stampClock } from './engine';
import { distance } from './rules';
import type { Card, GameState, SeatInfo } from './types';
import { cleanTimers } from './types';
import { gameRecord, sideWon } from './stats';
import { playerView, publicView } from './view';

const seats = (n: number): SeatInfo[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, isBot: true }));

const NO_PICK = { pickGenerals: false };
let nextId = 1000;
const card = (def: string, suit: Card['suit'] = 'spade'): Card => ({ id: nextId++, def, suit, rank: 5 });

/** Everyone asked passes (no card) until `stop` matches the open prompt, or nothing is asked. */
function pass(s: GameState, stop?: { player?: string; kind?: string }) {
  for (let i = 0; i < 100 && s.prompt; i++) {
    const pr = s.prompt;
    if (stop && (!stop.player || pr.player === stop.player) && (!stop.kind || pr.kind === stop.kind)) break;
    s = applyAction(s, pr.player, { type: 'respond', cardIds: [] });
  }
  return s;
}

function totalCards(s: GameState) {
  return (
    s.deck.length +
    s.discard.length +
    (s.table?.length ?? 0) +
    s.players.reduce((n, p) => n + p.hand.length + p.plans.length + p.delayed.length + Object.keys(p.equip).length + (p.letters?.length ?? 0) + (p.stars?.length ?? 0), 0) +
    // a delayed tactic being judged is held by its task
    s.stack.filter((t) => (t.t === 'effect' && t.card) || (t.t === 'judge' && t.delayed)).length
  );
}

function playOut(seed: number, n: number, maxSteps = 5000) {
  let s = createGame(seats(n), seed);
  const start = totalCards(s);
  let steps = 0;
  while (s.phase !== 'over' && steps < maxSteps) {
    const actor = currentActor(s)!;
    s = applyAction(s, actor, botAction(s, actor));
    expect(totalCards(s)).toBe(start);
    steps++;
  }
  return { s, steps };
}

describe('drawing roles', () => {
  it('lets humans draw first, keeps roles hidden, then seats the ruler first', () => {
    const st = seats(5).map((x, i) => ({ ...x, isBot: i !== 3 }));
    let s = createGame(st, 9, { drawRoles: true });
    expect(s.phase).toBe('role');
    expect(s.prompt).toBeNull();
    expect(currentActor(s)).toBeNull(); // the person draws whenever they like; bots wait for them
    expect(playerView(s, 'p3').roleDrawn).toBe(false);
    expect(publicView(s).roleCards).toBe(5);
    expect(() => applyAction(s, 'p3', { type: 'drawRole', index: 9 })).toThrow(GameError);
    expect(() => applyAction(s, 'p0', { type: 'drawRole', index: 0 })).toThrow(GameError);
    s = applyAction(s, 'p3', { type: 'drawRole', index: 2 });
    expect(playerView(s, 'p3').roleDrawn).toBe(true);
    expect(publicView(s).roleTaken).toEqual([2]);
    expect(publicView(s).roleCards).toBe(5);
    expect(s.players.find((p) => p.id === currentActor(s))?.isBot).toBe(true);
    const tableBefore = s.players.map((p) => p.id);
    while (s.phase === 'role') s = applyAction(s, currentActor(s)!, botAction(s, currentActor(s)!));
    expect(s.phase).toBe('pick');
    expect(s.players.map((p) => p.role).sort()).toEqual(['loyal', 'rebel', 'rebel', 'ruler', 'spy']);
    expect(s.players[0].role).toBe('ruler');
    expect(s.players.map((p) => p.seat)).toEqual([0, 1, 2, 3, 4]);
    // the table keeps its order around the ruler
    const r = tableBefore.indexOf(s.players[0].id);
    expect(s.players.map((p) => p.id)).toEqual(tableBefore.map((_, i) => tableBefore[(i + r) % 5]));
    expect(s.prompt).toBeNull();
    expect(playerView(s, 'p3').pickOptions).toHaveLength(3);
  });
});

describe('drawing roles at the same time', () => {
  it('lets every person draw at once, first tap takes the card', () => {
    const st = seats(5).map((x, i) => ({ ...x, isBot: i > 2 }));
    let s = createGame(st, 4, { drawRoles: true });
    s = applyAction(s, 'p1', { type: 'drawRole', index: 3 });
    // someone tapping the same card a moment later is told it is gone, and takes another
    expect(() => applyAction(s, 'p0', { type: 'drawRole', index: 3 })).toThrow('มีคนหยิบไปแล้ว');
    expect(() => applyAction(s, 'p1', { type: 'drawRole', index: 1 })).toThrow(GameError);
    s = applyAction(s, 'p0', { type: 'drawRole', index: 4 });
    expect(currentActor(s)).toBeNull();
    s = applyAction(s, 'p2', { type: 'drawRole', index: 0 });
    expect(publicView(s).roleTaken).toEqual([0, 3, 4]);
    while (s.phase === 'role') s = applyAction(s, currentActor(s)!, botAction(s, currentActor(s)!));
    expect(s.players.map((p) => p.role).sort()).toEqual(['loyal', 'rebel', 'rebel', 'ruler', 'spy']);
  });
});

describe('random seating', () => {
  it('seats players in a random order, not the order they joined', () => {
    const orders = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const s = createGame(seats(5), seed, { drawRoles: true });
      orders.add(s.players.map((p) => p.id).join(','));
      expect(s.players.map((p) => p.seat)).toEqual([0, 1, 2, 3, 4]);
    }
    expect(orders.size).toBeGreaterThan(10);
  });
  it('does not tie the seat after the ruler to any role', () => {
    const next = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      let s = createGame(seats(5).map((x) => ({ ...x, isBot: true })), seed, { drawRoles: true });
      while (s.phase === 'role') s = applyAction(s, currentActor(s)!, botAction(s, currentActor(s)!));
      next.add(s.players[1].role);
    }
    expect(next.size).toBeGreaterThanOrEqual(3);
  });
});

describe('setup', () => {
  it('deals roles, generals and 5 cards (+ first draw) to everyone', () => {
    const s = createGame(seats(5), 43, NO_PICK);
    expect(s.players).toHaveLength(5);
    expect(s.players[0].role).toBe('ruler');
    const roles = s.players.map((p) => p.role).sort();
    expect(roles).toEqual(['loyal', 'rebel', 'rebel', 'ruler', 'spy']);
    expect(s.players[0].hand.length).toBeGreaterThanOrEqual(7);
    expect(s.players[1].hand).toHaveLength(5);
    expect(new Set(s.players.map((p) => p.general)).size).toBe(5);
  });

  it('rejects bad player counts', () => {
    expect(() => createGame(seats(3), 1)).toThrow(GameError);
    expect(() => createGame(seats(9), 1)).toThrow(GameError);
  });

  it('is deterministic for a seed', () => {
    expect(createGame(seats(6), 7)).toEqual(createGame(seats(6), 7));
  });
});

describe('picking generals', () => {
  it('everyone picks at once from their own 3 hidden options, never shared', () => {
    let s = createGame(seats(5), 21);
    expect(s.phase).toBe('pick');
    expect(s.prompt).toBeNull();
    expect(s.players.every((p) => p.hand.length === 0)).toBe(true);
    const opts = s.players.map((p) => playerView(s, p.id).pickOptions);
    for (const o of opts) expect(o).toHaveLength(3);
    expect(new Set(opts.flat()).size).toBe(15); // no two players share an option
    expect(publicView(s).picking).toHaveLength(5);
    const json = JSON.stringify(publicView(s));
    for (const g of opts.flat()) expect(json).not.toContain(`"${g}"`);

    const [ruler, second] = s.players;
    expect(() => applyAction(s, ruler.id, { type: 'pick', general: 'nope' })).toThrow(GameError);
    expect(() => applyAction(s, ruler.id, { type: 'pick', general: opts[1][0] })).toThrow(GameError); // someone else's
    expect(() => applyAction(s, ruler.id, { type: 'endPlay' })).toThrow(GameError);

    // any order: the second player answers before the ruler
    s = applyAction(s, second.id, { type: 'pick', general: opts[1][0] });
    expect(() => applyAction(s, second.id, { type: 'pick', general: opts[1][1] })).toThrow(GameError);
    expect(publicView(s).players[1].general).toBe('');
    expect(playerView(s, second.id).players[1].general).toBe(opts[1][0]);
    expect(playerView(s, second.id).pickOptions).toEqual([]);
    expect(publicView(s).picking).not.toContain(second.id);

    s = applyAction(s, ruler.id, { type: 'pick', general: opts[0][2] });
    // even the ruler's choice stays hidden until everyone has chosen
    expect(publicView(s).players[0].general).toBe('');
    for (const [i, p] of s.players.entries()) {
      if (i < 2) continue;
      s = applyAction(s, p.id, { type: 'pick', general: opts[i][0] });
    }
    // start-of-turn skills may ask the ruler something first
    while (s.prompt) s = applyAction(s, s.prompt.player, botAction(s, s.prompt.player));
    expect(s.phase).toBe('play');
    expect(s.current).toBe(0);
    expect(s.players[0].general).toBe(opts[0][2]);
    expect(new Set(s.players.map((p) => p.general)).size).toBe(5);
    expect(s.players[0].maxHp).toBeGreaterThanOrEqual(4); // ruler +1 with 5 players
    expect(s.players[0].hand.length).toBeGreaterThanOrEqual(5);
    expect(s.players[1].hand).toHaveLength(5);
    expect(publicView(s).players.every((p) => p.general !== '')).toBe(true);
  });

  it('bots pick one by one and wait for the humans', () => {
    const st = seats(5).map((x, i) => ({ ...x, isBot: i !== 2 }));
    let s = createGame(st, 4);
    while (currentActor(s)) s = applyAction(s, currentActor(s)!, botAction(s, currentActor(s)!));
    expect(s.phase).toBe('pick');
    expect(publicView(s).picking).toEqual([s.players.find((p) => !p.isBot)!.id]);
  });

  it('8 players still get distinct options', () => {
    let s = createGame(seats(8), 5);
    const opts = s.players.map((p) => playerView(s, p.id).pickOptions);
    for (const o of opts) expect(o.length).toBeGreaterThanOrEqual(2);
    expect(new Set(opts.flat()).size).toBe(opts.flat().length);
    for (const p of s.players) s = applyAction(s, p.id, botAction(s, p.id));
    expect(s.phase).toBe('play');
  });
});

describe('drawing by hand', () => {
  it('a person taps the deck to draw in their draw phase and to flip their own judgment', () => {
    const st = seats(4).map((x, i) => ({ ...x, isBot: i !== 0 }));
    let s = createGame(st, 12, NO_PICK);
    const me = 'p0';
    // fixed generals: the seed's own pick changes whenever a general is added
    for (const p of s.players) p.general = 'zhangfei';
    const botsUntil = (stop: (x: GameState) => boolean) => {
      for (let i = 0; i < 400 && !stop(s); i++) {
        // a group question waiting only on the person: they pass
        const a = currentActor(s) ?? s.prompt!.player;
        s = applyAction(s, a, currentActor(s) ? botAction(s, a) : { type: 'respond', cardIds: [] });
      }
    };
    botsUntil((x) => !!x.prompt?.tap);
    expect(s.prompt).toMatchObject({ player: me, kind: 'choose', tap: 'draw', count: 2 });
    const before = getPlayer(s, me).hand.length;
    s = applyAction(s, me, { type: 'choose', id: 'go' });
    expect(getPlayer(s, me).hand.length).toBe(before + 2);

    // a confine waiting on me is flipped by my own tap next turn
    getPlayer(s, me).delayed = [card('confine')];
    s = applyAction(s, me, { type: 'endPlay' });
    botsUntil((x) => !!x.prompt?.tap);
    expect(s.prompt).toMatchObject({ player: me, tap: 'judge' });
    s.deck.push(card('strike', 'heart')); // a heart: the confine fails, so the draw phase follows
    const deck = s.deck.length;
    s = applyAction(s, me, { type: 'choose', id: 'go' });
    expect(s.deck.length).toBe(deck - 1);
    expect(s.log.some((l) => l.includes('เปิดตัดสิน'))).toBe(true);
  });

  it('when Zhuge Liang re-judges, the old card is discarded and the judged person flips again', () => {
    const st = seats(4).map((x, i) => ({ ...x, isBot: i !== 0 }));
    let s = createGame(st, 12, NO_PICK);
    const me = 'p0';
    // fixed generals: the seed's own pick changes whenever a general is added
    for (const p of s.players) p.general = 'zhangfei';
    const zl = s.players.find((p) => p.id !== me)!;
    zl.general = 'zhugeliang';
    for (let i = 0; i < 400 && !(s.prompt?.player === me && s.prompt.tap === 'draw'); i++) s = currentActor(s) ? applyAction(s, currentActor(s)!, botAction(s, currentActor(s)!)) : applyAction(s, s.prompt!.player, { type: 'respond', cardIds: [] });
    s = applyAction(s, me, { type: 'choose', id: 'go' });
    getPlayer(s, me).delayed = [card('confine')];
    s = applyAction(s, me, { type: 'endPlay' });
    for (let i = 0; i < 400 && !(s.prompt?.player === me && s.prompt.tap === 'judge'); i++) s = currentActor(s) ? applyAction(s, currentActor(s)!, botAction(s, currentActor(s)!)) : applyAction(s, s.prompt!.player, { type: 'respond', cardIds: [] });
    s = applyAction(s, me, { type: 'choose', id: 'go' });
    // Zhuge Liang is offered the re-judge
    expect(s.prompt).toMatchObject({ player: zl.id, kind: 'choose' });
    const first = (s.stack[s.stack.length - 2] as { card: Card }).card;
    const fxBefore = s.fxN ?? 0;
    s = applyAction(s, zl.id, { type: 'choose', id: 'yes' });
    expect(s.discard.some((c) => c.id === first.id)).toBe(true);
    expect(s.prompt).toMatchObject({ player: me, tap: 'judge' });
    expect(s.prompt!.reason).toContain('เปิดใหม่');
    s = applyAction(s, me, { type: 'choose', id: 'go' });
    expect(s.log.some((l) => l.includes('เปิดตัดสินใหม่'))).toBe(true);
    expect((s.fx ?? []).some((f) => f.kind === 'judge' && f.n > fxBefore)).toBe(true);
    // once in this turn: the new card is not offered again
    expect(s.prompt?.reason ?? '').not.toContain('ยืมลมตะวันออก');
  });
});

describe('hidden information', () => {
  it('public view hides hands and non-ruler roles', () => {
    const s = createGame(seats(5), 3, NO_PICK);
    const pub = publicView(s);
    const json = JSON.stringify(pub);
    expect(json).not.toContain('"hand"');
    expect(pub.players[0].role).toBe('ruler');
    expect(pub.players.slice(1).every((p) => p.role === null)).toBe(true);
    const mine = playerView(s, 'p2');
    expect(mine.hand).toEqual(s.players.find((p) => p.id === 'p2')!.hand);
  });
});

describe('distance', () => {
  it('counts around the table with horses', () => {
    const s = createGame(seats(6), 11, NO_PICK);
    for (const p of s.players) p.general = 'liubei';
    const [a, , , d] = s.players;
    expect(distance(s.players, a.id, d.id)).toBe(3);
    expect(distance(s.players, a.id, s.players[5].id)).toBe(1);
    a.equip.horseMinus = card('swiftHorse');
    expect(distance(s.players, a.id, d.id)).toBe(2);
    d.equip.horsePlus = card('warHorse');
    expect(distance(s.players, a.id, d.id)).toBe(3);
  });
});

describe('combat', () => {
  function setup() {
    const s = createGame(seats(4), 5, NO_PICK);
    for (const p of s.players) {
      p.general = 'ganning'; // skills that never trigger on their own, for predictable tests
      p.hand = [];
      p.hp = p.maxHp = 4;
    }
    // a turn-start question from the dealt generals no longer applies
    s.prompt = null;
    s.stack = [];
    return s;
  }

  it('strike without guard deals 1 damage', () => {
    let s = setup();
    const [a, b] = s.players;
    const st = card('strike');
    a.hand = [st];
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
    // asked even with no guard (so nobody learns that), passing takes the hit
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'guard' });
    s = pass(s);
    expect(getPlayer(s, b.id).hp).toBe(3);
    expect(s.prompt).toBeNull();
  });

  it('strike can be guarded', () => {
    let s = setup();
    const [a, b] = s.players;
    const st = card('strike');
    const gd = card('guard');
    a.hand = [st];
    b.hand = [gd];
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'guard' });
    expect(currentActor(s)).toBe(b.id);
    s = applyAction(s, b.id, { type: 'respond', cardIds: [gd.id] });
    expect(getPlayer(s, b.id).hp).toBe(4);
    // the attack was the last action: the play phase ended and the turn moved on
    expect(s.players[s.current].id).not.toBe(a.id);
  });

  it('an attack ends the play phase unless more attacks are allowed', () => {
    let s = setup();
    const [a, b] = s.players;
    const s1 = card('strike');
    const s2 = card('strike');
    const sup = card('supply');
    a.hand = [s1, s2, sup];
    b.hand = [];
    a.bonusStrikes = 1; // one extra attack this turn
    s = applyAction(s, a.id, { type: 'play', cardId: s1.id, target: b.id });
    s = pass(s);
    // still a's play phase: a second attack is allowed
    expect(s.players[s.current].id).toBe(a.id);
    expect(s.prompt).toBeNull();
    s = applyAction(s, a.id, { type: 'play', cardId: s2.id, target: b.id });
    s = pass(s);
    // that was the last allowed attack: the play phase is over, the supply card was never played
    expect(s.log.some((l) => l.includes('โจมตีแล้ว — จบช่วงเล่นการ์ด'))).toBe(true);
    expect(() => applyAction(s, a.id, { type: 'play', cardId: sup.id })).toThrow();
  });

  it('room timers are kept within limits and shown to players', () => {
    expect(cleanTimers(undefined)).toEqual({ ask: 10, tap: 5 });
    expect(cleanTimers({ ask: '', tap: '7' })).toEqual({ ask: 10, tap: 7 });
    expect(cleanTimers({ ask: 999, tap: 0 })).toEqual({ ask: 60, tap: 3 });
    const seats = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, name: `p${i}`, isBot: false }));
    const s = createGame(seats, 1, { timers: { ask: 20, tap: 8 } });
    expect(playerView(s, 'p0').timers).toEqual({ ask: 20, tap: 8 });
    expect(playerView(createGame(seats, 1), 'p0').timers).toEqual({ ask: 10, tap: 5 });
  });

  it('the repeater crossbow allows any number of attacks', () => {
    let s = setup();
    const [a, b] = s.players;
    const strikes = [card('strike'), card('strike'), card('strike')];
    a.hand = [...strikes];
    b.hand = [];
    b.hp = b.maxHp = 10;
    a.equip.weapon = card('repeater');
    for (const st of strikes) {
      s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
      s = pass(s);
      expect(s.players[s.current].id).toBe(a.id);
    }
    expect(s.players.find((p) => p.id === b.id)!.hp).toBe(7);
  });

  it("Lu Bu's strike needs two guards (one guard is not enough)", () => {
    let s = setup();
    const [a, b] = s.players;
    a.general = 'lubu';
    const st = card('strike');
    const g1 = card('guard');
    const g2 = card('guard');
    a.hand = [st];
    b.hand = [g1, g2];
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
    expect(s.prompt?.reason).toContain('2 ใบ');
    s = applyAction(s, b.id, { type: 'respond', cardIds: [g1.id] });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'guard' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [g2.id] });
    expect(getPlayer(s, b.id).hp).toBe(4);

    // with only one guard the first one is spent and the hit still lands
    s = setup();
    const [c, d] = s.players;
    c.general = 'lubu';
    const st2 = card('strike');
    const g3 = card('guard');
    c.hand = [st2];
    d.hand = [g3];
    s = applyAction(s, c.id, { type: 'play', cardId: st2.id, target: d.id });
    s = applyAction(s, d.id, { type: 'respond', cardIds: [g3.id] });
    s = pass(s);
    expect(getPlayer(s, d.id).hp).toBe(3);
    expect(getPlayer(s, d.id).hand.map((x) => x.id)).not.toContain(g3.id);
  });

  it("a red rhino-armor judgment blocks Lu Bu's strike outright", () => {
    const s0 = setup();
    const [a, b] = s0.players;
    a.general = 'lubu';
    const st = card('strike');
    a.hand = [st];
    b.hand = [];
    b.equip.armor = card('rhinoArmor');
    s0.deck.push(card('strike', 'heart'));
    const s = applyAction(s0, a.id, { type: 'play', cardId: st.id, target: b.id });
    expect(getPlayer(s, b.id).hp).toBe(4);
    expect(s.prompt?.player).not.toBe(b.id);
  });

  it('a two-guard strike says which guard is being asked for', () => {
    let s = setup();
    const [a, b] = s.players;
    a.general = 'lubu';
    const st = card('strike');
    const g = [card('guard'), card('guard')];
    a.hand = [st];
    b.hand = [...g];
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'guard' });
    expect(s.prompt!.reason).toContain('ใบที่ 1/2');
    s = applyAction(s, b.id, { type: 'respond', cardIds: [g[0].id] });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'guard' });
    expect(s.prompt!.reason).toContain('ใบที่ 2/2');
  });

  it('Lu Bu on horseback may strike again once per round after being blocked', () => {
    let s = setup();
    const [a, b] = s.players;
    a.general = 'lubu';
    a.equip.horseMinus = card('swiftHorse');
    const [s1, s2, s3] = [card('strike'), card('strike'), card('strike')];
    const g = [card('guard'), card('guard'), card('guard'), card('guard')];
    a.hand = [s1, s2, s3];
    b.hand = [...g];
    s = applyAction(s, a.id, { type: 'play', cardId: s1.id, target: b.id });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [g[0].id] });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [g[1].id] });
    // blocked: Lu Bu may strike again
    s = applyAction(s, a.id, { type: 'play', cardId: s2.id, target: b.id });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [g[2].id] });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [g[3].id] });
    // only once per round
    expect(() => applyAction(s, a.id, { type: 'play', cardId: s3.id, target: b.id })).toThrow();

    // without a horse there is no re-strike
    s = setup();
    const [c, d] = s.players;
    c.general = 'lubu';
    const [t1, t2] = [card('strike'), card('strike')];
    const h = [card('guard'), card('guard')];
    c.hand = [t1, t2];
    d.hand = [...h];
    s = applyAction(s, c.id, { type: 'play', cardId: t1.id, target: d.id });
    s = applyAction(s, d.id, { type: 'respond', cardIds: [h[0].id] });
    s = applyAction(s, d.id, { type: 'respond', cardIds: [h[1].id] });
    expect(() => applyAction(s, c.id, { type: 'play', cardId: t2.id, target: d.id })).toThrow();
  });

  it('poison: next strike deals +1, once per turn, spent even if guarded', () => {
    let s = setup();
    const [a, b] = s.players;
    const p1 = card('poison');
    const p2 = card('poison');
    const st = card('strike');
    a.hand = [p1, p2, st];
    s = applyAction(s, a.id, { type: 'play', cardId: p1.id });
    expect(getPlayer(s, a.id).poisoned).toBe(true);
    expect(() => applyAction(s, a.id, { type: 'play', cardId: p2.id })).toThrow('เทิร์นละครั้ง');
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
    s = pass(s);
    expect(getPlayer(s, b.id).hp).toBe(2);
    expect(getPlayer(s, a.id).poisoned).toBe(false);

    // guarded: poison is used up, no damage
    s = setup();
    const [c, d] = s.players;
    const p3 = card('poison');
    const st2 = card('strike');
    const g = card('guard');
    c.hand = [p3, st2];
    d.hand = [g];
    s = applyAction(s, c.id, { type: 'play', cardId: p3.id });
    s = applyAction(s, c.id, { type: 'play', cardId: st2.id, target: d.id });
    s = applyAction(s, d.id, { type: 'respond', cardIds: [g.id] });
    expect(getPlayer(s, d.id).hp).toBe(4);
    expect(getPlayer(s, c.id).poisoned).toBe(false);
  });

  it('poison saves yourself to 1 hp when dying, but cannot save others', () => {
    let s = setup();
    const [a, b, c] = s.players;
    b.hp = 1;
    const st = card('strike');
    const po = card('poison');
    a.hand = [st];
    b.hand = [po];
    c.hand = [card('poison')]; // c can't use poison on b
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
    s = pass(s, { player: b.id, kind: 'elixir' });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'elixir', about: b.id });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [po.id] });
    expect(getPlayer(s, b.id).hp).toBe(1);
    expect(getPlayer(s, b.id).alive).toBe(true);

    // someone else's poison is not accepted as a rescue
    s = setup();
    const [x, y, z] = s.players;
    y.hp = 1;
    const st2 = card('strike');
    const el = card('elixir');
    const zp = card('poison');
    x.hand = [st2];
    z.hand = [zp, el];
    s = applyAction(s, x.id, { type: 'play', cardId: st2.id, target: y.id });
    s = pass(s, { player: z.id, kind: 'elixir' });
    expect(s.prompt).toMatchObject({ player: z.id, kind: 'elixir' });
    expect(() => applyAction(s, z.id, { type: 'respond', cardIds: [zp.id] })).toThrow(GameError);
  });

  it('only one strike per turn by default and range is enforced', () => {
    let s = setup();
    const [a, b, c] = s.players;
    const s1 = card('strike');
    const s2 = card('strike');
    a.hand = [s1, s2];
    expect(() => applyAction(s, a.id, { type: 'play', cardId: s1.id, target: c.id })).toThrow('เลือกเป้าหมายนี้ไม่ได้');
    s = applyAction(s, a.id, { type: 'play', cardId: s1.id, target: b.id });
    expect(() => applyAction(s, a.id, { type: 'play', cardId: s2.id, target: b.id })).toThrow(GameError);
  });

  it('dying player can be saved with an elixir, otherwise dies', () => {
    let s = setup();
    const [a, b] = s.players;
    b.hp = 1;
    const st = card('strike');
    const el = card('elixir');
    a.hand = [st];
    b.hand = [el];
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
    s = pass(s, { player: b.id, kind: 'elixir' });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'elixir' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [el.id] });
    expect(getPlayer(s, b.id).hp).toBe(1);
    expect(getPlayer(s, b.id).alive).toBe(true);
  });

  it('elixir heals yourself or any injured player, at any distance', () => {
    let s = setup();
    const a = s.players[0];
    const far = s.players[2];
    const full = s.players[1];
    const e1 = card('elixir');
    const e2 = card('elixir');
    const e3 = card('elixir');
    a.hand = [e1, e2, e3];
    a.hp = a.maxHp - 1;
    far.hp = far.maxHp - 2;
    expect(() => applyAction(s, a.id, { type: 'play', cardId: e1.id, target: full.id })).toThrow('ผู้เล่นคนนี้พลังชีวิตเต็มอยู่แล้ว');
    s = applyAction(s, a.id, { type: 'play', cardId: e1.id, target: far.id });
    expect(getPlayer(s, far.id).hp).toBe(getPlayer(s, far.id).maxHp - 1);
    // no target = heal yourself
    s = applyAction(s, a.id, { type: 'play', cardId: e2.id });
    expect(getPlayer(s, a.id).hp).toBe(getPlayer(s, a.id).maxHp);
    expect(() => applyAction(s, a.id, { type: 'play', cardId: e3.id, target: a.id })).toThrow('พลังชีวิตเต็มอยู่แล้ว');
  });

  it('death reveals the role and can end the game', () => {
    let s = setup();
    const ruler = s.players[0];
    // make every non-ruler dead except one rebel, then kill the rebel
    const rebel = s.players.find((p) => p.role === 'rebel')!;
    for (const p of s.players) if (p !== ruler && p !== rebel) p.alive = false;
    rebel.hp = 1;
    // put the rebel next to the ruler by distance (alive players only)
    const st = card('strike');
    ruler.hand = [st];
    s = applyAction(s, ruler.id, { type: 'play', cardId: st.id, target: rebel.id });
    s = pass(s);
    expect(s.phase).toBe('over');
    expect(s.winner).toBe('ruler');
    expect(publicView(s).players.every((p) => p.role !== null)).toBe(true);
  });

  it('duel: the user picks who goes first, first one without strike loses', () => {
    let s = setup();
    const [a, b] = s.players;
    const du = card('duel');
    const sb = card('strike');
    a.hand = [du];
    b.hand = [sb];
    s = applyAction(s, a.id, { type: 'play', cardId: du.id, target: b.id });
    s = pass(s, { player: a.id, kind: 'choose' }); // everyone was offered a nullify first
    expect(s.prompt).toMatchObject({ player: a.id, kind: 'choose' });
    expect(s.prompt!.options!.map((o) => o.id)).toEqual(['tgt', 'src']);
    s = applyAction(s, a.id, { type: 'choose', id: 'tgt' });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'strike' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [sb.id] });
    expect(s.prompt).toMatchObject({ player: a.id, kind: 'strike' }); // a has none but is still asked
    s = pass(s);
    expect(getPlayer(s, a.id).hp).toBe(3);
    expect(getPlayer(s, b.id).hp).toBe(4);
  });

  it('duel: the user may choose to go first', () => {
    let s = setup();
    const [a, b] = s.players;
    const du = card('duel');
    a.hand = [du];
    b.hand = [card('strike')];
    s = applyAction(s, a.id, { type: 'play', cardId: du.id, target: b.id });
    s = pass(s, { player: a.id, kind: 'choose' });
    s = applyAction(s, a.id, { type: 'choose', id: 'src' });
    expect(s.prompt).toMatchObject({ player: a.id, kind: 'strike' });
    s = pass(s); // a has no strike: a loses at once
    expect(getPlayer(s, a.id).hp).toBe(3);
    expect(getPlayer(s, b.id).hand).toHaveLength(1);
  });

  it('volley asks every other player in turn', () => {
    let s = setup();
    const [a, b, c, d] = s.players;
    const v = card('volley');
    const g = card('guard');
    a.hand = [v];
    c.hand = [g];
    s = applyAction(s, a.id, { type: 'play', cardId: v.id });
    s = pass(s, { player: c.id, kind: 'guard' });
    expect(s.prompt).toMatchObject({ player: c.id, kind: 'guard' });
    s = applyAction(s, c.id, { type: 'respond', cardIds: [g.id] });
    s = pass(s);
    expect([b, c, d].map((p) => getPlayer(s, p.id).hp)).toEqual([3, 4, 3]);
  });

  it('volley asks everyone it hits at the same time, then plays the answers in turn order', () => {
    let s = setup();
    const [a, b, c, d] = s.players;
    const v = card('volley');
    const g = card('guard');
    const k = card('strike');
    a.hand = [v];
    c.hand = [g];
    d.hand = [k];
    s = applyAction(s, a.id, { type: 'play', cardId: v.id });
    s = pass(s, { kind: 'guard' });
    expect(s.prompt).toMatchObject({ kind: 'guard', group: [b.id, c.id, d.id] });
    // anyone may answer first: c guards before b has decided; the card stays in hand until c's turn in the volley
    s = applyAction(s, c.id, { type: 'respond', cardIds: [g.id], ask: s.prompt!.ask });
    expect(getPlayer(s, c.id).hand.map((x) => x.id)).toEqual([g.id]);
    expect(s.prompt).toMatchObject({ kind: 'guard', group: [b.id, d.id] });
    expect(() => applyAction(s, d.id, { type: 'respond', cardIds: [k.id] })).toThrow(GameError);
    s = applyAction(s, d.id, { type: 'respond', cardIds: [] });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [] });
    // nobody is asked a second time
    s = pass(s, { kind: 'guard' });
    expect(s.prompt?.kind).not.toBe('guard');
    expect([b, c, d].map((p) => getPlayer(s, p.id).hp)).toEqual([3, 4, 3]);
    expect(getPlayer(s, c.id).hand).toHaveLength(0);
    expect(s.discard.map((x) => x.id)).toContain(g.id);
  });

  it('barbarian asks everyone at once for a strike', () => {
    let s = setup();
    const [a, b, c, d] = s.players;
    const br = card('barbarian');
    const k = card('strike');
    a.hand = [br];
    b.hand = [k];
    s = applyAction(s, a.id, { type: 'play', cardId: br.id });
    s = pass(s, { kind: 'strike' });
    expect(s.prompt).toMatchObject({ kind: 'strike', group: [b.id, c.id, d.id] });
    expect(playerView(s, d.id).prompt).toMatchObject({ player: d.id, kind: 'strike' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [k.id] });
    s = applyAction(s, c.id, { type: 'respond', cardIds: [] });
    s = applyAction(s, d.id, { type: 'respond', cardIds: [] });
    expect(s.prompt?.kind).not.toBe('strike');
    expect([b, c, d].map((p) => getPlayer(s, p.id).hp)).toEqual([4, 3, 3]);
  });

  it('a guard card shows as a guard, not as the armor worn', () => {
    let s = setup();
    const [a, b] = s.players;
    const k = card('strike');
    const g = card('guard');
    a.hand = [k];
    b.hand = [g];
    b.equip.armor = card('rattan');
    s = applyAction(s, a.id, { type: 'play', cardId: k.id, target: b.id });
    s = pass(s, { player: b.id, kind: 'guard' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [g.id] });
    const guards = (s.fx ?? []).filter((f) => f.kind === 'guard');
    expect(guards).toHaveLength(1);
    expect(guards[0].gear).toBeUndefined();
  });

  it('each armor shows only when it works, and at that moment', () => {
    // rhino armor: a black judgment fails, and says so before the guard question
    let s = setup();
    let [a, b] = s.players;
    let k = card('strike');
    a.hand = [k];
    b.equip.armor = card('rhinoArmor');
    s.deck.push(card('guard', 'spade'));
    s = applyAction(s, a.id, { type: 'play', cardId: k.id, target: b.id });
    s = pass(s, { player: b.id, kind: 'guard' });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'guard' });
    const rhinoFx = (s.fx ?? []).filter((f) => f.gear === 'rhinoArmor').map((f) => [f.kind, f.good]);
    expect(rhinoFx).toEqual([['gear', false]]);

    // a red judgment blocks: the armor shows as the guard
    s = setup();
    [a, b] = s.players;
    k = card('strike');
    a.hand = [k];
    b.equip.armor = card('rhinoArmor');
    s.deck.push(card('guard', 'heart'));
    s = applyAction(s, a.id, { type: 'play', cardId: k.id, target: b.id });
    s = pass(s);
    expect((s.fx ?? []).filter((f) => f.kind === 'guard').map((f) => f.gear)).toEqual(['rhinoArmor']);
    expect(getPlayer(s, b.id).hp).toBe(getPlayer(s, b.id).maxHp);

    // iron shield shows right before the damage it lowers
    s = setup();
    [a, b] = s.players;
    k = card('strike');
    a.hand = [k];
    a.poisoned = true; // a poisoned strike deals 2
    b.equip.armor = card('ironShield');
    s = applyAction(s, a.id, { type: 'play', cardId: k.id, target: b.id });
    s = pass(s);
    const kinds = (s.fx ?? []).map((f) => (f.gear ? `${f.kind}:${f.gear}` : f.kind));
    const at = kinds.indexOf('gear:ironShield');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(kinds[at + 1]).toBe('damage');

    // rattan against a volley, pierced by the piercing halberd
    s = setup();
    [a, b] = s.players;
    const v = card('volley');
    a.hand = [v];
    a.equip.weapon = card('piercer');
    b.equip.armor = card('rattan');
    s = applyAction(s, a.id, { type: 'play', cardId: v.id });
    s = pass(s);
    expect((s.fx ?? []).some((f) => f.gear === 'piercer' && f.to === b.id)).toBe(true);
    expect((s.fx ?? []).some((f) => f.gear === 'rattan')).toBe(false);
  });

  it('end of turn forces discarding down to hp', () => {
    let s = setup();
    const a = s.players[0];
    a.hp = 2;
    a.hand = [card('guard'), card('guard'), card('guard'), card('guard')];
    s = applyAction(s, a.id, { type: 'endPlay' });
    expect(s.prompt).toMatchObject({ kind: 'discard', count: 2 });
    expect(() => applyAction(s, a.id, { type: 'respond', cardIds: [a.hand[0].id] })).toThrow(GameError);
    s = applyAction(s, a.id, { type: 'respond', cardIds: [a.hand[0].id, a.hand[1].id] });
    expect(s.current).toBe(1);
  });
});

describe('base set skills and cards', () => {
  function setup(n = 4) {
    const s = createGame(seats(n), 5, NO_PICK);
    for (const p of s.players) {
      p.general = 'ganning';
      p.hand = [];
      p.hp = p.maxHp = 4;
    }
    // a turn-start question from the dealt generals no longer applies
    s.prompt = null;
    s.stack = [];
    return s;
  }
  /** Everyone except `who` passes on the open prompt until `who` is asked (or no prompt remains). */
  function passUntil(s: GameState, who: string) {
    while (s.prompt && s.prompt.player !== who) s = applyAction(s, s.prompt.player, { type: 'respond', cardIds: [] });
    return s;
  }

  it('nullify cancels a tactic', () => {
    let s = setup();
    const [a, b] = s.players;
    const sab = card('sabotage');
    const nul = card('nullify');
    const keep = card('guard');
    a.hand = [sab];
    b.hand = [nul, keep];
    s = applyAction(s, a.id, { type: 'play', cardId: sab.id, target: b.id });
    // everyone else is offered the chance, card or not; the tactic's own user is not asked
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'nullify' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [nul.id] });
    // after a nullify, the user may counter it, but the nullifier is not asked about their own card
    expect(s.prompt).toMatchObject({ player: a.id, kind: 'nullify' });
    const asked: string[] = [];
    for (let i = 0; i < 20 && s.prompt?.kind === 'nullify'; i++) {
      asked.push(s.prompt.player);
      s = applyAction(s, s.prompt.player, { type: 'respond', cardIds: [] });
    }
    expect(asked).not.toContain(b.id);
    s = passUntil(s, '-');
    expect(getPlayer(s, b.id).hand.map((c) => c.id)).toEqual([keep.id]);
  });

  it('a nullify question goes to everyone at once and the first nullify wins', () => {
    let s = setup();
    const [a, b, c, d] = s.players;
    const sab = card('sabotage');
    const nulC = card('nullify');
    const nulD = card('nullify');
    a.hand = [sab];
    b.hand = [card('guard')];
    c.hand = [nulC];
    d.hand = [nulD];
    s = applyAction(s, a.id, { type: 'play', cardId: sab.id, target: b.id });
    expect(s.prompt).toMatchObject({ kind: 'nullify' });
    expect(s.prompt!.group!.sort()).toEqual([b.id, c.id, d.id].sort());
    const ask = s.prompt!.ask!;
    // d answers before b and c have said anything
    s = applyAction(s, d.id, { type: 'respond', cardIds: [nulD.id], ask });
    // c's answer was to the old question: refused
    expect(() => applyAction(s, c.id, { type: 'respond', cardIds: [nulC.id], ask })).toThrow(GameError);
    // a new round: everyone but d may cancel the cancel, the user included
    expect(s.prompt!.group!.sort()).toEqual([a.id, b.id, c.id].sort());
    expect(s.prompt!.ask).not.toBe(ask);
    for (const id of [a.id, b.id, c.id]) s = applyAction(s, id, { type: 'respond', cardIds: [], ask: s.prompt!.ask });
    s = passUntil(s, '-');
    expect(getPlayer(s, b.id).hand).toHaveLength(1); // sabotage was cancelled
    expect(getPlayer(s, c.id).hand).toHaveLength(1); // c kept their nullify
  });

  /** a uses sabotage or raid on b (two guards in hand, rhino armor on), picking the option with this id. */
  const prey = (def: 'sabotage' | 'raid', id: string) => {
    let s = setup();
    const [a, b] = s.players;
    const t = card(def);
    a.hand = [t];
    b.hand = [card('guard'), card('guard')];
    b.equip.armor = card('rhinoArmor');
    s = applyAction(s, a.id, { type: 'play', cardId: t.id, target: b.id });
    s = passUntil(s, a.id);
    while (s.prompt?.kind === 'nullify') s = passUntil(applyAction(s, s.prompt.player, { type: 'respond', cardIds: [] }), a.id);
    expect(s.prompt).toMatchObject({ player: a.id, kind: 'choose', backs: true });
    // the gear lies face up, the hand cards say nothing
    expect(s.prompt!.options!.map((o) => [o.id, o.card?.def])).toEqual([['eq:armor', 'rhinoArmor'], ['back:0', undefined], ['back:1', undefined]]);
    expect(JSON.stringify(publicView(s).prompt)).not.toContain('guard');
    s = applyAction(s, a.id, { type: 'choose', id });
    const seen = s.players.map((p) => playerView(s, p.id).fx.filter((e) => e.kind === 'destroy').map((e) => e.card?.def ?? 'back').join());
    return { s, a: getPlayer(s, a.id), b: getPlayer(s, b.id), seen };
  };

  it('sabotage: the user picks a face-down hand card or a piece of gear, and it is thrown away', () => {
    const gear = prey('sabotage', 'eq:armor');
    expect(gear.b.equip.armor).toBeUndefined();
    expect(gear.b.hand).toHaveLength(2);
    expect(gear.s.discard.at(-1)!.def).toBe('rhinoArmor');
    expect(gear.seen).toEqual(gear.seen.map(() => 'rhinoArmor')); // worn gear was face up already
    const hand = prey('sabotage', 'back:1');
    expect(hand.b.equip.armor).toBeDefined();
    expect(hand.b.hand).toHaveLength(1);
    expect(hand.a.hand).toHaveLength(0);
    // a card from the hand: only the one who lost it sees its face
    expect(hand.seen).toEqual(hand.seen.map((_, i) => (i === 1 ? 'guard' : 'back')));
  });

  it('raid: the same pick, but the raider keeps the card', () => {
    const gear = prey('raid', 'eq:armor');
    expect(gear.b.equip.armor).toBeUndefined();
    expect(gear.a.hand.map((c) => c.def)).toEqual(['rhinoArmor']);
    const hand = prey('raid', 'back:0');
    expect(hand.b.hand).toHaveLength(1);
    expect(hand.a.hand.map((c) => c.def)).toEqual(['guard']);
    // a hand comes and carries it off face down: nothing is destroyed
    expect(hand.seen).toEqual(hand.seen.map(() => ''));
    expect(publicView(hand.s).fx.filter((e) => e.kind === 'steal')).toEqual([expect.objectContaining({ from: hand.b.id, to: hand.a.id })]);
  });

  it('weapons do something when their strike deals damage', () => {
    const hit = (weapon: string, players = 4, tgtSeat = 3, prep?: (b: GameState['players'][number]) => void) => {
      let s = setup(players);
      const a = s.players[0];
      const b = s.players[tgtSeat];
      a.equip.weapon = card(weapon);
      const st = card('strike');
      a.hand = [st];
      b.hand = [card('elixir'), card('elixir')];
      prep?.(b);
      s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
      expect(s.prompt).toMatchObject({ player: b.id, kind: 'guard' });
      const hp = getPlayer(s, b.id).hp;
      s = applyAction(s, b.id, { type: 'respond', cardIds: [] });
      // look right after the hit, before anyone's next turn draws cards
      expect(getPlayer(s, b.id).hp).toBe(hp - 1);
      return getPlayer(s, b.id);
    };
    // iron sword: a random card from hand
    expect(hit('ironSword').hand).toHaveLength(1);
    // long spear: the horse goes
    const sp = hit('longSpear', 4, 3, (b) => (b.equip.horsePlus = card('warHorse')));
    expect(sp.equip.horsePlus).toBeUndefined();
    expect(sp.hand).toHaveLength(2);
    // great bow: only from distance 3 or more
    expect(hit('greatBow', 6, 3).hand).toHaveLength(1);
    expect(hit('greatBow', 6, 5).hand).toHaveLength(2);
  });

  it('new equipment: thunder sword, blood sword, veil bow, iron shield, thunder horse', () => {
    const strikeAt = (weapon: string | null, prep?: (s: GameState) => void) => {
      const s0 = setup(4);
      const a = s0.players[0];
      const b = s0.players[3];
      if (weapon) a.equip.weapon = card(weapon);
      const st = card('strike');
      a.hand = [st];
      b.hand = [];
      prep?.(s0);
      return { s: applyAction(s0, a.id, { type: 'play', cardId: st.id, target: b.id }), a, b, st };
    };

    // thunder sword: guarded, but a spade judgment still hits
    {
      let { s, a, b } = strikeAt('thunderSword', (s) => {
        s.players[3].hand = [card('guard', 'heart')];
        s.deck.push(card('elixir', 'spade'));
      });
      const g = getPlayer(s, b.id).hand[0];
      s = applyAction(s, b.id, { type: 'respond', cardIds: [g.id] });
      expect(getPlayer(s, b.id).hp).toBe(3);
      expect(getPlayer(s, a.id).hp).toBe(4);
    }
    // blood sword: pay 1 hp, the strike cannot be guarded
    {
      let { s, a, b } = strikeAt('bloodSword', (s) => (s.players[3].hand = [card('guard')]));
      expect(s.prompt).toMatchObject({ player: a.id, kind: 'choose' });
      s = applyAction(s, a.id, { type: 'choose', id: 'yes' });
      expect(s.prompt?.player === b.id && s.prompt?.kind === 'guard').toBe(false);
      expect(getPlayer(s, a.id).hp).toBe(3);
      expect(getPlayer(s, b.id).hp).toBe(3);
      expect(getPlayer(s, b.id).hand).toHaveLength(1);
    }
    // veil bow: a strike on top of the deck goes to hand
    {
      const top = card('strike', 'heart');
      const { s, a } = strikeAt('veilBow', (s) => s.deck.push(top));
      expect(getPlayer(s, a.id).hand.map((c) => c.id)).toContain(top.id);
    }
    // iron shield: a poisoned strike still deals only 1
    {
      let { s, b } = strikeAt(null, (s) => {
        s.players[0].poisoned = true;
        s.players[3].equip.armor = card('ironShield');
      });
      s = applyAction(s, b.id, { type: 'respond', cardIds: [] });
      expect(getPlayer(s, b.id).hp).toBe(3);
    }
    // thunder horse: +2 attack range
    {
      const s = setup(6);
      const [a, , , d] = s.players;
      expect(distance(s.players, a.id, d.id)).toBe(3);
      a.equip.horseMinus = card('thunderHorse');
      expect(distance(s.players, a.id, d.id)).toBe(1);
    }
  });

  it('one weapon, one armor and one horse at a time', () => {
    let s = setup();
    const [a] = s.players;
    const [h1, h2, w1, w2] = [card('swiftHorse'), card('warHorse'), card('ironSword'), card('longSpear')];
    a.hand = [h1, h2, w1, w2];
    for (const c of [h1, h2, w1, w2]) s = applyAction(s, a.id, { type: 'play', cardId: c.id });
    const me = getPlayer(s, a.id);
    expect(me.equip.horsePlus?.id).toBe(h2.id);
    expect(me.equip.horseMinus).toBeUndefined();
    expect(me.equip.weapon?.id).toBe(w2.id);
    expect(s.discard.map((c) => c.id)).toEqual(expect.arrayContaining([h1.id, w1.id]));
  });

  it('one nullify cancels an area tactic for everyone', () => {
    let s = setup();
    const [a, b] = s.players;
    const vol = card('volley');
    const nul = card('nullify');
    a.hand = [vol];
    b.hand = [nul];
    const hp = s.players.map((p) => p.hp);
    s = applyAction(s, a.id, { type: 'play', cardId: vol.id });
    // a single window for the whole card
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'nullify' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [nul.id] });
    const kinds: string[] = [];
    for (let i = 0; i < 40 && s.prompt && s.prompt.player !== a.id; i++) {
      kinds.push(s.prompt.kind);
      s = applyAction(s, s.prompt.player, { type: 'respond', cardIds: [] });
    }
    if (s.prompt?.kind === 'nullify') s = applyAction(s, a.id, { type: 'respond', cardIds: [] });
    for (let i = 0; i < 40 && s.prompt?.kind === 'nullify'; i++) {
      kinds.push(s.prompt.kind);
      s = applyAction(s, s.prompt.player, { type: 'respond', cardIds: [] });
    }
    expect(kinds).not.toContain('guard');
    expect(s.players.map((p) => p.hp)).toEqual(hp);
  });

  it('sabotage and duel need the target in attack range', () => {
    let s = setup(6);
    const [a, , , d] = s.players;
    const sab = card('sabotage');
    const duel = card('duel');
    a.hand = [sab, duel];
    d.hand = [card('guard')];
    expect(() => applyAction(s, a.id, { type: 'play', cardId: sab.id, target: d.id })).toThrow(GameError);
    expect(() => applyAction(s, a.id, { type: 'play', cardId: duel.id, target: d.id })).toThrow(GameError);
  });

  it('Zhang Fei may answer a strike with any 2 cards when he has no guard', () => {
    let s = setup();
    const [a, b] = s.players;
    b.general = 'zhangfei';
    const st = card('strike');
    const x = card('elixir');
    const y = card('duel');
    a.hand = [st];
    b.hand = [x, y];
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'guard', alt: { count: 2 } });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [x.id, y.id] });
    expect(getPlayer(s, b.id).hp).toBe(4);
    expect(getPlayer(s, b.id).hand.map((c) => c.id)).not.toContain(x.id);
    expect(getPlayer(s, b.id).hand.map((c) => c.id)).not.toContain(y.id);
  });

  it('Guan Yu drills: 2 cards as a strike, once per turn', () => {
    let s = setup();
    const [a, b] = s.players;
    a.general = 'guanyu';
    const cards = [card('elixir'), card('duel'), card('feast'), card('supply')];
    a.hand = [...cards];
    s = applyAction(s, a.id, { type: 'skill', key: 'drill', cardIds: [cards[0].id, cards[1].id], target: b.id });
    s = pass(s);
    expect(getPlayer(s, b.id).hp).toBe(3);
    expect(() => applyAction(s, a.id, { type: 'skill', key: 'drill', cardIds: [cards[2].id, cards[3].id], target: b.id })).toThrow(GameError);
  });

  it("Sun Quan's naval guard lets another Wu general guard for the ruler", () => {
    let s = setup();
    const [ruler, attacker, wu] = s.players;
    ruler.general = 'sunquan';
    attacker.general = 'caocao';
    const st = card('strike');
    const gd = card('guard');
    attacker.hand = [st];
    wu.hand = [gd];
    s.current = 1; // the attacker's turn
    s = applyAction(s, attacker.id, { type: 'play', cardId: st.id, target: ruler.id });
    s = passUntil(s, wu.id);
    expect(s.prompt).toMatchObject({ player: wu.id, kind: 'guard', about: ruler.id });
    s = applyAction(s, wu.id, { type: 'respond', cardIds: [gd.id] });
    expect(getPlayer(s, ruler.id).hp).toBe(4);
    expect(getPlayer(s, wu.id).hand.map((c) => c.id)).not.toContain(gd.id);
  });

  it('confine: a failed judgment skips both the draw and the play phase', () => {
    let s = setup();
    const [a, b] = s.players;
    const cf = card('confine');
    a.hand = [cf];
    s = applyAction(s, a.id, { type: 'play', cardId: cf.id, target: b.id });
    s = passUntil(s, '-');
    expect(getPlayer(s, b.id).delayed.map((c) => c.def)).toEqual(['confine']);
    s.deck.push(card('strike', 'club')); // the judgment card
    const handBefore = getPlayer(s, b.id).hand.length;
    s = applyAction(s, a.id, { type: 'endPlay' });
    s = passUntil(s, '-');
    while (s.prompt && s.players[s.current].id === a.id) s = applyAction(s, s.prompt.player, botAction(s, s.prompt.player));
    // b drew nothing
    expect(getPlayer(s, b.id).hand.length).toBe(handBefore);
    expect(s.log.some((l) => l.includes('ข้ามช่วงจั่ว'))).toBe(true);
    // b's play phase was skipped: the turn has moved past b
    expect(s.players[s.current].id).not.toBe(b.id);
    expect(getPlayer(s, b.id).delayed).toHaveLength(0);
  });
});

describe('delayed tactics can only be nullified when laid down', () => {
  function setup() {
    const s = createGame(seats(4), 5, NO_PICK);
    for (const p of s.players) {
      p.general = 'ganning';
      p.hand = [];
      p.hp = p.maxHp = 4;
    }
    // a turn-start question from the dealt generals no longer applies
    s.prompt = null;
    s.stack = [];
    return s;
  }
  function passUntil(s: GameState, who: string) {
    while (s.prompt && s.prompt.player !== who) s = applyAction(s, s.prompt.player, { type: 'respond', cardIds: [] });
    return s;
  }

  it('a nullify while placing confine throws the card away', () => {
    let s = setup();
    const [a, b] = s.players;
    const cf = card('confine');
    const nu = card('nullify');
    a.hand = [cf];
    b.hand = [nu];
    s = applyAction(s, a.id, { type: 'play', cardId: cf.id, target: b.id });
    s = pass(s, { player: b.id, kind: 'nullify' });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'nullify' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [nu.id] });
    s = pass(s, { player: a.id, kind: 'play' });
    expect(getPlayer(s, b.id).delayed).toHaveLength(0);
    expect(s.discard.map((c) => c.id)).toContain(cf.id);
  });

  it('no one is asked to nullify at the judgment', () => {
    let s = setup();
    const [a, b] = s.players;
    const cf = card('confine');
    a.hand = [cf];
    s = applyAction(s, a.id, { type: 'play', cardId: cf.id, target: b.id });
    s = passUntil(s, '-');
    expect(getPlayer(s, b.id).delayed).toHaveLength(1);
    for (const p of s.players) p.hand.push(card('nullify'));
    s.deck.push(card('strike', 'club'));
    s = applyAction(s, a.id, { type: 'endPlay' });
    let askedAtJudgment = false;
    for (let i = 0; i < 200 && s.prompt && getPlayer(s, b.id).delayed.length; i++) {
      if (s.prompt.kind === 'nullify') askedAtJudgment = true;
      s = applyAction(s, s.prompt.player, { type: 'respond', cardIds: [] });
    }
    expect(askedAtJudgment).toBe(false);
    expect(getPlayer(s, b.id).delayed).toHaveLength(0);
  });
});

describe('nobody is asked to cancel their own tactic', () => {
  function setup() {
    const s = createGame(seats(4), 5, NO_PICK);
    for (const p of s.players) {
      p.general = 'ganning';
      p.hand = [];
      p.hp = p.maxHp = 3;
    }
    return s;
  }
  it.each(['sabotage', 'raid', 'duel', 'volley', 'barbarian', 'supply', 'feast', 'alliance', 'lightning', 'confine'])('%s', (def) => {
    let s = setup();
    const [a, b, c] = s.players;
    const tc = card(def);
    a.hand = [tc, card('nullify'), card('nullify')];
    b.hand = [card('strike'), card('guard')];
    c.hand = [card('strike'), card('guard')];
    const needsTarget = ['sabotage', 'raid', 'duel', 'alliance', 'confine'].includes(def);
    s = applyAction(s, a.id, { type: 'play', cardId: tc.id, ...(needsTarget ? { target: b.id } : {}) });
    for (let i = 0; i < 60 && s.prompt; i++) {
      if (s.prompt.kind === 'nullify') expect(s.prompt.group ?? [s.prompt.player], `${def}: asked ${s.prompt.player}`).not.toContain(a.id);
      s = applyAction(s, s.prompt.player, s.prompt.kind === 'choose' ? { type: 'choose', id: s.prompt.options![0].id } : { type: 'respond', cardIds: [] });
    }
  });

  it('after someone cancels and another cancels back, the user is still not asked to cancel', () => {
    let s = setup();
    const [a, b, c] = s.players;
    const tc = card('sabotage');
    const n1 = card('nullify');
    const n2 = card('nullify');
    a.hand = [tc, card('nullify')];
    b.hand = [n1, card('strike')];
    c.hand = [n2];
    s = applyAction(s, a.id, { type: 'play', cardId: tc.id, target: b.id });
    s = pass(s, { player: b.id, kind: 'nullify' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [n1.id] });
    // a is asked now — to cancel b's cancel
    s = pass(s, { player: c.id, kind: 'nullify' });
    s = applyAction(s, c.id, { type: 'respond', cardIds: [n2.id] });
    for (let i = 0; i < 40 && s.prompt?.kind === 'nullify'; i++) {
      expect(s.prompt.player).not.toBe(a.id);
      s = applyAction(s, s.prompt.player, { type: 'respond', cardIds: [] });
    }
  });
});

describe('bot games', () => {
  it.each([4, 5, 6, 7, 8])('%i bots finish a game without breaking card counts', (n) => {
    for (let seed = 1; seed <= 25; seed++) {
      const { s } = playOut(seed * 97 + n, n);
      expect(s.phase, `seed ${seed}`).toBe('over');
      expect(s.winner).not.toBeNull();
    }
  }, 60000);
});

describe('game clock', () => {
  it('stamps the start once and the end when the game is over', () => {
    const s = createGame(seats(4), 1, NO_PICK);
    stampClock(s, 1000);
    stampClock(s, 5000);
    expect(s.startedAt).toBe(1000);
    expect(s.endedAt).toBeUndefined();
    s.phase = 'over';
    stampClock(s, 9000);
    stampClock(s, 12000);
    expect(s.endedAt).toBe(9000);
  });
});

describe('พี่ใหญ่ติน', () => {
  function setup() {
    const s = createGame(seats(4), 5, NO_PICK);
    for (const p of s.players) {
      p.general = 'ganning';
      p.hand = [];
      p.equip = {};
      p.delayed = [];
      p.hp = p.maxHp = 4;
    }
    s.players[0].general = 'tin';
    s.players[0].hp = s.players[0].maxHp = 5;
    return s;
  }
  const passAll = (s: GameState) => {
    for (let i = 0; i < 60 && s.prompt; i++) s = applyAction(s, s.prompt.player, { type: 'respond', cardIds: [] });
    return s;
  };

  it('กวาดล้างโลหิต: pays 1 life, then everyone else guards or loses 1', () => {
    let s = setup();
    const [t, b, c, d] = s.players;
    const g = card('guard');
    c.hand = [g];
    s = applyAction(s, t.id, { type: 'skill', key: 'bloodSweep', cardIds: [] });
    // c guards, the others don't
    for (let i = 0; i < 20 && s.prompt; i++) {
      const pr = s.prompt;
      s = applyAction(s, pr.player, { type: 'respond', cardIds: pr.player === c.id && pr.kind === 'guard' ? [g.id] : [] });
    }
    expect(getPlayer(s, t.id).hp).toBe(4);
    expect(getPlayer(s, b.id).hp).toBe(3);
    expect(getPlayer(s, c.id).hp).toBe(4);
    expect(getPlayer(s, d.id).hp).toBe(3);
    expect(() => applyAction(s, t.id, { type: 'skill', key: 'bloodSweep', cardIds: [] })).toThrow(GameError); // once a turn
  });

  it('กวาดล้างโลหิต needs at least 2 life', () => {
    const s = setup();
    s.players[0].hp = 1;
    expect(() => applyAction(s, s.players[0].id, { type: 'skill', key: 'bloodSweep', cardIds: [] })).toThrow(GameError);
  });

  it('two spades heal 1', () => {
    let s = setup();
    const t = s.players[0];
    t.hp = 3;
    const a = card('strike', 'spade');
    const b = card('guard', 'spade');
    t.hand = [a, b];
    s = applyAction(s, t.id, { type: 'skill', key: 'spadeHeal', cardIds: [a.id, b.id] });
    expect(getPlayer(s, t.id).hp).toBe(4);
    expect(getPlayer(s, t.id).hand).toHaveLength(0);
    const h = card('strike', 'heart');
    const k = card('strike', 'spade');
    getPlayer(s, t.id).hand = [h, k];
    expect(() => applyAction(s, t.id, { type: 'skill', key: 'spadeHeal', cardIds: [h.id, k.id] })).toThrow(GameError);
  });

  it('ราชันไม่สิ้นชีพ: once a game, drops everything, comes back at 2 and skips the next draw', () => {
    let s = setup();
    const [t, b] = s.players;
    t.hp = 1;
    t.hand = [card('guard'), card('guard')];
    t.equip.weapon = card('ironSword');
    const st = card('strike');
    b.hand = [st];
    s.current = 1;
    s = applyAction(s, b.id, { type: 'play', cardId: st.id, target: t.id });
    s = passAll(s);
    const me = getPlayer(s, t.id);
    expect(me.alive).toBe(true);
    expect(me.hp).toBe(2);
    expect(me.hand).toHaveLength(0);
    expect(me.equip.weapon).toBeUndefined();
    expect(me.skipDraw).toBe(true);
    expect(me.gameUsed).toContain('undyingKing');
  });

  it('ราชันเหนือบัลลังก์ heals 1 at the start of his turn only while ruler', () => {
    let s = setup();
    const t = s.players[0];
    expect(t.role).toBe('ruler');
    t.hp = 3;
    s.prompt = null;
    s.stack = [];
    s.current = 3;
    s.players[3].hand = [];
    s = applyAction(s, s.players[3].id, { type: 'endPlay' });
    expect(s.current).toBe(0);
    expect(getPlayer(s, t.id).hp).toBe(4);
    expect(s.log.some((l) => l.includes('ราชันเหนือบัลลังก์'))).toBe(true);
    // not the ruler: no heal
    let s2 = setup();
    s2.players[0].role = 'rebel';
    s2.players[0].hp = 3;
    s2.prompt = null;
    s2.stack = [];
    s2.current = 3;
    s2.players[3].hand = [];
    s2 = applyAction(s2, s2.players[3].id, { type: 'endPlay' });
    expect(getPlayer(s2, s2.players[0].id).hp).toBe(3);
  });
});

describe('roles by number of players', () => {
  const count = (roles: string[]) => ['ruler', 'loyal', 'spy', 'rebel'].map((r) => roles.filter((x) => x === r).length);
  it.each([
    [4, 1, [1, 1, 1, 1]],
    [4, 2, [1, 1, 1, 1]],
    [5, 1, [1, 1, 1, 2]],
    [5, 2, [1, 1, 1, 2]],
    [6, 1, [1, 1, 1, 3]],
    [6, 2, [1, 1, 2, 2]],
    [7, 1, [1, 1, 1, 4]],
    [7, 2, [1, 1, 2, 3]],
    [8, 1, [1, 2, 1, 4]],
    [8, 2, [1, 2, 2, 3]],
  ])('%i players, %i spies chosen', (n, spies, want) => {
    expect(count(roleSet(n, spies))).toEqual(want);
    // dealt, and drawn from the pile
    const s = createGame(seats(n), 7, { pickGenerals: false, spies });
    expect(count(s.players.map((p) => p.role))).toEqual(want);
    expect(count(publicView(s).roleSet)).toEqual(want);
    const d = createGame(seats(n), 7, { drawRoles: true, spies });
    expect(count(d.roleDeck as string[])).toEqual(want);
    expect(count(publicView(d).roleSet)).toEqual(want);
  });

  it('plays with one spy unless two are asked for', () => {
    expect(count(createGame(seats(8), 7, NO_PICK).players.map((p) => p.role))).toEqual([1, 2, 1, 4]);
  });

  it('of two spies only the last one standing wins', () => {
    expect(sideWon('spy', 'spy', true)).toBe(true);
    expect(sideWon('spy', 'spy', false)).toBe(false);
    // the ruler's and the rebels' sides still win together, dead or alive
    expect(sideWon('ruler', 'loyal', false)).toBe(true);
    expect(sideWon('rebel', 'rebel', false)).toBe(true);
  });

  it.each([6, 7, 8])('%i bots with two spies finish a game', (n) => {
    for (let seed = 1; seed <= 12; seed++) {
      let s = createGame(seats(n), seed * 53 + n, { pickGenerals: false, spies: 2 });
      for (let i = 0; i < 8000 && s.phase !== 'over'; i++) s = applyAction(s, currentActor(s)!, botAction(s, currentActor(s)!));
      expect(s.phase, `seed ${seed}`).toBe('over');
      const won = gameRecord(s, 'g', 'solo')!.players.filter((p) => p.won);
      expect(won.length).toBeGreaterThan(0);
      if (s.winner === 'spy') expect(won).toHaveLength(1);
    }
  }, 60000);
});

describe('game records', () => {
  it('records time, winner and every role once the game is over', () => {
    let s = createGame(seats(5), 3, NO_PICK);
    expect(gameRecord(s, 'x', 'solo')).toBeNull();
    stampClock(s, 1000);
    const { s: done } = (() => {
      let st = s;
      for (let i = 0; i < 5000 && st.phase !== 'over'; i++) st = applyAction(st, currentActor(st)!, botAction(st, currentActor(st)!));
      return { s: st };
    })();
    s = stampClock(done, 61000);
    const r = gameRecord(s, 'g1', 'online')!;
    expect(r).toMatchObject({ id: 'g1', mode: 'online', startedAt: 1000, endedAt: 61000, ms: 60000, winner: s.winner });
    expect(r.players).toHaveLength(5);
    expect(r.players.map((p) => p.role).sort()).toEqual(s.players.map((p) => p.role).sort());
    const ruler = r.players.find((p) => p.role === 'ruler')!;
    expect(ruler.won).toBe(s.winner === 'ruler');
    expect(r.players.some((p) => p.won)).toBe(true);
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });
});

describe('test mode', () => {
  it('uses the chosen generals, role and hand, and can hand out cards', () => {
    const st = seats(5).map((x, i) => ({ ...x, isBot: i !== 2 }));
    let s = createGame(st, 7, {
      sandbox: { generals: { p2: 'guanyu', p4: 'zhugeliang' }, roles: { p2: 'rebel' }, hands: { p2: ['strike', 'strike', 'piercer', 'nullify'] } },
    });
    expect(s.phase).toBe('play');
    const me = getPlayer(s, 'p2');
    expect(me.general).toBe('guanyu');
    expect(me.role).toBe('rebel');
    expect(getPlayer(s, 'p4').general).toBe('zhugeliang');
    expect(s.players[0].role).toBe('ruler');
    expect(new Set(s.players.map((p) => p.general)).size).toBe(5);
    expect(me.hand.map((c) => c.def).sort()).toEqual(['nullify', 'piercer', 'strike', 'strike']);
    const ids = s.players.flatMap((p) => p.hand.map((c) => c.id)).concat(s.deck.map((c) => c.id));
    expect(new Set(ids).size).toBe(ids.length);
    const n = me.hand.length;
    s = sandboxGive(s, 'p2', 'lightning');
    expect(getPlayer(s, 'p2').hand).toHaveLength(n + 1);
    expect(getPlayer(s, 'p2').hand.at(-1)!.def).toBe('lightning');
    getPlayer(s, 'p2').hp = 1;
    s = sandboxHeal(s, 'p2');
    expect(getPlayer(s, 'p2').hp).toBe(getPlayer(s, 'p2').maxHp);
    expect(() => sandboxGive(s, 'p2', 'nope')).toThrow(GameError);
  });
});
