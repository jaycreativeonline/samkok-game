import { describe, expect, it } from 'vitest';
import { botAction } from './bot';
import { applyAction, createGame, currentActor, GameError, getPlayer } from './engine';
import { distance } from './rules';
import type { Card, GameState, SeatInfo } from './types';
import { playerView, publicView } from './view';

const seats = (n: number): SeatInfo[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, isBot: true }));

const NO_PICK = { pickGenerals: false };
let nextId = 1000;
const card = (def: string, suit: Card['suit'] = 'spade'): Card => ({ id: nextId++, def, suit, rank: 5 });

function totalCards(s: GameState) {
  return (
    s.deck.length +
    s.discard.length +
    s.players.reduce((n, p) => n + p.hand.length + p.plans.length + p.delayed.length + Object.keys(p.equip).length, 0) +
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

describe('setup', () => {
  it('deals roles, generals and 4 cards (+ first draw) to everyone', () => {
    const s = createGame(seats(5), 42, NO_PICK);
    expect(s.players).toHaveLength(5);
    expect(s.players[0].role).toBe('ruler');
    const roles = s.players.map((p) => p.role).sort();
    expect(roles).toEqual(['loyal', 'rebel', 'rebel', 'ruler', 'spy']);
    expect(s.players[0].hand.length).toBeGreaterThanOrEqual(6);
    expect(s.players[1].hand).toHaveLength(4);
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
  it('ruler picks first from 4 public-facing options, others from 3 hidden ones', () => {
    let s = createGame(seats(5), 21);
    expect(s.phase).toBe('pick');
    expect(s.prompt).toMatchObject({ player: s.players[0].id, kind: 'pick' });
    expect(s.players.every((p) => p.hand.length === 0)).toBe(true);
    const ruler = s.players[0];
    const rulerView = playerView(s, ruler.id);
    expect(rulerView.pickOptions).toHaveLength(4);
    expect(playerView(s, s.players[1].id).pickOptions).toEqual([]);
    expect(JSON.stringify(publicView(s))).not.toContain(rulerView.pickOptions[1]);

    expect(() => applyAction(s, ruler.id, { type: 'pick', general: 'nope' })).toThrow(GameError);
    expect(() => applyAction(s, ruler.id, { type: 'endPlay' })).toThrow(GameError);
    s = applyAction(s, ruler.id, { type: 'pick', general: rulerView.pickOptions[2] });
    expect(publicView(s).players[0].general).toBe(rulerView.pickOptions[2]);

    const second = s.players[1];
    expect(s.prompt).toMatchObject({ player: second.id, kind: 'pick' });
    const opts = playerView(s, second.id).pickOptions;
    expect(opts).toHaveLength(3);
    expect(opts).not.toContain(rulerView.pickOptions[2]);
    s = applyAction(s, second.id, { type: 'pick', general: opts[0] });
    // others can't see a non-ruler's pick yet, but the picker can
    expect(publicView(s).players[1].general).toBe('');
    expect(playerView(s, second.id).players[1].general).toBe(opts[0]);

    for (const p of s.players.slice(2)) {
      s = applyAction(s, p.id, { type: 'pick', general: playerView(s, p.id).pickOptions[0] });
    }
    // start-of-turn skills may ask the ruler something first
    while (s.prompt) s = applyAction(s, s.prompt.player, botAction(s, s.prompt.player));
    expect(s.phase).toBe('play');
    expect(s.current).toBe(0);
    expect(new Set(s.players.map((p) => p.general)).size).toBe(5);
    expect(s.players[0].maxHp).toBeGreaterThanOrEqual(4); // ruler +1 with 5 players
    expect(s.players[0].hand.length).toBeGreaterThanOrEqual(5);
    expect(s.players[1].hand).toHaveLength(4);
    expect(publicView(s).players.every((p) => p.general !== '')).toBe(true);
  });

  it('8 players always have enough generals to choose from', () => {
    let s = createGame(seats(8), 5);
    while (s.phase === 'pick') {
      const id = s.prompt!.player;
      expect(s.pickOptions.length).toBeGreaterThanOrEqual(2);
      s = applyAction(s, id, botAction(s, id));
    }
    expect(s.phase).toBe('play');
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
    return s;
  }

  it('strike without guard deals 1 damage', () => {
    let s = setup();
    const [a, b] = s.players;
    const st = card('strike');
    a.hand = [st];
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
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
    expect(currentActor(s)).toBe(a.id);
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
    expect(getPlayer(s, d.id).hp).toBe(3);
    expect(getPlayer(s, d.id).hand).toHaveLength(0);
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
    c.hand = [card('poison')]; // c can't use poison on b, so c is never asked
    s = applyAction(s, a.id, { type: 'play', cardId: st.id, target: b.id });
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
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'elixir' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [el.id] });
    expect(getPlayer(s, b.id).hp).toBe(1);
    expect(getPlayer(s, b.id).alive).toBe(true);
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
    expect(s.phase).toBe('over');
    expect(s.winner).toBe('ruler');
    expect(publicView(s).players.every((p) => p.role !== null)).toBe(true);
  });

  it('duel: target goes first, first one without strike loses', () => {
    let s = setup();
    const [a, b] = s.players;
    const du = card('duel');
    const sb = card('strike');
    a.hand = [du];
    b.hand = [sb];
    s = applyAction(s, a.id, { type: 'play', cardId: du.id, target: b.id });
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'strike' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [sb.id] });
    expect(getPlayer(s, a.id).hp).toBe(3);
    expect(getPlayer(s, b.id).hp).toBe(4);
  });

  it('volley asks every other player in turn', () => {
    let s = setup();
    const [a, b, c, d] = s.players;
    const v = card('volley');
    const g = card('guard');
    a.hand = [v];
    c.hand = [g];
    s = applyAction(s, a.id, { type: 'play', cardId: v.id });
    expect(s.prompt).toMatchObject({ player: c.id });
    s = applyAction(s, c.id, { type: 'respond', cardIds: [g.id] });
    expect([b, c, d].map((p) => getPlayer(s, p.id).hp)).toEqual([3, 4, 3]);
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
    s = passUntil(s, b.id);
    expect(s.prompt).toMatchObject({ player: b.id, kind: 'nullify' });
    s = applyAction(s, b.id, { type: 'respond', cardIds: [nul.id] });
    s = passUntil(s, '-');
    expect(getPlayer(s, b.id).hand.map((c) => c.id)).toEqual([keep.id]);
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
    expect(getPlayer(s, b.id).hand).toHaveLength(0);
  });

  it('Guan Yu drills: 2 cards as a strike, once per turn', () => {
    let s = setup();
    const [a, b] = s.players;
    a.general = 'guanyu';
    const cards = [card('elixir'), card('duel'), card('feast'), card('supply')];
    a.hand = [...cards];
    s = applyAction(s, a.id, { type: 'skill', key: 'drill', cardIds: [cards[0].id, cards[1].id], target: b.id });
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
    expect(getPlayer(s, wu.id).hand).toHaveLength(0);
  });

  it('confine: a failed judgment skips the play phase', () => {
    let s = setup();
    const [a, b] = s.players;
    const cf = card('confine');
    a.hand = [cf];
    s = applyAction(s, a.id, { type: 'play', cardId: cf.id, target: b.id });
    s = passUntil(s, '-');
    expect(getPlayer(s, b.id).delayed.map((c) => c.def)).toEqual(['confine']);
    s.deck.push(card('strike', 'club')); // the judgment card
    s = applyAction(s, a.id, { type: 'endPlay' });
    s = passUntil(s, '-');
    while (s.prompt && s.players[s.current].id === a.id) s = applyAction(s, s.prompt.player, botAction(s, s.prompt.player));
    // b's play phase was skipped: the turn has moved past b
    expect(s.players[s.current].id).not.toBe(b.id);
    expect(getPlayer(s, b.id).delayed).toHaveLength(0);
  });
});

describe('bot games', () => {
  it.each([4, 5, 6, 7, 8])('%i bots finish a game without breaking card counts', (n) => {
    for (let seed = 1; seed <= 25; seed++) {
      const { s } = playOut(seed * 97 + n, n);
      expect(s.phase, `seed ${seed}`).toBe('over');
      expect(s.winner).not.toBeNull();
    }
  });
});
