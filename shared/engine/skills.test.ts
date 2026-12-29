/**
 * Every general's skills, one real situation each: the skill fires when it should, does what its
 * text says, and respects its limits (once a turn / round / game).
 */
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, currentActor, getPlayer, seatsOf, zoneCards } from './engine';
import { botAction } from './bot';
import { GENERALS, GOD_TOKENS, hasSkill } from './generals';
import { chainOf } from './links';
import { activeSkills, distance, skillTargets, handLimit, strikeLimit, targetsFor } from './rules';
import { playerView, publicView } from './view';
import type { Card, GameState, Player, Role, SeatInfo } from './types';

let nextId = 5000;
const card = (def: string, suit: Card['suit'] = 'spade', rank = 5): Card => ({ id: nextId++, def, suit, rank });

/** A table of these generals (seat order), everyone a bot, empty hands, player 0 in their play phase. */
function table(gens: string[], roles?: Role[]): GameState {
  const seats: SeatInfo[] = gens.map((_, i) => ({ id: `p${i}`, name: `P${i}`, isBot: true }));
  const s = createGame(seats, 7, { pickGenerals: false });
  // the game shuffles the seats: name each seat after its place so tests read naturally
  s.players.forEach((p, i) => {
    p.id = `p${i}`;
    p.name = `P${i}`;
  });
  s.players.forEach((p, i) => {
    p.general = gens[i];
    p.hp = p.maxHp = GENERALS[gens[i]].hp;
    p.hand = [];
    p.equip = {};
    p.plans = [];
    p.delayed = [];
    p.turnUsed = [];
    p.roundUsed = [];
    p.gameUsed = [];
    p.strikesUsed = 0;
    p.bonusStrikes = 0;
    p.tokens = GOD_TOKENS[gens[i]]?.start;
    p.stars = undefined;
    p.godForm = gens[i] === 'sunquangod' ? 'kun' : undefined;
    if (roles) p.role = roles[i];
  });
  s.prompt = null;
  s.stack = [];
  s.current = 0;
  return s;
}
const P = (s: GameState, i: number): Player => s.players[i];
const me = (s: GameState, i: number) => getPlayer(s, `p${i}`);
/** Put cards on top of the deck: the last one given is drawn / revealed first. */
const stack = (s: GameState, ...cards: Card[]) => s.deck.push(...cards);

type Handler = (s: GameState) => { type: 'choose'; id: string } | { type: 'respond'; cardIds: number[] } | undefined;
/**
 * Answer every open question: `h` may answer one (return an action), otherwise the default is
 * "no": decline a skill, pass a card question, pick the first option when there is no "no".
 */
function drive(s: GameState, h: Handler = () => undefined, max = 80): GameState {
  for (let i = 0; i < max && s.prompt && s.phase !== 'over'; i++) {
    const pr = s.prompt;
    const a = h(s);
    if (a) {
      s = applyAction(s, pr.player, a);
      continue;
    }
    if (pr.kind === 'choose') {
      const no = pr.options!.find((o) => o.id === 'no');
      s = applyAction(s, pr.player, { type: 'choose', id: (no ?? pr.options![0]).id });
    } else if ((pr.kind === 'cards' || pr.kind === 'discard') && !pr.optional) {
      const pick = zoneCards(s, getPlayer(s, pr.player), pr)
        .slice(0, pr.count ?? 1)
        .map((c) => c.id);
      s = applyAction(s, pr.player, { type: 'respond', cardIds: pick });
    } else {
      s = applyAction(s, pr.player, { type: 'respond', cardIds: [] });
    }
  }
  return s;
}
const choose = (who: string, id: string, key?: string): Handler => (s) =>
  s.prompt?.player === who && s.prompt.kind === 'choose' && (!key || s.prompt.reason?.includes(key)) && s.prompt.options?.some((o) => o.id === id)
    ? { type: 'choose', id }
    : undefined;
const give = (who: string, ids: number[], kind?: string): Handler => (s) =>
  s.prompt?.player === who && (!kind || s.prompt.kind === kind) ? { type: 'respond', cardIds: ids } : undefined;
const any = (...hs: Handler[]): Handler => {
  const used = new Set<number>();
  return (s) => {
    for (let i = 0; i < hs.length; i++) {
      if (used.has(i)) continue;
      const a = hs[i](s);
      if (a) {
        used.add(i);
        return a;
      }
    }
    return undefined;
  };
};
/** A strike that does not end the attacker's play phase (so the results are checked in this turn). */
const strike = (s: GameState, from: number, to: number, c = card('strike')) => {
  P(s, from).hand.push(c);
  P(s, from).bonusStrikes += 1;
  return applyAction(s, `p${from}`, { type: 'play', cardId: c.id, target: `p${to}` });
};
/** End the current player's turn and run the next player's turn start. */
function nextTurnOf(s: GameState, idx: number, h?: Handler): GameState {
  const n = s.players.length;
  s.current = (idx - 1 + n) % n;
  const prev = P(s, s.current);
  prev.hand = [];
  s.prompt = null;
  s.stack = [];
  s = applyAction(s, prev.id, { type: 'endPlay' });
  return drive(s, h);
}

// ------------------------------------------------------------------ Shu
describe('เล่าปี่', () => {
  it('เยือนกระท่อมสามครั้ง: draw 3, then throw 2', () => {
    let s = table(['caocao', 'liubei', 'zhangliao', 'guojia']);
    s = nextTurnOf(s, 1, choose('p1', 'skill'));
    expect(s.current).toBe(1);
    expect(me(s, 1).hand).toHaveLength(1);
  });

  it('รับแทนพี่น้อง: takes another Shu general’s hit and draws 2, once a round', () => {
    let s = table(['caocao', 'liubei', 'zhangfei', 'guojia']);
    s = strike(s, 0, 1); // p0 → p1 is in range 1; strike Zhang Fei instead
    s = drive(s);
    s = table(['caocao', 'zhangfei', 'liubei', 'guojia']);
    s = strike(s, 0, 1);
    s = drive(s, choose('p2', 'yes', 'รับแทนพี่น้อง'));
    expect(me(s, 1).hp).toBe(4);
    expect(me(s, 2).hp).toBe(3);
    expect(me(s, 2).hand).toHaveLength(2);
    expect(me(s, 2).roundUsed).toContain('shoulder');
  });

  it('คำสาบานสวนท้อ (ruler): two cards bring a dying Shu general back to 1', () => {
    let s = table(['liubei', 'zhangfei', 'caocao', 'guojia'], ['ruler', 'loyal', 'rebel', 'spy']);
    me(s, 0).hand = [card('duel'), card('feast')];
    me(s, 1).hp = 1;
    s.current = 2;
    s = strike(s, 2, 1);
    const ids = me(s, 0).hand.map((c) => c.id);
    s = drive(s, give('p0', ids, 'cards'));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 0).hand).toHaveLength(0);
  });
});

describe('กวนอู', () => {
  it('ฝ่าห้าด่านหกขุนพล: a kill heals 1 and gives one more strike this turn', () => {
    let s = table(['guanyu', 'caocao', 'zhangliao', 'guojia'], ['ruler', 'rebel', 'loyal', 'spy']);
    me(s, 0).hp = 2;
    me(s, 1).hp = 1;
    const first = card('strike');
    me(s, 0).hand.push(first);
    s = applyAction(s, 'p0', { type: 'play', cardId: first.id, target: 'p1' });
    s = drive(s);
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 0).hp).toBe(3);
    // still in the play phase, and may strike again
    expect(s.current).toBe(0);
    expect(s.prompt).toBeNull();
    const c = card('strike');
    me(s, 0).hand.push(c);
    s = applyAction(s, 'p0', { type: 'play', cardId: c.id, target: 'p3' });
    expect(s.prompt?.player).toBe('p3');
  });
});

describe('เตียวหุย', () => {
  it('เจ็บแล้วเดือด: hurt now, one more strike next turn', () => {
    let s = table(['caocao', 'zhangfei', 'zhangliao', 'guojia']);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 1).rageNext).toBe(true);
    s = nextTurnOf(s, 1);
    expect(me(s, 1).bonusStrikes).toBe(1);
  });
});

describe('จูกัดเหลียง', () => {
  it('อัจฉริยะ: draws 3 in the draw phase', () => {
    let s = table(['caocao', 'zhugeliang', 'zhangliao', 'guojia']);
    s = nextTurnOf(s, 1);
    expect(me(s, 1).hand).toHaveLength(3);
  });
});

describe('จูล่ง', () => {
  it('ทะลวงทัพ: a successful guard draws 1', () => {
    let s = table(['caocao', 'zhaoyun', 'zhangliao', 'guojia']);
    const g = card('guard');
    me(s, 1).hand = [g];
    s = strike(s, 0, 1);
    s = drive(s, give('p1', [g.id], 'guard'));
    expect(me(s, 1).hp).toBe(4);
    expect(me(s, 1).hand).toHaveLength(1);
  });

  it('อัศวินเกราะเงิน: with weapon and horse, takes the guard card that stopped him', () => {
    let s = table(['zhaoyun', 'caocao', 'zhangliao', 'guojia']);
    me(s, 0).equip.weapon = card('ironSword');
    me(s, 0).equip.horseMinus = card('swiftHorse');
    const g = card('guard');
    me(s, 1).hand = [g];
    s = strike(s, 0, 1);
    s = drive(s, give('p1', [g.id], 'guard'));
    expect(me(s, 0).hand.map((c) => c.id)).toContain(g.id);
  });
});

// ------------------------------------------------------------------ Wei
describe('โจโฉ', () => {
  it('วีรบุรุษยุคทมิฬ: draws 1 for each life lost', () => {
    let s = table(['zhangfei', 'caocao', 'zhaoyun', 'guojia']);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 1).hand).toHaveLength(1);
  });

  it('ราชโองการ: draws 1 when another Wei general deals damage, once a turn', () => {
    let s = table(['zhangliao', 'zhangfei', 'caocao', 'zhugeliang']);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 2).hand).toHaveLength(1);
  });

  it('รวบรวมคนเก่ง (ruler): takes one card from someone who died', () => {
    let s = table(['caocao', 'zhangfei', 'zhangliao', 'guojia'], ['ruler', 'rebel', 'loyal', 'spy']);
    const keep = card('elixir');
    me(s, 1).hand = [keep];
    me(s, 1).hp = 1;
    s.current = 2;
    s = strike(s, 2, 1);
    s = drive(s, (st) => (st.prompt?.player === 'p0' && st.prompt.kind === 'cards' ? { type: 'respond', cardIds: [keep.id] } : undefined));
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 0).hand.map((c) => c.id)).toContain(keep.id);
  });
});

describe('สุมาอี้', () => {
  it('วางแผนระยะยาว and ล่อเข้ากับดัก: a plan cancels a strike', () => {
    let s = table(['simayi', 'caocao', 'zhangliao', 'guojia']);
    const plan = card('feast');
    me(s, 0).hand = [plan];
    s = applyAction(s, 'p0', { type: 'endPlay' });
    s = drive(s, give('p0', [plan.id], 'cards'));
    expect(me(s, 0).plans.map((c) => c.id)).toEqual([plan.id]);
    // now attacked: throw the plan to cancel
    s.prompt = null;
    s.stack = [];
    s.current = 1;
    s = strike(s, 1, 0);
    s = drive(s, give('p0', [plan.id], 'cards'));
    expect(me(s, 0).hp).toBe(3);
    expect(me(s, 0).plans).toHaveLength(0);
  });
});

describe('แฮหัวตุ้น', () => {
  it('เลือดเนื้อพ่อแม่: strikes back after being hit', () => {
    let s = table(['caocao', 'xiahoudun', 'zhangliao', 'guojia']);
    const back = card('strike');
    me(s, 1).hand = [back];
    s = strike(s, 0, 1);
    s = drive(s, give('p1', [back.id], 'cards'));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 0).hp).toBe(3);
  });

  it('ทัพหน้าวุย: strikes whoever hurt the ruler', () => {
    let s = table(['zhangfei', 'caocao', 'xiahoudun', 'guojia'], ['rebel', 'ruler', 'loyal', 'spy']);
    me(s, 1).hp = me(s, 1).maxHp = 5;
    const back = card('strike');
    me(s, 2).hand = [back];
    s = strike(s, 0, 1);
    s = drive(s, give('p2', [back.id], 'cards'));
    expect(me(s, 0).hp).toBe(3);
    expect(me(s, 2).roundUsed).toContain('vanguard');
  });
});

describe('เตียวเลี้ยว', () => {
  it('บุกหับป๋า: a guard used as a strike', () => {
    let s = table(['zhangliao', 'caocao', 'zhangfei', 'guojia']);
    const g = card('guard');
    me(s, 0).hand = [g];
    s = applyAction(s, 'p0', { type: 'skill', key: 'hefei', cardIds: [g.id], target: 'p1' });
    s = drive(s);
    expect(me(s, 1).hp).toBe(3);
  });

  it('ถอยทัพรวดเร็ว: at 2 life or less, one step further away', () => {
    const s = table(['caocao', 'zhangliao', 'zhangfei', 'guojia']);
    expect(distance(s.players, 'p0', 'p1')).toBe(1);
    me(s, 1).hp = 2;
    expect(distance(s.players, 'p0', 'p1')).toBe(2);
  });
});

describe('กุยแก', () => {
  it('เสนาธิการ: a tactic draws 1, once a turn', () => {
    let s = table(['guojia', 'caocao', 'zhangfei', 'zhangliao']);
    const a = card('supply');
    const b = card('supply');
    me(s, 0).hand = [a, b];
    s = applyAction(s, 'p0', { type: 'play', cardId: a.id });
    s = drive(s);
    expect(me(s, 0).hand).toHaveLength(1 + 1 + 2); // b, strategist, supply
    s = applyAction(s, 'p0', { type: 'play', cardId: b.id });
    s = drive(s);
    expect(me(s, 0).hand).toHaveLength(3 + 2);
  });

  it('รู้ทันกลศึก: hurt by a tactic, draws 1', () => {
    let s = table(['caocao', 'guojia', 'zhangfei', 'zhangliao']);
    const d = card('duel');
    me(s, 0).hand = [d];
    s = applyAction(s, 'p0', { type: 'play', cardId: d.id, target: 'p1' });
    s = drive(s);
    expect(me(s, 1).hp).toBe(2);
    expect(me(s, 1).hand).toHaveLength(1);
  });
});

// ------------------------------------------------------------------ Wu
describe('ซุนกวน', () => {
  it('ลงทุนคน: gives a card, draws 2 at his next turn if the other is alive', () => {
    let s = table(['sunquan', 'caocao', 'zhangfei', 'zhangliao']);
    const c = card('feast');
    me(s, 0).hand = [c];
    s = applyAction(s, 'p0', { type: 'skill', key: 'invest', cardIds: [c.id], target: 'p1' });
    expect(me(s, 1).hand.map((x) => x.id)).toContain(c.id);
    s = nextTurnOf(s, 0);
    expect(me(s, 0).hand).toHaveLength(2 + 2);
  });

  it('ร่วมใจกังตั๋ง: when another Wu general is hurt, give him a card and draw 1', () => {
    let s = table(['caocao', 'zhouyu', 'sunquan', 'zhangliao']);
    const c = card('feast');
    me(s, 2).hand = [c];
    s = strike(s, 0, 1);
    s = drive(s, give('p2', [c.id], 'cards'));
    expect(me(s, 1).hand.map((x) => x.id)).toContain(c.id);
    expect(me(s, 2).hand).toHaveLength(1);
  });
});

describe('จิวยี่', () => {
  it('ไฟผาแดง: a ♦ card used as sabotage', () => {
    let s = table(['zhouyu', 'caocao', 'zhangfei', 'zhangliao']);
    const dia = card('strike', 'diamond');
    me(s, 0).hand = [dia];
    me(s, 1).hand = [card('feast')];
    s = applyAction(s, 'p0', { type: 'skill', key: 'redCliff', cardIds: [dia.id], target: 'p1' });
    s = drive(s);
    expect(me(s, 1).hand).toHaveLength(0);
  });

  it('แสร้งพ่าย: the chosen player strikes the attacker or gives Zhou Yu a card', () => {
    let s = table(['caocao', 'zhouyu', 'zhangfei', 'zhangliao']);
    me(s, 1).hp = me(s, 1).maxHp = 3;
    const st = card('strike');
    me(s, 2).hand = [st];
    s = strike(s, 0, 1);
    s = drive(s, any(choose('p1', 'p2', 'แสร้งพ่าย'), give('p2', [st.id], 'cards')));
    expect(me(s, 0).hp).toBe(3); // struck by Zhang Fei
    // or gives a card instead
    s = table(['caocao', 'zhouyu', 'zhangfei', 'zhangliao']);
    const c = card('feast');
    me(s, 2).hand = [c];
    s = strike(s, 0, 1);
    s = drive(s, choose('p1', 'p2', 'แสร้งพ่าย'));
    expect(me(s, 1).hand.map((x) => x.id)).toContain(c.id);
  });
});

describe('ซุนซ่างเซียง', () => {
  it('คันธนูพยัคฆ์: with a weapon, a damaging strike strips the target', () => {
    let s = table(['sunshangxiang', 'caocao', 'zhangfei', 'zhangliao']);
    me(s, 0).equip.weapon = card('greatBow');
    me(s, 1).equip.armor = card('rattan');
    s = strike(s, 0, 1);
    s = drive(s, (st) => (st.prompt?.player === 'p0' && st.prompt.reason?.includes('คันธนูพยัคฆ์') ? { type: 'choose', id: st.prompt.options!.find((o) => o.id !== 'hand')!.id } : undefined));
    expect(me(s, 1).equip.armor).toBeUndefined();
  });

  it('หนีกลับกังตั๋ง: once a game, drops all gear and lives on at 1', () => {
    let s = table(['caocao', 'sunshangxiang', 'zhangfei', 'zhangliao']);
    me(s, 1).hp = 1;
    me(s, 1).equip.armor = card('ironShield');
    s = strike(s, 0, 1);
    s = drive(s, choose('p1', 'yes', 'หนีกลับกังตั๋ง'));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 1).equip.armor).toBeUndefined();
  });
});

describe('กำเหลง', () => {
  it('ร้อยม้าบุกค่าย + ฉลองชัย: a strike as a raid; a stolen strike may strike at once', () => {
    let s = table(['ganning', 'caocao', 'zhangfei', 'zhangliao']);
    const st = card('strike');
    const loot = card('strike', 'club');
    me(s, 0).hand = [st];
    me(s, 1).hand = [loot];
    s = applyAction(s, 'p0', { type: 'skill', key: 'raid100', cardIds: [st.id], target: 'p1' });
    s = drive(s, choose('p0', 'p1', 'ฉลองชัย'));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 0).strikesUsed).toBe(0); // not counted
  });
});

describe('ลกซุน', () => {
  it('ใจเย็นดุจน้ำ: ends a turn without striking, draws 1', () => {
    let s = table(['luxun', 'caocao', 'zhangfei', 'zhangliao']);
    s = applyAction(s, 'p0', { type: 'endPlay' });
    expect(me(s, 0).hand).toHaveLength(1);
  });

  it('เผาค่ายเจ็ดร้อยลี้: everyone with gear throws one piece, once a game', () => {
    let s = table(['luxun', 'caocao', 'zhangfei', 'zhangliao']);
    me(s, 1).equip.weapon = card('ironSword');
    me(s, 1).equip.armor = card('rattan');
    me(s, 3).equip.horsePlus = card('warHorse');
    s = applyAction(s, 'p0', { type: 'skill', key: 'burnCamps', cardIds: [] });
    s = drive(s);
    expect(Object.keys(me(s, 1).equip)).toHaveLength(1);
    expect(Object.keys(me(s, 3).equip)).toHaveLength(0);
    expect(() => applyAction(s, 'p0', { type: 'skill', key: 'burnCamps', cardIds: [] })).toThrow();
  });
});

// ------------------------------------------------------------------ Qun
describe('เตียวเสี้ยน', () => {
  it('สายลับในวัง: looks at a hand and takes a ♥', () => {
    let s = table(['diaochan', 'caocao', 'zhangfei', 'zhangliao']);
    const h = card('feast', 'heart');
    me(s, 1).hand = [card('strike'), h];
    s = applyAction(s, 'p0', { type: 'skill', key: 'palaceSpy', cardIds: [], target: 'p1' });
    s = drive(s, give('p0', [h.id], 'cards'));
    expect(me(s, 0).hand.map((c) => c.id)).toEqual([h.id]);
  });

  it('เสน่ห์ยวนใจ: a ♥ judgment cancels the strike and she keeps the strike card', () => {
    let s = table(['caocao', 'diaochan', 'zhangfei', 'zhangliao']);
    stack(s, card('guard', 'heart'));
    const st = card('strike');
    s = strike(s, 0, 1, st);
    s = drive(s);
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 1).hand.map((c) => c.id)).toContain(st.id);
  });
});

describe('ตั๋งโต๊ะ', () => {
  it('ของกำนัลแด่นารี: give a woman a card, draw 2, no strikes on women this turn', () => {
    let s = table(['dongzhuo', 'diaochan', 'zhangfei', 'zhangliao']);
    const c = card('feast');
    me(s, 0).hand = [c];
    s = applyAction(s, 'p0', { type: 'skill', key: 'gift', cardIds: [c.id], target: 'p1' });
    expect(me(s, 0).hand).toHaveLength(2);
    const st = card('strike');
    me(s, 0).hand.push(st);
    expect(() => applyAction(s, 'p0', { type: 'play', cardId: st.id, target: 'p1' })).toThrow();
  });

  it('ไม่ยอมตายง่าย: once a game, back to 2', () => {
    let s = table(['caocao', 'dongzhuo', 'zhangfei', 'zhangliao']);
    me(s, 1).hp = 1;
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 1).hp).toBe(2);
    expect(me(s, 1).gameUsed).toContain('undying');
  });

  it('คลังเหมยอู๋: damage earns gold; an instant tactic costs gold (or life)', () => {
    let s = table(['dongzhuo', 'caocao', 'zhangfei', 'zhangliao']);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 0).gold).toBe(1);
    // a new turn, then a tactic paid with gold
    s = nextTurnOf(s, 0);
    const sup = card('supply');
    me(s, 0).hand = [sup];
    s = applyAction(s, 'p0', { type: 'play', cardId: sup.id });
    s = drive(s, choose('p0', 'gold'));
    expect(me(s, 0).gold).toBe(0);
    expect(me(s, 0).hp).toBe(8);
  });

  it('ส่วยราชสำนัก (ruler): whoever hurts him hands over a card', () => {
    let s = table(['dongzhuo', 'caocao', 'zhangfei', 'zhangliao'], ['ruler', 'rebel', 'loyal', 'spy']);
    s.current = 1;
    const c = card('feast');
    me(s, 1).hand = [c];
    s = strike(s, 1, 0);
    s = drive(s);
    expect(me(s, 0).hand.map((x) => x.id)).toContain(c.id);
  });
});

describe('อ้วนเสี้ยว', () => {
  it('เกณฑ์ทหาร: throw a piece of gear (worn or in hand), draw 2', () => {
    let s = table(['yuanshao', 'caocao', 'zhangfei', 'zhangliao']);
    const w = card('ironSword');
    me(s, 0).equip.weapon = w;
    s = applyAction(s, 'p0', { type: 'skill', key: 'conscript', cardIds: [w.id] });
    expect(me(s, 0).equip.weapon).toBeUndefined();
    expect(me(s, 0).hand).toHaveLength(2);
  });

  it('ผู้นำพันธมิตร: at turn start he and another Qun general draw 1 each', () => {
    let s = table(['caocao', 'yuanshao', 'lubu', 'zhangliao']);
    s = nextTurnOf(s, 1, choose('p1', 'p2'));
    expect(me(s, 2).hand).toHaveLength(1);
    expect(me(s, 1).hand).toHaveLength(1 + 2);
  });

  it('คนแห่มาสวามิภักดิ์ (ruler): a rebel dies, he heals 1 and draws 1', () => {
    let s = table(['yuanshao', 'caocao', 'zhangfei', 'zhangliao'], ['ruler', 'rebel', 'loyal', 'spy']);
    me(s, 0).hp = 3;
    me(s, 1).hp = 1;
    s.current = 2;
    s = strike(s, 2, 1);
    s = drive(s);
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 0).hp).toBe(4);
    expect(me(s, 0).hand).toHaveLength(1);
  });
});

describe('ฮัวโต๋', () => {
  it('หมอเทวดา: heals another hurt player at his turn start', () => {
    let s = table(['caocao', 'huatuo', 'zhangfei', 'zhangliao']);
    me(s, 2).hp = 2;
    s = nextTurnOf(s, 1, choose('p1', 'p2'));
    expect(me(s, 2).hp).toBe(3);
  });

  it('ตำรับห้าสัตว์: a red card heals him, and saves a dying player', () => {
    let s = table(['huatuo', 'caocao', 'zhangfei', 'zhangliao']);
    me(s, 0).hp = 2;
    const r = card('strike', 'heart');
    me(s, 0).hand = [r];
    s = applyAction(s, 'p0', { type: 'skill', key: 'fiveBeasts', cardIds: [r.id] });
    expect(me(s, 0).hp).toBe(3);
    // saving someone else
    s = table(['caocao', 'zhangfei', 'huatuo', 'zhangliao']);
    me(s, 1).hp = 1;
    const d = card('guard', 'diamond');
    me(s, 2).hand = [d];
    s = strike(s, 0, 1);
    s = drive(s, give('p2', [d.id], 'elixir'));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
  });
});

describe('เกราะหนังแรด', () => {
  const setup = (kind: string, suit: Card['suit']) => {
    let s = table(['caocao', 'zhangfei', 'zhaoyun', 'guojia']);
    me(s, 1).equip.armor = card('rhinoArmor');
    const c = card(kind);
    me(s, 0).hand = [c];
    stack(s, card('strike', suit));
    const from = s.fxN ?? 0;
    s = applyAction(s, 'p0', { type: 'play', cardId: c.id, target: kind === 'strike' ? 'p1' : undefined });
    const asked: string[] = [];
    s = drive(s, (st) => {
      if (st.prompt?.kind === 'guard') asked.push(...(st.prompt.group ?? [st.prompt.player]));
      return undefined;
    });
    const shown = (s.fx ?? []).filter((f) => f.n > from && f.to === 'p1' && (f.kind === 'judge' || f.gear === 'rhinoArmor')).map((f) => f.kind);
    return { hp: me(s, 1).hp, shown, asked };
  };

  it('against a strike it judges: red blocks, black leaves the guard to its wearer', () => {
    expect(setup('strike', 'heart')).toMatchObject({ hp: 4, shown: ['judge', 'guard'], asked: [] });
    expect(setup('strike', 'club')).toMatchObject({ hp: 3, shown: ['judge', 'gear'], asked: ['p1'] });
  });

  it('does nothing against a volley or a barbarian raid: no judgment, nothing shown, asked like everyone else', () => {
    for (const suit of ['heart', 'club'] as const) {
      const v = setup('volley', suit);
      expect(v).toMatchObject({ hp: 3, shown: [] });
      expect(v.asked).toContain('p1');
      expect(setup('barbarian', suit)).toMatchObject({ hp: 3, shown: [] });
    }
  });
});

// ================================================================== expansion 1
const canStrike = (s: GameState, from: number, to: number) => targetsFor(seatsOf(s), `p${from}`, 'strike').includes(`p${to}`);
const useSkill = (s: GameState, who: number, key: string, cardIds: number[] = [], target?: number) =>
  applyAction(s, `p${who}`, { type: 'skill', key, cardIds, target: target === undefined ? undefined : `p${target}` });

describe('เคาทู', () => {
  it('ถอดเกราะสู้ม้าเฉียว + พยัคฆ์คลั่ง: spare gear makes the next strike +1, and a hit without armor draws 1', () => {
    let s = table(['xuchu', 'zhangliao', 'guojia', 'luxun']);
    const gear = card('ironSword');
    me(s, 0).hand = [gear];
    s = useSkill(s, 0, 'stripArmor', [gear.id]);
    expect(me(s, 0).bonusDmg).toBe(1);
    expect(activeSkills(me(s, 0)).some((x) => x.key === 'stripArmor')).toBe(false); // once a turn
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(2);
    expect(me(s, 0).hand).toHaveLength(1); // พยัคฆ์คลั่ง
  });

  it('only worn armor counts, not other worn gear', () => {
    const s = table(['xuchu', 'zhangliao', 'guojia', 'luxun']);
    const w = card('ironSword');
    me(s, 0).equip.weapon = w;
    expect(() => useSkill(s, 0, 'stripArmor', [w.id])).toThrow();
  });
});

describe('ซุนฮก', () => {
  it('ล่อเสือกลืนหมาป่า: the first player strikes the second, or loses a card to Xun Yu', () => {
    let s = table(['xunyu', 'zhangliao', 'guojia', 'luxun']);
    const st = card('strike');
    me(s, 1).hand = [st];
    s = useSkill(s, 0, 'tigerWolf', [], 1);
    s = drive(s, any(choose('p0', 'p2'), give('p1', [st.id], 'cards')));
    expect(me(s, 2).hp).toBe(2);
    s = table(['xunyu', 'zhangliao', 'guojia', 'luxun']);
    me(s, 1).hand = [card('feast')];
    s = drive(useSkill(s, 0, 'tigerWolf', [], 1), choose('p0', 'p2'));
    expect(me(s, 1).hand).toHaveLength(0);
    expect(me(s, 0).hand).toHaveLength(1);
  });

  it('แนะนำคนเก่ง: losing HP lets someone draw 2', () => {
    let s = table(['zhangliao', 'xunyu', 'guojia', 'luxun']);
    s = drive(strike(s, 0, 1), choose('p1', 'p3', 'แนะนำคนเก่ง'));
    expect(me(s, 3).hand).toHaveLength(2);
  });
});

describe('ม้าเฉียว', () => {
  it('ทหารม้าซีเหลียง: +1 range, and war horses do not keep anyone out', () => {
    const s = table(['machao', 'zhangliao', 'guojia', 'luxun']);
    expect(canStrike(s, 0, 2)).toBe(true);
    me(s, 1).equip.horsePlus = card('warHorse');
    expect(distance(seatsOf(s), 'p0', 'p1')).toBe(1);
  });

  it('แค้นบิดา: the first strike on a Wei general each turn deals +1', () => {
    let s = table(['machao', 'zhangliao', 'guojia', 'luxun']);
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(2);
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(1);
  });
});

describe('ฮองตง', () => {
  it('ศรเขาเตงกุนสัน: the first strike of the turn at distance 2+ deals +1', () => {
    let s = table(['huangzhong', 'zhangliao', 'guojia', 'luxun']);
    me(s, 0).equip.weapon = card('longSpear');
    s = drive(strike(s, 0, 2));
    expect(me(s, 2).hp).toBe(1);
    s = drive(strike(s, 0, 2));
    expect(me(s, 2).alive).toBe(false); // second strike: normal damage (1 → 0)
  });

  it('แก่แต่ไม่ยอมแก่: at 2 HP or less, draws one more', () => {
    let s = table(['guojia', 'huangzhong', 'zhangliao', 'luxun']);
    me(s, 1).hp = 2;
    s = nextTurnOf(s, 1);
    expect(me(s, 1).hand).toHaveLength(3);
  });
});

describe('อุยเอี๋ยน', () => {
  it('แผนหุบเขาจูกก: pay 1 HP, the next strike goes anywhere and deals +1', () => {
    let s = table(['weiyan', 'zhangliao', 'guojia', 'luxun']);
    expect(canStrike(s, 0, 2)).toBe(false);
    s = useSkill(s, 0, 'ziwuValley');
    expect(me(s, 0).hp).toBe(3);
    expect(canStrike(s, 0, 2)).toBe(true);
    s = drive(strike(s, 0, 2));
    expect(me(s, 2).hp).toBe(1);
    expect(canStrike(s, 0, 2)).toBe(false);
  });

  it('กระดูกกบฏ: while strictly the lowest on HP, one guard is not enough', () => {
    let s = table(['weiyan', 'zhangliao', 'guojia', 'luxun']);
    me(s, 0).hp = 1;
    const g = card('guard');
    me(s, 1).hand = [g];
    s = drive(strike(s, 0, 1), any(give('p1', [g.id], 'guard')));
    expect(me(s, 1).hp).toBe(3);
  });
});

describe('นางจกหยง', () => {
  it('มีดบินเทพไฟ: a ♦ card is a strike at any distance', () => {
    let s = table(['zhurong', 'zhangliao', 'guojia', 'luxun']);
    const d = card('feast', 'diamond');
    me(s, 0).hand = [d];
    s = drive(useSkill(s, 0, 'flyingKnives', [d.id], 2));
    expect(me(s, 2).hp).toBe(2);
    expect(me(s, 0).strikesUsed).toBe(1);
  });

  it('ทัพช้างหมานอ๋อง: barbarians pass her by, and she draws 1', () => {
    let s = table(['zhurong', 'zhangliao', 'guojia', 'luxun']);
    s.current = 1;
    const b = card('barbarian');
    me(s, 1).hand = [b];
    s = drive(applyAction(s, 'p1', { type: 'play', cardId: b.id }));
    expect(me(s, 0).hp).toBe(3);
    expect(me(s, 0).hand).toHaveLength(1);
    expect(me(s, 2).hp).toBe(2);
  });
});

describe('อุยกาย', () => {
  it('แผนทุกข์กาย: pay 1 HP, draw 1, and the chosen player hands over a card', () => {
    let s = table(['huanggai', 'zhangliao', 'guojia', 'luxun']);
    me(s, 1).hand = [card('feast')];
    s = drive(useSkill(s, 0, 'bitterFlesh', [], 1));
    expect(me(s, 0).hp).toBe(3);
    expect(me(s, 0).hand).toHaveLength(2);
    expect(me(s, 1).hand).toHaveLength(0);
  });
});

describe('ไต้เกี้ยว', () => {
  it('ชงชาคลายทุกข์: a ♥ card heals a male general', () => {
    let s = table(['daqiao', 'zhangliao', 'diaochan', 'luxun']);
    me(s, 1).hp = 2;
    const h = card('feast', 'heart');
    me(s, 0).hand = [h];
    s = useSkill(s, 0, 'teaComfort', [h.id], 1);
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 1).hand).toHaveLength(1);
    const s2 = table(['daqiao', 'zhangliao', 'diaochan', 'luxun']);
    const h2 = card('feast', 'heart');
    me(s2, 0).hand = [h2];
    expect(() => useSkill(s2, 0, 'teaComfort', [h2.id], 2)).toThrow();
  });

  it('สะพานต้นหลิว: once a round, a red card guards against a strike from outside Wu', () => {
    let s = table(['zhangliao', 'daqiao', 'guojia', 'luxun']);
    const red = card('feast', 'diamond');
    me(s, 1).hand = [red];
    s = strike(s, 0, 1);
    expect(s.prompt?.guardAlso).toBe('red');
    s = drive(s, give('p1', [red.id], 'guard'));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 1).roundUsed).toContain('willowBridge');
    s = strike(s, 0, 1);
    expect(s.prompt?.guardAlso).toBeFalsy();
    s = table(['luxun', 'daqiao', 'guojia', 'zhangliao']);
    s = strike(s, 0, 1);
    expect(s.prompt?.guardAlso).toBeFalsy(); // a Wu attacker
  });
});

describe('จิวท่าย', () => {

  it('can still be saved with an elixir while dying', () => {
    let s = table(['zhangliao', 'zhoutai', 'guojia', 'luxun']);
    me(s, 1).hp = 1;
    const e = card('elixir');
    me(s, 1).hand = [e];
    s = drive(strike(s, 0, 1), give('p1', [e.id], 'elixir'));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
  });
});

describe('ฮัวหยง', () => {
  it('ขุนพลด่านกิสุยก๋วน: draws 1 for each hit dealt', () => {
    let s = table(['huaxiong', 'zhangliao', 'guojia', 'luxun']);
    s = drive(strike(s, 0, 1));
    expect(me(s, 0).hand).toHaveLength(1);
  });

});

describe('เตียวก๊ก', () => {
  it('ไท่ผิงเต้า: throw a ♠, judge, and a ♠ hurts the target', () => {
    let s = table(['zhangjiao', 'zhangliao', 'guojia', 'luxun']);
    const sp = card('feast', 'spade');
    me(s, 0).hand = [sp];
    stack(s, card('guard', 'spade'));
    s = drive(useSkill(s, 0, 'taiping', [sp.id], 2));
    expect(me(s, 2).hp).toBe(2);
    s = table(['zhangjiao', 'zhangliao', 'guojia', 'luxun']);
    const sp2 = card('feast', 'spade');
    me(s, 0).hand = [sp2];
    stack(s, card('guard', 'heart'));
    s = drive(useSkill(s, 0, 'taiping', [sp2.id], 2));
    expect(me(s, 2).hp).toBe(3);
  });

  it('ฟ้าเขียวสิ้นแล้ว: lightning moves on without a judgment', () => {
    let s = table(['luxun', 'zhangjiao', 'guojia', 'zhangliao']);
    me(s, 1).delayed = [card('lightning')];
    stack(s, card('guard', 'spade'));
    s = nextTurnOf(s, 1);
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 2).delayed.map((c) => c.def)).toEqual(['lightning']);
  });
});

// ================================================================== expansion 2
describe('เจินจี', () => {
  it('ระบำริมน้ำ: outside her turn a ♣ card guards', () => {
    let s = table(['zhangliao', 'zhenji', 'guojia', 'luxun']);
    const club = card('feast', 'club');
    me(s, 1).hand = [club];
    expect(s.current).toBe(0);
    s = drive(strike(s, 0, 1), give('p1', [club.id], 'guard'));
    expect(me(s, 1).hp).toBe(3);
  });

  it('เทพีลั่วสุ่ย: a black judgment card of hers goes to her hand', () => {
    let s = table(['zhangliao', 'zhenji', 'guojia', 'luxun']);
    const bolt = card('lightning', 'spade');
    me(s, 1).delayed = [bolt];
    const club = card('supply', 'club'); // not ♠: the lightning moves on
    stack(s, club);
    s = nextTurnOf(s, 1);
    expect(me(s, 1).hand.map((c) => c.id)).toContain(club.id);
    expect(me(s, 1).hp).toBe(3);
  });
});

describe('ซิหลง', () => {
  it('ตีฝ่าวงล้อมฟ่านเฉิง: ♣ raids someone two steps away, once a turn', () => {
    let s = table(['xuhuang', 'zhangliao', 'guojia', 'luxun']);
    const club = card('guard', 'club');
    me(s, 0).hand = [club];
    me(s, 2).hand = [card('elixir')];
    s = drive(useSkill(s, 0, 'breakSiege', [club.id], 2));
    expect(me(s, 0).hand.map((c) => c.def)).toEqual(['elixir']);
    expect(activeSkills(me(s, 0)).some((x) => x.key === 'breakSiege')).toBe(false);
  });
});

describe('เตงงาย', () => {
  it('ลอบข้ามอิมเป๋ง: throw the horse, the next strike ignores range', () => {
    let s = table(['dengai', 'zhangliao', 'guojia', 'luxun', 'zhouyu', 'simayi']);
    me(s, 0).equip.horsePlus = card('warHorse');
    expect(canStrike(s, 0, 3)).toBe(false);
    s = drive(useSkill(s, 0, 'yinping'), choose('p0', 'horse'));
    expect(me(s, 0).equip.horsePlus).toBeUndefined();
    expect(canStrike(s, 0, 3)).toBe(true);
  });

  it('ทหารทำนา: ending the turn with at most one card draws one', () => {
    let s = table(['dengai', 'zhangliao', 'guojia', 'luxun']);
    s = nextTurnOf(s, 1);
    expect(me(s, 0).hand).toHaveLength(1);
  });
});

describe('โจผี', () => {
  it('กลอนเจ็ดก้าว: no card of that type → Cao Pi takes one from the hand', () => {
    let s = table(['caopi', 'zhangliao', 'guojia', 'luxun']);
    const pay = card('feast');
    const hers = card('strike');
    me(s, 0).hand = [pay];
    me(s, 1).hand = [hers];
    s = drive(useSkill(s, 0, 'sevenSteps', [pay.id], 1), choose('p0', 'tactic'));
    expect(me(s, 0).hand.map((c) => c.id)).toEqual([hers.id]);
    expect(me(s, 1).hand).toHaveLength(0);
  });

  it('ผู้สืบบัลลังก์: a fallen Wei general’s hand goes to him; สถาปนาราชวงศ์เว่ย: +2 hand limit as ruler', () => {
    let s = table(['caopi', 'guojia', 'zhangliao', 'luxun'], ['rebel', 'loyal', 'ruler', 'spy']);
    me(s, 1).hp = 1;
    me(s, 1).hand = [card('feast'), card('supply')];
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 0).hand.map((c) => c.def).sort()).toEqual(['feast', 'supply']);
    const r = table(['caopi', 'zhangliao', 'guojia', 'luxun'], ['ruler', 'loyal', 'rebel', 'spy']);
    expect(handLimit(me(r, 0), r.players)).toBe(me(r, 0).hp + 2);
  });
});

describe('กำฮูหยิน', () => {
  it('ห่วงใยราชบุตร: give two cards, heal one', () => {
    let s = table(['ladygan', 'zhangliao', 'guojia', 'luxun']);
    me(s, 0).hp = 2;
    const two = [card('feast'), card('supply')];
    me(s, 0).hand = [...two];
    s = useSkill(s, 0, 'careForHeir', two.map((c) => c.id), 1);
    expect(me(s, 0).hp).toBe(3);
    expect(me(s, 1).hand).toHaveLength(2);
  });

});

describe('อองเป๋ง', () => {
  it('เตือนแล้วไม่ฟัง: another player losing HP to a tactic draws one, once a turn', () => {
    let s = table(['zhangliao', 'guojia', 'luxun', 'wangping']);
    for (const t of [1, 2]) {
      const d = card('duel');
      me(s, 0).hand.push(d);
      s = drive(applyAction(s, 'p0', { type: 'play', cardId: d.id, target: `p${t === 2 ? 3 : 1}` }));
    }
    expect(me(s, 3).hand).toHaveLength(1);
  });
});

describe('โลซก', () => {
  it('ร่วมเป็นพันธมิตร + ทูตสันติ', () => {
    let s = table(['lusu', 'zhangliao', 'guojia', 'luxun']);
    const h = card('guard', 'heart');
    me(s, 0).hand = [h];
    s = drive(useSkill(s, 0, 'joinAlliance', [h.id], 1));
    expect(me(s, 0).hand).toHaveLength(1);
    expect(me(s, 1).hand).toHaveLength(1);
    let t = table(['zhangliao', 'lusu', 'guojia', 'luxun']);
    const a = card('alliance');
    me(t, 0).hand = [a];
    t = drive(applyAction(t, 'p0', { type: 'play', cardId: a.id, target: 'p1' }));
    expect(me(t, 1).hand).toHaveLength(2);
  });
});

describe('ซุนเกี๋ยน', () => {
  it('ผ้าโพกหัวแดง: once a round, worn gear stands in for a guard', () => {
    let s = table(['zhangliao', 'sunjian', 'guojia', 'luxun']);
    const horse = card('swiftHorse');
    me(s, 1).equip.horseMinus = horse;
    s = drive(strike(s, 0, 1), give('p1', [horse.id], 'cards'));
    expect(me(s, 1).hp).toBe(4);
    expect(me(s, 1).equip.horseMinus).toBeUndefined();
    me(s, 1).equip.armor = card('rattan');
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(3);
  });

  it('ตราหยกแผ่นดิน: with another Wu alive, a ♦ judgment draws two', () => {
    let s = table(['sunjian', 'zhangliao', 'luxun', 'guojia']);
    stack(s, card('supply', 'diamond'));
    s = nextTurnOf(s, 0);
    expect(me(s, 0).hand).toHaveLength(4);
  });

  it('พยัคฆ์กังตั๋ง: a Wu general who saves the ruler draws one', () => {
    let s = table(['sunjian', 'zhangliao', 'lvmeng', 'guojia'], ['ruler', 'rebel', 'loyal', 'spy']);
    me(s, 0).hp = 1;
    const peach = card('elixir');
    me(s, 2).hand = [peach];
    s.current = 1;
    s = drive(strike(s, 1, 0), give('p2', [peach.id], 'elixir'));
    expect(me(s, 0).alive).toBe(true);
    expect(me(s, 2).hand).toHaveLength(1);
  });
});

describe('ไทสูจู้', () => {
  it('ท้าดวลที่เสินถิง + วีรชนกตัญญู: a strike becomes a duel; winning draws two', () => {
    let s = table(['taishici', 'zhangliao', 'guojia', 'luxun']);
    const st = card('strike');
    me(s, 0).hand = [st];
    s = drive(useSkill(s, 0, 'shentingDuel', [st.id], 1));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 0).hand).toHaveLength(2);
  });
});

describe('ซุนเซ็ก', () => {
  it('ฉลามน้อยกังตั๋ง: draws one when dueled', () => {
    let s = table(['zhangliao', 'sunce', 'guojia', 'luxun']);
    const d = card('duel');
    me(s, 0).hand = [d];
    const top = card('feast');
    stack(s, top);
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: d.id, target: 'p1' }));
    expect(me(s, 1).hand.map((c) => c.id)).toEqual([top.id]);
    expect(me(s, 1).hp).toBe(3);
  });

  it('สืบทอดบิดา + วางรากฐานกังตั๋ง', () => {
    let s = table(['sunce', 'zhangliao', 'luxun', 'guojia'], ['ruler', 'rebel', 'loyal', 'spy']);
    me(s, 0).hp = 2;
    s = nextTurnOf(s, 0);
    expect(me(s, 0).hand).toHaveLength(2 + 3); // 2 from สืบทอดบิดา, 3 in his first draw phase
    s = nextTurnOf(s, 2);
    expect(me(s, 2).hand).toHaveLength(3); // Wu loyal's first draw phase
  });
});

describe('กองซุนจ้าน', () => {
  it('ทหารม้าขาว: any horse works both ways', () => {
    const s = table(['gongsunzan', 'zhangliao', 'guojia', 'luxun']);
    me(s, 0).equip.horseMinus = card('swiftHorse');
    expect(distance(s.players, 'p1', 'p0')).toBe(2);
    delete me(s, 0).equip.horseMinus;
    me(s, 0).equip.horsePlus = card('warHorse');
    expect(distance(s.players, 'p0', 'p2')).toBe(1);
  });

});

describe('บังเต๊ก', () => {

  it('ไม่ยอมก้มหัว: one more strike at 2 HP or less', () => {
    const s = table(['pangde', 'zhangliao', 'guojia', 'luxun']);
    expect(strikeLimit(me(s, 0))).toBe(1);
    me(s, 0).hp = 2;
    expect(strikeLimit(me(s, 0))).toBe(2);
  });
});

// ================================================================== expansion 3

describe('เฮ็กเจียว', () => {
  it('ป้อมตันฉาง: a strike from two away needs one more card', () => {
    let s = table(['zhangliao', 'luxun', 'haozhao', 'caocao', 'guojia', 'simayi']);
    me(s, 0).equip.weapon = card('ironSword');
    me(s, 0).hand = [card('feast')];
    s = drive(strike(s, 0, 2));
    expect(me(s, 2).hp).toBe(4);
    const pay = card('supply');
    me(s, 0).hand = [pay];
    s = drive(strike(s, 0, 2), give('p0', [pay.id], 'cards'));
    expect(me(s, 2).hp).toBe(3);
  });
});

describe('เตงฮอง', () => {
  it('ดาบสั้นฝ่าหิมะ: without a weapon, a hit draws one', () => {
    let s = table(['dingfeng', 'zhangliao', 'luxun', 'caocao']);
    s = drive(strike(s, 0, 1));
    expect(me(s, 0).hand).toHaveLength(1);
  });
});

describe('ซุนเหลียง', () => {
  it('สืบคดีขี้หนู: a tactic in the hand is thrown; ราชันเยาว์ draws one more when lowest', () => {
    let s = table(['sunliang', 'zhangliao', 'luxun', 'caocao']);
    const tac = card('duel');
    me(s, 1).hand = [card('strike'), tac];
    s = drive(useSkill(s, 0, 'ratCase', [], 1), give('p0', [tac.id], 'cards'));
    expect(me(s, 1).hand.map((c) => c.def)).toEqual(['strike']);
    let t = table(['sunliang', 'zhangliao', 'luxun', 'caocao']);
    t = nextTurnOf(t, 0);
    expect(me(t, 0).hand).toHaveLength(3); // 3 HP, the lowest on the table
  });
});

describe('ลกข้อง', () => {
  it('มิตรในศัตรู: an elixir between him and someone else → both draw', () => {
    let s = table(['lukang', 'zhangliao', 'luxun', 'caocao']);
    me(s, 0).hp = 3;
    s.current = 1;
    const e = card('elixir');
    me(s, 1).hand = [e];
    s = applyAction(s, 'p1', { type: 'play', cardId: e.id, target: 'p0' });
    expect(me(s, 0).hp).toBe(4);
    expect(me(s, 0).hand).toHaveLength(1);
    expect(me(s, 1).hand).toHaveLength(1);
  });

  it('สืบทอดลกซุน: with another Wu alive, no strike this turn draws one', () => {
    let s = table(['lukang', 'zhangliao', 'lvmeng', 'caocao']);
    s = nextTurnOf(s, 1);
    expect(me(s, 0).hand).toHaveLength(1);
  });
});

describe('พัวฮอง', () => {
  it('ขวานใหญ่: a hit knocks off a weapon or armor', () => {
    let s = table(['panfeng', 'zhangliao', 'luxun', 'caocao']);
    me(s, 1).equip.weapon = card('ironSword');
    me(s, 1).equip.armor = card('rattan');
    s = drive(strike(s, 0, 1), choose('p0', 'eq:armor'));
    expect(me(s, 1).equip.armor).toBeUndefined();
    expect(me(s, 1).equip.weapon).toBeDefined();
  });
});

describe('กาเซี่ยง', () => {
  it('ยุให้บุกเมือง: the given strike must be used, or 1 HP is lost', () => {
    let s = table(['jiaxu', 'zhangliao', 'luxun', 'caocao']);
    const st = card('strike');
    me(s, 0).hand = [st];
    s = drive(useSkill(s, 0, 'incite', [st.id], 1), choose('p1', 'p2'));
    expect(me(s, 2).hp).toBe(2);
    const st2 = card('strike');
    me(s, 0).hand = [st2];
    s.players.forEach((p) => (p.turnUsed = []));
    s = drive(useSkill(s, 0, 'incite', [st2.id], 1), choose('p1', 'no'));
    expect(me(s, 1).hp).toBe(3);
  });

  it('รู้จักเอาตัวรอด: throw a card, the tactic does nothing', () => {
    let s = table(['jiaxu', 'zhangliao', 'luxun', 'caocao']);
    const keep = card('elixir');
    const pay = card('feast');
    me(s, 0).hand = [keep, pay];
    s.current = 1;
    const r = card('raid');
    me(s, 1).hand = [r];
    s = drive(applyAction(s, 'p1', { type: 'play', cardId: r.id, target: 'p0' }), give('p0', [pay.id], 'cards'));
    expect(me(s, 0).hand.map((c) => c.id)).toEqual([keep.id]);
    expect(me(s, 1).hand).toHaveLength(0);
  });
});

describe('นางเจ๋าสี', () => {
  it('ภัยแห่งความงาม: a man striking her throws a card first', () => {
    let s = table(['zhangliao', 'ladyzou', 'luxun', 'caocao']);
    me(s, 0).hand = [card('feast')];
    s = drive(strike(s, 0, 1));
    expect(me(s, 0).hand).toHaveLength(0);
    expect(me(s, 1).hp).toBe(2);
  });

});

describe('กี๋เหลง', () => {
  it('ทวนสามแฉก: one more card strikes the next seat too', () => {
    let s = table(['jiling', 'zhangliao', 'luxun', 'caocao']);
    const pay = card('feast');
    me(s, 0).hand = [pay];
    s = drive(strike(s, 0, 1), any(choose('p0', 'p2'), give('p0', [pay.id], 'cards')));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 2).hp).toBe(2);
  });
});

describe('เตียวสิ้ว', () => {
  it('ซุ่มตีอ้วนเซีย: a guarded strike nearby lets him strike the attacker', () => {
    let s = table(['zhangliao', 'luxun', 'caocao', 'zhangxiu']);
    const g = card('guard');
    const st = card('strike');
    me(s, 1).hand = [g];
    me(s, 3).hand = [st];
    s = drive(strike(s, 0, 1), any(give('p1', [g.id], 'guard'), give('p3', [st.id], 'cards')));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 0).hp).toBe(3);
  });

});

// ================================================================== reworked generals (skill review)
describe('เตียนอุย (reworked)', () => {
  it('แบกง้าวแปดสิบชั่ง: range 2 without a weapon', () => {
    const s = table(['dianwei', 'zhangliao', 'guojia', 'luxun', 'caocao']);
    expect(targetsFor(seatsOf(s), 'p0', 'strike')).toEqual(expect.arrayContaining(['p2', 'p3']));
  });
  it('พิทักษ์นาย: once a game, pays 1 HP to bring a dying Wei general back to 1', () => {
    let s = table(['zhangliao', 'guojia', 'dianwei', 'luxun']);
    me(s, 1).hp = 1;
    s = drive(strike(s, 0, 1), choose('p2', 'yes', 'พิทักษ์นาย'));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 2).hp).toBe(3);
  });
});

describe('แฮหัวเอี๋ยน (reworked)', () => {
  it('สวนกลับ: a dodged strike may be answered with a strike at any distance', () => {
    let s = table(['zhangliao', 'luxun', 'xiahouyuan', 'guojia', 'caocao']);
    me(s, 0).equip.weapon = card('longSpear');
    const g = card('guard');
    const st = card('strike');
    me(s, 2).hand = [g, st];
    s = drive(strike(s, 0, 2), any(give('p2', [g.id], 'guard'), give('p2', [st.id], 'cards')));
    expect(me(s, 0).hp).toBe(3);
  });
  it('ใจร้อนเกินแม่ทัพ: at 2 HP his strike deals +1', () => {
    let s = table(['xiahouyuan', 'zhangliao', 'guojia', 'luxun']);
    me(s, 0).hp = 2;
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(2);
  });
});

describe('ลิบอง (reworked)', () => {
  it('แสร้งป่วย: one card fewer, and nobody further than 1 can strike him', () => {
    let s = table(['zhangliao', 'lvmeng', 'guojia', 'luxun', 'caocao']);
    s = nextTurnOf(s, 1, choose('p1', 'sick'));
    expect(me(s, 1).hand).toHaveLength(1);
    expect(targetsFor(seatsOf(s), 'p3', 'strike')).not.toContain('p1');
    expect(targetsFor(seatsOf(s), 'p0', 'strike')).toContain('p1');
  });
  it('ยึดเมืองไม่ทันตั้งตัว: a damaging strike takes a piece of gear', () => {
    let s = table(['lvmeng', 'zhangliao', 'guojia', 'luxun']);
    me(s, 1).equip.armor = card('ironShield');
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).equip.armor).toBeUndefined();
    expect(me(s, 0).hand.map((c) => c.def)).toContain('ironShield');
  });
});

describe('จิวท่าย (reworked)', () => {
  it('ฝ่าวงล้อมช่วยนาย: takes a neighbor’s hit and draws 2', () => {
    let s = table(['zhangliao', 'luxun', 'zhoutai', 'guojia']);
    s = drive(strike(s, 0, 1), choose('p2', 'yes', 'ฝ่าวงล้อมช่วยนาย'));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 2).hp).toBe(3);
    expect(me(s, 2).hand).toHaveLength(2);
  });
  it('แผลนับร้อย: at 2 HP or less, at most 1 damage a time', () => {
    let s = table(['xiahouyuan', 'zhoutai', 'guojia', 'luxun']);
    me(s, 0).hp = 2; // hot head: +1
    me(s, 1).hp = 2;
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(1);
  });
});

describe('ฮัวหยง (reworked)', () => {
  it('เหล้ายังอุ่น: at most two draws a turn; Shu damage +1', () => {
    let s = table(['huaxiong', 'luxun', 'guojia', 'zhangliao']);
    me(s, 1).hp = me(s, 1).maxHp = 6;
    for (let i = 0; i < 3; i++) s = drive(strike(s, 0, 1));
    expect(me(s, 0).hand).toHaveLength(2);
    s = table(['zhaoyun', 'huaxiong', 'guojia', 'luxun']);
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(3);
  });
});

describe('งันเหลียงและบุนทิว (reworked)', () => {
  it('สองขุนพลแห่งฮอปัก: Wen Chou strikes twice; next turn must be Yan Liang', () => {
    let s = table(['zhangliao', 'yanliang', 'guojia', 'luxun']);
    s = nextTurnOf(s, 1, choose('p1', 'wen'));
    expect(strikeLimit(me(s, 1))).toBe(2);
    s = nextTurnOf(s, 1);
    expect(me(s, 1).duo).toBe('yan');
  });
});

describe('จอเจ๋า (reworked)', () => {
  it('starts the game with three forms', () => {
    const seats: SeatInfo[] = [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, isBot: true }));
    const s = createGame(seats, 7, { sandbox: { generals: { p1: 'zuoci' } } });
    const zc = s.players.find((p) => p.general === 'zuoci')!;
    expect(zc.forms).toHaveLength(3);
    expect(zc.forms!.some((g) => s.players.some((p) => p.general === g))).toBe(false);
  });
  it('เกิดใหม่ adds a form when he loses HP', () => {
    let s = table(['zhangliao', 'zuoci', 'guojia', 'luxun']);
    me(s, 1).forms = ['caocao', 'guanyu'];
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).forms).toHaveLength(3);
  });
  it('เวทแปลงกาย: a chosen form skill is his and the form is gone', () => {
    let s = table(['zhangliao', 'zuoci', 'guojia', 'luxun']);
    me(s, 1).forms = ['zhangfei'];
    s = nextTurnOf(s, 1, (st) => (st.prompt?.player === 'p1' && st.prompt.reason?.includes('เวทแปลงกาย') ? { type: 'choose', id: st.prompt.options![0].id } : undefined));
    expect(me(s, 1).borrowed?.general).toBe('zhangfei');
    // the form is thrown away: it cannot be picked again, nor dealt back by เกิดใหม่
    expect(me(s, 1).forms).toEqual([]);
    expect(me(s, 1).spentForms).toEqual(['zhangfei']);
  });
  it.each([
    ['swap:1', 1],
    ['swap:0+2', 2],
    ['swap:0+1+2', 3],
  ])('เวทแปลงกาย: %s throws those forms for as many fresh ones, once a turn, then he picks', (id, n) => {
    let s = table(['zhangliao', 'zuoci', 'guojia', 'luxun']);
    const had = ['zhangfei', 'guanyu', 'caocao'];
    me(s, 1).forms = [...had];
    const seen: string[][] = [];
    s = nextTurnOf(s, 1, (st) => {
      if (st.prompt?.player !== 'p1' || !st.prompt.reason?.includes('เวทแปลงกาย')) return undefined;
      seen.push(st.prompt.options!.map((o) => o.id));
      return { type: 'choose', id: seen.length === 1 ? id : 'no' };
    });
    expect(seen).toHaveLength(2);
    expect(seen[0].filter((x) => x.startsWith('swap:'))).toHaveLength(7); // every way to choose from three
    expect(seen[1].some((x) => x.startsWith('swap:'))).toBe(false);
    const out = id.slice(5).split('+').map((k) => had[Number(k)]);
    const f = me(s, 1).forms!;
    expect(out).toHaveLength(n);
    expect(f).toHaveLength(3);
    expect(new Set(f).size).toBe(3);
    for (const g of had) expect(f.includes(g)).toBe(!out.includes(g));
    expect(me(s, 1).spentForms).toEqual(out);
    expect(me(s, 1).borrowed).toBeUndefined();
  });
  const take = (id: string): Handler => (st) =>
    st.prompt?.player === 'p1' && st.prompt.reason?.includes('เวทแปลงกาย') ? { type: 'choose', id } : undefined;
  it('เวทแปลงกาย: the skill stays turn after turn until another takes its place', () => {
    let s = table(['zhangliao', 'zuoci', 'guojia', 'luxun']);
    me(s, 1).forms = ['zhangfei', 'liushan'];
    const first = GENERALS.zhangfei.skills.find((x) => x.type === 'main' && x.icon !== '⚖️')!.key;
    s = nextTurnOf(s, 1, take(`zhangfei:${first}`));
    expect(me(s, 1).borrowed).toEqual({ general: 'zhangfei', key: first });
    s = nextTurnOf(s, 1, take('no')); // keeps it, and the form not used
    expect(me(s, 1).borrowed?.key).toBe(first);
    expect(me(s, 1).forms).toEqual(['liushan']);
    me(s, 1).hp = 1;
    s = nextTurnOf(s, 1, any(take('liushan:happyHere'), choose('p1', 'heal')));
    // the new one replaces it, and works at the start of this very turn
    expect(me(s, 1).borrowed).toEqual({ general: 'liushan', key: 'happyHere' });
    expect(hasSkill(me(s, 1), first)).toBe(false);
    expect(me(s, 1).hp).toBe(2);
    // no forms left: nothing is asked about forms, the skill is still there
    let asked = false;
    s = nextTurnOf(s, 1, (st) => ((asked ||= !!st.prompt?.reason?.includes('เวทแปลงกาย')), undefined));
    expect(asked).toBe(false);
    expect(me(s, 1).borrowed?.key).toBe('happyHere');
  });
  it('เวทแปลงกาย: forms may be thrown for fresh ones while he still has a skill', () => {
    let s = table(['zhangliao', 'zuoci', 'guojia', 'luxun']);
    me(s, 1).forms = ['guanyu', 'caocao'];
    me(s, 1).borrowed = { general: 'liushan', key: 'happyHere' };
    s = nextTurnOf(s, 1, any(take('swap:0+1'), take('no')));
    expect(me(s, 1).forms).toHaveLength(2);
    expect(me(s, 1).borrowed?.key).toBe('happyHere');
  });
});

describe('กำฮูหยิน (reworked)', () => {
  it('ปกป้องอาเต๊า: any ♥ saves another dying player, once a round', () => {
    let s = table(['zhangliao', 'luxun', 'ladygan', 'guojia']);
    me(s, 1).hp = 1;
    const h = card('feast', 'heart');
    me(s, 2).hand = [h];
    s = drive(strike(s, 0, 1), give('p2', [h.id], 'elixir'));
    expect(me(s, 1).alive).toBe(true);
  });
});

describe('เล่าเสี้ยน (reworked)', () => {
  it('สุขที่นี่: no strikes this turn, heal 1', () => {
    let s = table(['zhangliao', 'liushan', 'guojia', 'luxun']);
    me(s, 1).hp = 2;
    s = nextTurnOf(s, 1, choose('p1', 'heal'));
    expect(me(s, 1).hp).toBe(3);
    expect(strikeLimit(me(s, 1))).toBe(0);
  });
  it('ขุนนางค้ำบัลลังก์: another Shu general takes his hit and draws 2', () => {
    let s = table(['zhangliao', 'liushan', 'zhaoyun', 'luxun']);
    s = drive(strike(s, 0, 1), choose('p2', 'yes', 'ขุนนางค้ำบัลลังก์'));
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp);
    expect(me(s, 2).hp).toBe(3);
    expect(me(s, 2).hand).toHaveLength(2);
  });
});

describe('จูกัดเจี๋ยม (reworked)', () => {
  it('ไม่ยอมเป็นข้าใคร: whoever takes a hand card gives one back', () => {
    let s = table(['zhangliao', 'zhugezhan', 'guojia', 'luxun']);
    const raid = card('raid');
    const extra = card('feast');
    me(s, 0).hand = [raid, extra];
    me(s, 1).hand = [card('supply')];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: raid.id, target: 'p1' }));
    expect(me(s, 1).hand.map((c) => c.id)).toContain(extra.id);
  });
});

describe('กองซุนจ้าน (reworked)', () => {
  it('ทหารม้าขาว: one more strike while on a horse', () => {
    const s = table(['gongsunzan', 'zhangliao', 'guojia', 'luxun']);
    expect(strikeLimit(me(s, 0))).toBe(1);
    me(s, 0).equip.horsePlus = card('warHorse');
    expect(strikeLimit(me(s, 0))).toBe(2);
  });
  it('ป้อมอี้จิง: at 2 HP a raid on him costs one more card', () => {
    let s = table(['zhangliao', 'gongsunzan', 'guojia', 'luxun']);
    me(s, 1).hp = 2;
    const raid = card('raid');
    const pay = card('feast');
    me(s, 0).hand = [raid, pay];
    me(s, 1).hand = [card('supply')];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: raid.id, target: 'p1' }));
    expect(me(s, 0).hand.map((c) => c.id)).not.toContain(pay.id);
  });
});

describe('บังเต๊ก (reworked)', () => {
  it('แบกโลงศพออกรบ: anyone dying heals him 1 and draws 1', () => {
    let s = table(['zhangliao', 'luxun', 'pangde', 'guojia']);
    me(s, 1).hp = 1;
    me(s, 2).hp = 2;
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 2).hp).toBe(3);
    expect(me(s, 2).hand).toHaveLength(1);
  });
});

describe('ไช่เหวินจี (reworked)', () => {
  it('ขลุ่ยสิบแปดท่อน: ♥ heals the chosen player, the rest go to hand', () => {
    let s = table(['caiwenji', 'zhangliao', 'guojia', 'luxun']);
    me(s, 1).hp = 2;
    const pay = card('feast');
    me(s, 0).hand = [pay];
    stack(s, card('supply', 'club'), card('feast', 'heart'));
    s = drive(useSkill(s, 0, 'eighteenFlute', [pay.id]), choose('p0', 'p1'));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 0).hand.map((c) => c.def)).toEqual(['supply']);
  });
  it('สิบสองปีในแดนเถื่อน: a raided card draws one, once a turn', () => {
    let s = table(['zhangliao', 'caiwenji', 'guojia', 'luxun']);
    const raid = card('raid');
    me(s, 0).hand = [raid];
    me(s, 1).hand = [card('supply')];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: raid.id, target: 'p1' }));
    expect(me(s, 1).hand).toHaveLength(1);
  });
});

describe('อ้วนสุด (reworked)', () => {
  it('ไม่แบ่งใคร: no raids while another Qun general lives', () => {
    const s = table(['zhangliao', 'yuanshu', 'lubu', 'luxun']);
    me(s, 1).hand = [card('supply')];
    expect(targetsFor(seatsOf(s), 'p0', 'raid')).not.toContain('p1');
  });
  it('ยึดของมีค่า: takes a piece of gear nearby and gives a hand card back', () => {
    let s = table(['yuanshu', 'zhangliao', 'guojia', 'luxun']);
    const give1 = card('feast');
    me(s, 0).hand = [give1];
    me(s, 1).equip.armor = card('ironShield');
    s = drive(useSkill(s, 0, 'seizeTreasure', [give1.id], 1));
    expect(me(s, 0).hand.map((c) => c.def)).toEqual(['ironShield']);
    expect(me(s, 1).hand.map((c) => c.id)).toEqual([give1.id]);
  });
  it('คลังสมบัติหลวง (ruler): worn gear cannot be taken', () => {
    const s = table(['yuanshu', 'zhangliao', 'guojia', 'luxun'], ['ruler', 'rebel', 'loyal', 'spy']);
    me(s, 0).equip.armor = card('ironShield');
    expect(targetsFor(seatsOf(s), 'p1', 'raid')).not.toContain('p0');
    expect(targetsFor(seatsOf(s), 'p1', 'sabotage')).not.toContain('p0');
  });
});

describe('งักจิ้น (reworked)', () => {
  it('ทัพหน้าเปิดทาง: throw one, a neighbor drops a piece of gear', () => {
    let s = table(['yuejin', 'zhangliao', 'guojia', 'luxun']);
    const pay = card('feast');
    me(s, 0).hand = [pay];
    me(s, 1).equip.weapon = card('ironSword');
    s = drive(useSkill(s, 0, 'vanguardOpen', [pay.id], 1));
    expect(me(s, 1).equip.weapon).toBeUndefined();
  });
});

describe('โจหยิน (reworked)', () => {
  it('ช่วยงูกิม: guards for a neighbor and draws one', () => {
    let s = table(['zhangliao', 'luxun', 'caoren', 'guojia']);
    const g = card('guard');
    me(s, 2).hand = [g];
    s = drive(strike(s, 0, 1), give('p2', [g.id], 'cards'));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 2).hand).toHaveLength(1);
  });
  it('ไม่ทิ้งเมือง: with two pieces of gear, tactic damage −1', () => {
    let s = table(['zhangliao', 'caoren', 'guojia', 'luxun']);
    me(s, 1).equip.armor = card('ironShield');
    me(s, 1).equip.horsePlus = card('warHorse');
    me(s, 0).equip.weapon = card('longSpear');
    const d = card('duel');
    me(s, 0).hand = [d];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: d.id, target: 'p1' }));
    expect(me(s, 1).hp).toBe(4);
  });
});

describe('เตียวคับ (reworked)', () => {
  it('สองดาบ: only swords, two of a different kind; two swords strike twice', () => {
    let s = table(['zhanghe', 'zhangliao', 'guojia', 'luxun']);
    const spear = card('longSpear');
    const a = card('ironSword');
    const b = card('thunderSword');
    me(s, 0).hand = [spear, a, b];
    expect(() => applyAction(s, 'p0', { type: 'play', cardId: spear.id })).toThrow();
    s = applyAction(s, 'p0', { type: 'play', cardId: a.id });
    s = applyAction(s, 'p0', { type: 'play', cardId: b.id });
    expect(me(s, 0).equip.weapon?.def).toBe('ironSword');
    expect(me(s, 0).equip.weapon2?.def).toBe('thunderSword');
    expect(strikeLimit(me(s, 0))).toBe(2);
  });
  it('ดาบคู่ครบมือ: throw a sword to stop a strike, then strike back for free', () => {
    let s = table(['zhangliao', 'zhanghe', 'guojia', 'luxun']);
    me(s, 1).equip.weapon = card('ironSword');
    me(s, 1).equip.weapon2 = card('thunderSword');
    s = drive(strike(s, 0, 1), choose('p1', 'weapon2', 'ดาบคู่'));
    expect(me(s, 1).hp).toBe(4);
    expect(me(s, 1).equip.weapon2).toBeUndefined();
    expect(me(s, 0).hp).toBe(3);
  });
});

describe('อองกี๋ (reworked)', () => {
  it('อ่านใจข้าศึก: looks at as many cards as players alive, may send some to the bottom', () => {
    let s = table(['zhangliao', 'wangji', 'guojia', 'luxun']);
    const top = [card('feast'), card('supply'), card('raid'), card('duel')];
    stack(s, ...top);
    const keep = top[0];
    s = nextTurnOf(s, 1, (st) =>
      st.prompt?.player === 'p1' && st.prompt.reason?.includes('อ่านใจข้าศึก')
        ? { type: 'respond', cardIds: st.reveal?.cards.some((c) => c.id === keep.id) && !me(st, 1).hand.length && st.deck.at(-1)?.id !== keep.id ? [keep.id] : [] }
        : undefined,
    );
    expect(me(s, 1).hand.map((c) => c.id)).toContain(keep.id);
  });
  it('รู้ทันกลศึก: a right guess cancels the tactic', () => {
    let s = table(['zhangliao', 'wangji', 'guojia', 'luxun']);
    const d = card('duel');
    me(s, 0).hand = [d];
    stack(s, card('feast', 'heart'));
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: d.id, target: 'p1' }), choose('p1', 'red'));
    expect(me(s, 1).hp).toBe(3);
  });
});

describe('ไขว่เหลียงและไขว่โอ๊ด (reworked)', () => {
  it('สองพี่น้องสองแผน: someone within 2 throws a card', () => {
    let s = table(['kuai', 'zhangliao', 'guojia', 'luxun']);
    const pay = card('feast');
    me(s, 0).hand = [pay];
    me(s, 2).hand = [card('supply')];
    s = drive(useSkill(s, 0, 'twinSchemes', [pay.id]), choose('p0', 'drop:p2'));
    expect(me(s, 2).hand).toHaveLength(0);
  });
  it('ยอมเสียดีกว่าตาย: the dying player hands over everything and lives on 1', () => {
    let s = table(['zhangliao', 'luxun', 'kuai', 'guojia']);
    me(s, 1).hp = 1;
    me(s, 1).hand = [card('supply'), card('feast')];
    s = drive(strike(s, 0, 1), choose('p2', 'yes', 'ยอมเสีย'));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 2).hand).toHaveLength(2);
  });
});

describe('บู๊ขิวเขียม (reworked)', () => {
  it('ทัพลับ: the ruler hurt → a face-down card that strikes or guards', () => {
    let s = table(['zhangliao', 'luxun', 'guanqiujian', 'guojia'], ['spy', 'ruler', 'rebel', 'loyal']);
    s = drive(strike(s, 0, 1));
    expect(me(s, 2).plans).toHaveLength(1);
    const army = me(s, 2).plans[0];
    me(s, 0).equip.weapon = card('longSpear');
    s = drive(strike(s, 0, 2), give('p2', [army.id], 'guard'));
    expect(me(s, 2).hp).toBe(4);
    expect(me(s, 2).plans).toHaveLength(0);
  });
});

describe('อุ๋ยเหยิง (reworked)', () => {
  it('ประดิษฐ์อาวุธ (ข) + ทหารกล: a discarded armor worn by herself draws one', () => {
    let s = table(['huangyueying', 'zhangliao', 'guojia', 'luxun']);
    const armor = card('ironShield');
    s.discard.push(armor);
    const pay = card('feast');
    me(s, 0).hand = [pay];
    s = drive(useSkill(s, 0, 'inventor'), any(choose('p0', 'b'), give('p0', [pay.id], 'cards'), give('p0', [armor.id], 'cards'), choose('p0', 'p0')));
    expect(me(s, 0).equip.armor?.id).toBe(armor.id);
    expect(me(s, 0).hand).toHaveLength(1);
  });
});

describe('เบ้งเฮ็ก (reworked)', () => {
  it('เจ็ดจับเจ็ดปล่อย: a token brings him back to 1, elixirs do not', () => {
    let s = table(['zhangliao', 'menghuo', 'guojia', 'luxun']);
    me(s, 1).tokens = 1;
    me(s, 1).hp = 1;
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).tokens).toBe(0);
    const e = card('elixir');
    me(s, 1).hand = [e];
    s = drive(strike(s, 0, 1), give('p1', [e.id], 'elixir'));
    expect(me(s, 1).alive).toBe(false);
  });
});

describe('บังทอง (reworked)', () => {
  it('สามแผนยึดเสฉวน: the top plan makes the next strike +1', () => {
    let s = table(['pangtong', 'zhangliao', 'guojia', 'luxun']);
    const pay = card('feast');
    me(s, 0).hand = [pay];
    s = drive(useSkill(s, 0, 'threePlans', [pay.id]), choose('p0', 'top'));
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(2);
  });
  it('มังกรหลับหงส์ดรุณ: with Zhuge Liang at the table, both draw one more', () => {
    let s = table(['zhugeliang', 'pangtong', 'guojia', 'luxun']);
    s = nextTurnOf(s, 1);
    expect(me(s, 1).hand).toHaveLength(3);
  });
});

describe('เกียงอุย (reworked)', () => {
  it('แสร้งสวามิภักดิ์: a card to the attacker cancels the hit; next turn his first strike on him cannot be guarded', () => {
    let s = table(['zhangliao', 'jiangwei', 'guojia', 'luxun']);
    const gift = card('feast');
    me(s, 1).hand = [gift];
    s = drive(strike(s, 0, 1), give('p1', [gift.id], 'cards'));
    expect(me(s, 1).hp).toBe(4);
    expect(me(s, 0).hand.map((c) => c.id)).toContain(gift.id);
  });
  it('บุกเหนือไม่ลดละ: guarded strikes with a weapon earn tokens; three deal 1 damage', () => {
    let s = table(['jiangwei', 'zhangliao', 'guojia', 'luxun']);
    me(s, 0).equip.weapon = card('ironSword');
    me(s, 0).tokens = 2;
    const g = card('guard');
    me(s, 1).hand = [g];
    s = drive(strike(s, 0, 1), give('p1', [g.id], 'guard'));
    expect(me(s, 0).tokens).toBe(3);
    s = drive(useSkill(s, 0, 'northernAdvance', [], 3));
    expect(me(s, 3).hp).toBe(2);
    expect(me(s, 0).tokens).toBe(0);
  });
});

describe('เงียมหงัน (reworked)', () => {
  it('แม่ทัพหัวขาดไม่จำนน: dying, strikes the killer for +1', () => {
    let s = table(['zhangliao', 'yanyan', 'guojia', 'luxun']);
    me(s, 1).hp = 1;
    const st = card('strike');
    me(s, 1).hand = [st];
    s = drive(strike(s, 0, 1), give('p1', [st.id], 'cards'));
    expect(me(s, 0).hp).toBe(2);
  });
});

describe('ตันโต๋ (reworked)', () => {
  it('จัดทัพคุ้มกัน: the first damage to the chosen player −1', () => {
    let s = table(['chendao', 'zhangliao', 'guojia', 'luxun']);
    const pay = card('feast');
    me(s, 0).hand = [pay];
    s = drive(useSkill(s, 0, 'escort', [pay.id], 2));
    s.current = 1;
    s = drive(strike(s, 1, 2));
    expect(me(s, 2).hp).toBe(3);
    s = drive(strike(s, 1, 2));
    expect(me(s, 2).hp).toBe(2);
  });
});

describe('เสียวเกี้ยว (reworked)', () => {
  it('ซ่อนกระบี่: a ♥ strike can only be guarded with a ♥ guard', () => {
    let s = table(['xiaoqiao', 'zhangliao', 'guojia', 'luxun']);
    const h = card('feast', 'heart');
    const g = card('guard', 'spade');
    me(s, 0).hand = [h];
    me(s, 1).hand = [g];
    s = useSkill(s, 0, 'hiddenBlade', [h.id], 1);
    expect(() => applyAction(s, 'p1', { type: 'respond', cardIds: [g.id] })).toThrow();
    s = drive(s);
    expect(me(s, 1).hp).toBe(3);
  });
  it('ความงามล่มเมือง: throw a card and the strike moves to someone else in range', () => {
    let s = table(['zhangliao', 'xiaoqiao', 'guojia', 'luxun']);
    me(s, 0).equip.weapon = card('longSpear');
    me(s, 1).hand = [card('feast')];
    s = drive(strike(s, 0, 1), choose('p1', 'p2', 'ความงาม'));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 2).hp).toBe(2);
  });
});

describe('เตียวเจียวและเตียวเหียน (reworked)', () => {
  it('เตียวเจียว: tactics cannot target him until his next turn', () => {
    let s = table(['zhangliao', 'zhangzhao', 'guojia', 'luxun']);
    s = nextTurnOf(s, 1, choose('p1', 'zhao'));
    me(s, 1).hand = [card('feast')];
    expect(targetsFor(seatsOf(s), 'p0', 'raid')).not.toContain('p1');
    expect(targetsFor(seatsOf(s), 'p0', 'strike')).toContain('p1');
  });
  it('เตียวเหียน: the first strike ignores range and makes the target throw a card', () => {
    let s = table(['zhangliao', 'zhangzhao', 'guojia', 'luxun', 'caocao']);
    s = nextTurnOf(s, 1, choose('p1', 'hong'));
    me(s, 3).hand = [card('feast')];
    me(s, 1).hand = [];
    s = drive(strike(s, 1, 3));
    expect(me(s, 3).hp).toBe(2);
    expect(me(s, 3).hand).toHaveLength(0);
  });
});

describe('ลกเจ๊ก (reworked)', () => {
  it('ปฏิทินดารา: others using the named suit draw him a card, at most 3', () => {
    let s = table(['luji', 'zhangliao', 'guojia', 'luxun']);
    s = drive(useSkill(s, 0, 'starCalendar'), choose('p0', 'club'));
    s.current = 1;
    for (let i = 0; i < 4; i++) {
      const c = card('feast', 'club');
      me(s, 1).hand.push(c);
      s = drive(applyAction(s, 'p1', { type: 'play', cardId: c.id }));
    }
    expect(me(s, 0).hand).toHaveLength(3);
  });
  it('ตอบวาทะ: a card of the same suit cancels a tactic', () => {
    let s = table(['zhangliao', 'luji', 'guojia', 'luxun']);
    const d = card('duel', 'diamond');
    const pay = card('feast', 'diamond');
    me(s, 0).hand = [d];
    me(s, 1).hand = [pay];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: d.id, target: 'p1' }), give('p1', [pay.id], 'cards'));
    expect(me(s, 1).hp).toBe(3);
  });
});

describe('จิวเฟย (reworked)', () => {
  it('จังหวะพิณ: a card of a new suit draws one, at most two a turn', () => {
    let s = table(['zhoufei', 'zhangliao', 'guojia', 'luxun']);
    const cards = [card('feast', 'spade'), card('feast', 'heart'), card('feast', 'club'), card('feast', 'diamond')];
    for (const c of cards) {
      me(s, 0).hand.push(c);
      s = drive(applyAction(s, 'p0', { type: 'play', cardId: c.id }));
    }
    // 4 feasts drawn by nobody; the skill drew two
    expect(me(s, 0).hand).toHaveLength(2);
  });
});

describe('ขงหยง (reworked)', () => {
  it('แขกเต็มบ้านเหล้าเต็มจอก: the extra cards go to someone instead of the discard', () => {
    let s = table(['kongrong', 'zhangliao', 'guojia', 'luxun']);
    me(s, 0).hp = 1;
    me(s, 0).hand = [card('feast'), card('supply'), card('raid')];
    s = applyAction(s, 'p0', { type: 'endPlay' });
    s = drive(s, choose('p0', 'p2', 'แขกเต็มบ้าน'));
    expect(me(s, 2).hand.length).toBeGreaterThanOrEqual(2);
  });
});

describe('นางเจ๋าสี (reworked)', () => {
  it('สะกดใจ: once a game, she plays a man’s next play phase', () => {
    let s = table(['ladyzou', 'zhangliao', 'guojia', 'luxun']);
    s = useSkill(s, 0, 'bewitch', [], 1);
    expect(me(s, 1).controlledBy).toBe('p0');
    s = nextTurnOf(s, 1);
    expect(currentActor(s)).toBe('p0');
    const st = card('strike');
    me(s, 1).hand.push(st);
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: st.id, target: 'p2' }));
    expect(me(s, 2).hp).toBe(2);
  });
});

describe('ม้าเท้ง (reworked)', () => {
  it('ทุ่งหญ้าซีเหลียง: a horse taken by a tactic heals 1 and draws 1', () => {
    let s = table(['zhangliao', 'mateng', 'guojia', 'luxun']);
    me(s, 1).hp = 3;
    me(s, 1).equip.horsePlus = card('warHorse');
    me(s, 0).equip.weapon = card('longSpear');
    const sab = card('sabotage');
    me(s, 0).hand = [sab];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: sab.id, target: 'p1' }), choose('p0', 'eq:horsePlus'));
    expect(me(s, 1).hp).toBe(4);
    expect(me(s, 1).hand).toHaveLength(1);
  });
  it('ม้ารับดาบแทน: throw the horse and a 2-damage hit becomes 1', () => {
    let s = table(['xiahouyuan', 'mateng', 'guojia', 'luxun']);
    me(s, 0).hp = 2;
    me(s, 1).equip.horseMinus = card('swiftHorse');
    s = drive(strike(s, 0, 1), choose('p1', 'yes', 'ม้ารับดาบ'));
    expect(me(s, 1).hp).toBe(3);
  });
});

describe('เดนห้อง (reworked)', () => {
  it('ผนึกแผนศัตรู: the sealed card cannot be used until his next turn', () => {
    let s = table(['tianfeng', 'zhangliao', 'guojia', 'luxun']);
    const g = card('guard');
    me(s, 1).hand = [g];
    s = drive(useSkill(s, 0, 'sealPlan', [], 1), give('p0', [g.id], 'cards'));
    expect(me(s, 1).sealed?.card).toBe(g.id);
    s = strike(s, 0, 1);
    expect(() => applyAction(s, 'p1', { type: 'respond', cardIds: [g.id] })).toThrow();
  });
});

describe('อิ๋วกิ๊ด (reworked)', () => {
  it('ตบะแก่กล้า: at 1 HP, a card aimed at him draws one', () => {
    let s = table(['zhangliao', 'yuji', 'guojia', 'luxun']);
    me(s, 1).hp = 1;
    const g = card('guard');
    me(s, 1).hand = [g];
    s = drive(strike(s, 0, 1), give('p1', [g.id], 'guard'));
    expect(me(s, 1).hand).toHaveLength(1);
  });
  it('วิญญาณหลอกหลอน: dying, the killer judges and a ♠ costs 2 HP', () => {
    let s = table(['zhangliao', 'yuji', 'guojia', 'luxun']);
    me(s, 1).hp = 1;
    // ตบะแก่กล้า draws the first one
    stack(s, card('feast', 'spade'), card('feast', 'spade'));
    s = drive(strike(s, 0, 1));
    expect(me(s, 0).hp).toBe(2);
  });
});

describe('ฮูหยิว (reworked)', () => {
  it('จดหมายลับ: a wrong guess costs 1 HP; a right one keeps the card', () => {
    let s = table(['xuyou', 'zhangliao', 'guojia', 'luxun']);
    const letter = card('feast', 'heart');
    me(s, 0).hand = [letter];
    s = useSkill(s, 0, 'secretLetter', [letter.id], 1);
    expect(me(s, 1).letters).toHaveLength(1);
    s = nextTurnOf(s, 1, choose('p1', 'black'));
    expect(me(s, 1).hp).toBe(3);
  });
  it('ถูกจับได้: raided, he picks the card and draws one', () => {
    let s = table(['zhangliao', 'xuyou', 'guojia', 'luxun']);
    const raid = card('raid');
    const keep = card('guard');
    const lose = card('feast');
    me(s, 0).hand = [raid];
    me(s, 1).hand = [keep, lose];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: raid.id, target: 'p1' }), give('p1', [lose.id], 'cards'));
    expect(me(s, 0).hand.map((c) => c.id)).toContain(lose.id);
    expect(me(s, 1).hand.map((c) => c.id)).toContain(keep.id);
    expect(me(s, 1).hand).toHaveLength(2);
  });
});

describe('โลติด (reworked)', () => {
  it('บรรยายคัมภีร์: reveal one per player, each keeps one in seat order', () => {
    let s = table(['luzhi', 'zhangliao', 'guojia', 'luxun']);
    s = drive(useSkill(s, 0, 'lecture'));
    expect(s.players.every((p) => p.hand.length === 1)).toBe(true);
    expect(s.table ?? []).toHaveLength(0);
  });
  it('ครูไม่ทิ้งศิษย์: someone dying lets him draw and hand over a card', () => {
    let s = table(['zhangliao', 'luxun', 'luzhi', 'guojia']);
    me(s, 1).hp = 1;
    const e = card('elixir');
    stack(s, e);
    s = drive(strike(s, 0, 1), any(give('p2', [e.id], 'cards'), give('p1', [e.id], 'elixir')));
    expect(me(s, 1).alive).toBe(true);
  });
});

describe('เตียวสิ้ว (reworked)', () => {
  it('ฆ่าองครักษ์ก่อน: his strikes ignore armor', () => {
    let s = table(['zhangxiu', 'zhangliao', 'guojia', 'luxun']);
    me(s, 1).equip.armor = card('ironShield');
    s = drive(strike(s, 0, 1, card('strike', 'spade')));
    expect(me(s, 1).hp).toBe(3);
  });
});

describe('เล่าเสี้ยน + จูกัดเจี๋ยม (reworked actives)', () => {
  it('ราชโองการจากเฉิงตู: a Shu general strikes once more next turn', () => {
    let s = table(['liushan', 'zhaoyun', 'guojia', 'luxun'], ['ruler', 'loyal', 'rebel', 'spy']);
    s = useSkill(s, 0, 'chengduEdict', [], 1);
    s = nextTurnOf(s, 1);
    expect(strikeLimit(me(s, 1))).toBe(2);
  });
  it('ทายาทมหาอุปราช: no guard in hand → a free strike at any distance', () => {
    let s = table(['zhugezhan', 'luxun', 'guojia', 'zhangliao', 'caocao']);
    me(s, 2).hand = [card('feast')];
    const st = card('strike');
    me(s, 0).hand = [st];
    s = drive(useSkill(s, 0, 'heirRegent', [], 2), (st2) =>
      st2.prompt?.player === 'p0' && st2.prompt.filter === 'strike' ? { type: 'respond', cardIds: [st.id] } : undefined,
    );
    expect(me(s, 2).hp).toBe(2);
  });
});

describe('what players can see', () => {
  it('Zuo Ci’s forms and the letters stay hidden; the bewitching player gets the hand to play', () => {
    let s = table(['zuoci', 'ladyzou', 'zhangliao', 'luxun']);
    me(s, 0).forms = ['caocao', 'guanyu'];
    me(s, 2).letters = [card('feast', 'heart')];
    const json = JSON.stringify(publicView(s));
    expect(json).not.toContain('caocao');
    expect(publicView(s).players[0].formCount).toBe(2);
    expect(publicView(s).players[2].letterCount).toBe(1);
    expect(playerView(s, 'p0').forms).toEqual(['caocao', 'guanyu']);
    expect(playerView(s, 'p1').forms).toEqual([]);
    s.current = 1;
    s = useSkill(s, 1, 'bewitch', [], 2);
    s = nextTurnOf(s, 2);
    const v = playerView(s, 'p1');
    expect(v.puppetOf).toBe('p2');
    expect(v.hand.map((c) => c.id)).toEqual(me(s, 2).hand.map((c) => c.id));
  });
});

// ------------------------------------------------------------------ new cards: fire / lightning / chains
describe('การ์ดไฟและโซ่', () => {
  it('โจมตีไฟ burns a rattan shield for +1', () => {
    let s = table(['caocao', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 1).equip.armor = card('rattan');
    s = strike(s, 0, 1, card('fireStrike', 'heart'));
    s = drive(s);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp - 2);
  });

  it('โจมตีไฟฟ้า ignores armor and spreads along iron chains', () => {
    let s = table(['caocao', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 1).equip.armor = card('rhinoArmor');
    P(s, 1).chained = true;
    P(s, 3).chained = true;
    s = strike(s, 0, 1, card('thunderStrike'));
    s = drive(s);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp - 1);
    expect(me(s, 3).hp).toBe(me(s, 3).maxHp - 1);
    expect(s.players.some((p) => p.chained)).toBe(false);
  });

  it('โซ่ตรวน chains two players, or recasts for a card', () => {
    let s = table(['caocao', 'zhangliao', 'guojia', 'xuchu']);
    const c = card('chains');
    P(s, 0).hand.push(c);
    s = applyAction(s, 'p0', { type: 'play', cardId: c.id });
    s = drive(s, any(choose('p0', 'p1'), choose('p0', 'p2')));
    expect(me(s, 1).chained).toBe(true);
    expect(me(s, 2).chained).toBe(true);
    const c2 = card('chains');
    P(s, 0).hand = [c2];
    s = applyAction(s, 'p0', { type: 'play', cardId: c2.id });
    s = drive(s, choose('p0', 'recast'));
    expect(me(s, 0).hand).toHaveLength(1);
  });

  it('โซ่ตรวน and โซ่เพลิง keep apart: neither goes on someone wearing the other', () => {
    let s = table(['zhouyugod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 1).fireChain = true;
    P(s, 2).chained = true;
    // the chains card can't take the fire-chained player
    const c = card('chains');
    P(s, 0).hand.push(c);
    s = applyAction(s, 'p0', { type: 'play', cardId: c.id });
    expect(s.prompt?.options?.map((o) => o.id)).not.toContain('p1');
    s = drive(s, any(choose('p0', 'p3'), choose('p0', 'p0')));
    expect(me(s, 1).chained).toBeFalsy();
    expect(me(s, 3).chained).toBe(true);
    // ร้อยโซ่เรือรบ can't take the iron-chained players
    P(s, 0).tokens = 3;
    const spec = activeSkills(P(s, 0), s.players).find((x) => x.key === 'chainShips')!;
    expect(skillTargets(seatsOf(s), 'p0', spec)).not.toContain('p2');
    expect(skillTargets(seatsOf(s), 'p0', spec)).not.toContain('p3');
  });

  describe('someone on a chain dies', () => {
    /** p0 kills p1 with this strike; `iron` and `fire` are the players on each chain. */
    const killOne = (iron: number[], fire: number[], def = 'strike') => {
      let s = table(['caocao', 'xiahoudun', 'guojia', 'xuchu', 'huaxiong'], ['ruler', 'rebel', 'loyal', 'rebel', 'spy']);
      for (const i of iron) P(s, i).chained = true;
      for (const i of fire) P(s, i).fireChain = true;
      P(s, 1).hp = 1;
      s = drive(strike(s, 0, 1, card(def)));
      expect(me(s, 1).alive).toBe(false);
      return s;
    };
    const on = (s: GameState, key: 'chained' | 'fireChain') => s.players.flatMap((p, i) => (p[key] ? [i] : []));

    it('โซ่ตรวน falls off the one left alone on it', () => {
      const s = killOne([1, 3], []);
      expect(on(s, 'chained')).toEqual([]);
      expect(me(s, 3).hp).toBe(me(s, 3).maxHp);
    });
    it('two still chained together stay chained', () => expect(on(killOne([1, 2, 3], []), 'chained')).toEqual([2, 3]));
    it('a death off the chain changes nothing', () => expect(on(killOne([3], []), 'chained')).toEqual([3]));
    it('โซ่เพลิง stays on the one left', () => expect(on(killOne([], [1, 3]), 'fireChain')).toEqual([3]));
    it('a deadly lightning strike still spreads first', () => {
      const s = killOne([1, 3], [], 'thunderStrike');
      expect(me(s, 3).hp).toBe(me(s, 3).maxHp - 1);
      expect(on(s, 'chained')).toEqual([]);
    });
  });

  it('ลอบเผาค่าย: a same-colour card sets the camp on fire', () => {
    let s = table(['caocao', 'zhangliao', 'guojia', 'xuchu']);
    const fr = card('fireRaid', 'heart');
    const red = card('guard', 'diamond');
    const black = card('guard', 'club');
    P(s, 0).hand.push(fr, red, black);
    P(s, 2).hand = [card('strike', 'heart')];
    s = applyAction(s, 'p0', { type: 'play', cardId: fr.id, target: 'p2' });
    s = drive(s, give('p0', [red.id], 'cards'));
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 1);
  });

  describe('ฟ้าผ่า with nobody to pass it to', () => {
    /** Only p0 and p1 are left, each with a lightning; p1's turn starts. */
    const duel = (gen: string) => {
      const s = table(['simayigod', gen, 'guojia', 'xuchu'], ['ruler', 'spy', 'rebel', 'loyal']);
      for (const i of [2, 3]) Object.assign(P(s, i), { alive: false, hp: 0 });
      P(s, 0).delayed = [card('lightning')];
      P(s, 1).delayed = [card('lightning')];
      stack(s, ...Array.from({ length: 12 }, () => card('guard', 'heart', 9)));
      return nextTurnOf(s, 1);
    };
    /** the ♥9 cards turned over so far: p1 draws the others */
    const judged = (s: GameState) => s.discard.filter((c) => c.suit === 'heart' && c.rank === 9).length;

    it('is judged once a turn, and waits in front of the same player', () => {
      const s = duel('zhouyugod');
      expect(s.players[s.current].id).toBe('p1');
      expect(judged(s)).toBe(1);
      expect(me(s, 1).hp).toBe(me(s, 1).maxHp);
      expect(me(s, 0).delayed.map((c) => c.def)).toEqual(['lightning']);
      expect(me(s, 1).delayed.map((c) => c.def)).toEqual(['lightning']);
      // and it comes down again on p1's next turn
      const next = nextTurnOf(s, 1);
      expect(judged(next)).toBe(2);
    });

    it('ฟ้าเขียวสิ้นแล้ว (Zhang Jiao) lets it lie without going round for ever', () => {
      const s = duel('zhangjiao');
      expect(s.players[s.current].id).toBe('p1');
      expect(judged(s)).toBe(0);
      expect(me(s, 1).delayed.map((c) => c.def)).toEqual(['lightning']);
    });

    it('still moves on to whoever has none', () => {
      let s = table(['simayigod', 'zhouyugod', 'guojia', 'xuchu']);
      P(s, 1).delayed = [card('lightning')];
      P(s, 2).delayed = [card('lightning')];
      stack(s, ...Array.from({ length: 12 }, () => card('guard', 'heart', 9)));
      s = nextTurnOf(s, 1);
      expect(s.players.map((p) => p.delayed.length)).toEqual([0, 0, 1, 1]);
    });
  });

  it('a lightning judgment deals lightning damage that spreads', () => {
    let s = table(['caocao', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 1).chained = true;
    P(s, 2).chained = true;
    P(s, 1).delayed = [card('lightning')];
    stack(s, card('strike', 'spade', 5));
    s = nextTurnOf(s, 1);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp - 2);
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 1);
  });

  it('ดาบสายฟ้า: its bolt is lightning damage that spreads', () => {
    let s = table(['caocao', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 1).chained = P(s, 2).chained = true;
    P(s, 0).equip.weapon = card('thunderSword');
    P(s, 1).hand.push(card('guard', 'heart'));
    stack(s, card('strike', 'spade', 5));
    s = drive(strike(s, 0, 1), (g) => {
      const c = me(g, 1).hand.find((x) => x.def === 'guard');
      return g.prompt!.kind === 'guard' && c ? { type: 'respond', cardIds: [c.id] } : undefined;
    });
    expect([1, 2].map((i) => me(s, i).maxHp - me(s, i).hp)).toEqual([1, 1]);
    expect(s.players.some((p) => p.chained)).toBe(false);
  });

  it('ไท่ผิงเต้า (Zhang Jiao): its bolt is lightning damage that spreads', () => {
    let s = table(['zhangjiao', 'zhangliao', 'guojia', 'luxun']);
    P(s, 1).chained = P(s, 2).chained = true;
    const sp = card('feast', 'spade');
    me(s, 0).hand = [sp];
    stack(s, card('guard', 'spade'));
    s = drive(useSkill(s, 0, 'taiping', [sp.id], 2));
    expect([1, 2].map((i) => me(s, i).maxHp - me(s, i).hp)).toEqual([1, 1]);
    expect(s.players.some((p) => p.chained)).toBe(false);
  });
});

describe('โซ่: กรณีขอบ', () => {
  const gens = ['zhouyugod', 'zhangliao', 'guojia', 'xuchu', 'machao'];
  const lost = (s: GameState, i: number) => me(s, i).maxHp - me(s, i).hp;

  it('one hit spreads once to each other chained player, and not to the rest', () => {
    let s = table(gens);
    for (const i of [1, 2, 3]) P(s, i).chained = true;
    s = drive(strike(s, 0, 1, card('fireStrike', 'club')));
    expect([1, 2, 3, 4].map((i) => lost(s, i))).toEqual([1, 1, 1, 0]);
    expect(s.players.some((p) => p.chained)).toBe(false);
  });

  it('an ordinary strike neither spreads nor breaks the chains', () => {
    let s = table(gens);
    P(s, 1).chained = P(s, 2).chained = true;
    s = drive(strike(s, 0, 1, card('strike', 'club')));
    expect([lost(s, 1), lost(s, 2)]).toEqual([1, 0]);
    expect(me(s, 1).chained && me(s, 2).chained).toBe(true);
  });

  it('lightning leaves a fire chain alone; fire in one kind of chain does not jump to the other', () => {
    let s = table(gens);
    P(s, 1).fireChain = P(s, 2).fireChain = true;
    P(s, 3).chained = P(s, 4).chained = true;
    s = drive(strike(s, 0, 1, card('thunderStrike', 'club')));
    expect([1, 2, 3, 4].map((i) => lost(s, i))).toEqual([1, 0, 0, 0]);
    expect(me(s, 1).fireChain).toBe(true);
    P(s, 0).strikesUsed = 0;
    s = drive(strike(s, 0, 1, card('fireStrike', 'club')));
    expect([1, 2, 3, 4].map((i) => lost(s, i))).toEqual([2, 1, 0, 0]);
    expect(me(s, 3).chained && me(s, 4).chained).toBe(true);
  });

  it('the fire still spreads when the first one hit dies of it, and the dead are out of the chain', () => {
    let s = table(gens, ['ruler', 'rebel', 'loyal', 'rebel', 'spy'] as Role[]);
    for (const i of [1, 2, 3]) P(s, i).chained = true;
    P(s, 1).hp = 1;
    P(s, 2).hp = 1;
    P(s, 0).rangeBonus = 1; // เตียวเลี้ยว backs away when hurt
    s = drive(strike(s, 0, 1, card('fireStrike', 'club')));
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 2).alive).toBe(false);
    expect(lost(s, 3)).toBe(1);
    expect(s.players.some((p) => p.chained)).toBe(false);
  });

  it('a blocked fire strike does not spread', () => {
    let s = table(gens);
    P(s, 1).chained = P(s, 2).chained = true;
    const g = card('guard', 'club');
    P(s, 1).hand = [g];
    s = drive(strike(s, 0, 1, card('fireStrike', 'club')), give('p1', [g.id], 'guard'));
    expect([lost(s, 1), lost(s, 2)]).toEqual([0, 0]);
    expect(me(s, 1).chained).toBe(true);
  });

  describe('โซ่ตรวน binds two players to each other', () => {
    /** p0 plays the card on these two. */
    const bindTwo = (s: GameState, a: number, b: number) => {
      const c = card('chains');
      P(s, 0).hand = [c];
      s = applyAction(s, 'p0', { type: 'play', cardId: c.id });
      s = applyAction(s, 'p0', { type: 'choose', id: `p${a}` });
      return drive(applyAction(s, 'p0', { type: 'choose', id: `p${b}` }));
    };
    const chains = (s: GameState) => [...new Set(s.players.filter((p) => p.chained).map((p) => chainOf(s, p.id).sort().join()))].sort();
    const hurt = (s: GameState) => s.players.flatMap((p, i) => (p.hp < p.maxHp ? [i] : []));
    /** zhangliao, two each way: p1–p2 and p3–p4 */
    const twoPairs = () => bindTwo(bindTwo(table(gens), 1, 2), 3, 4);

    it('always takes two: there is no stopping after one', () => {
      let s = table(gens);
      const c = card('chains');
      P(s, 0).hand = [c];
      s = applyAction(s, 'p0', { type: 'play', cardId: c.id });
      s = applyAction(s, 'p0', { type: 'choose', id: 'p1' });
      expect(s.prompt!.options!.map((o) => o.id)).toEqual(['p0', 'p2', 'p3', 'p4', 'back', 'recast']);
      s = applyAction(s, 'p0', { type: 'choose', id: 'back' });
      s = applyAction(s, 'p0', { type: 'choose', id: 'p2' });
      s = applyAction(s, 'p0', { type: 'choose', id: 'recast' });
      expect(me(s, 0).hand).toHaveLength(1);
      expect(chains(s)).toEqual([]);
    });

    it('with fewer than two to bind, it can only be traded', () => {
      let s = table(gens);
      for (const i of [1, 2, 3, 4]) P(s, i).fireChain = true;
      const c = card('chains');
      P(s, 0).hand = [c];
      s = applyAction(s, 'p0', { type: 'play', cardId: c.id });
      expect(s.prompt!.options!.map((o) => o.id)).toEqual(['recast']);
    });

    it('two pairs stay two chains: fire on one leaves the other alone', () => {
      let s = twoPairs();
      expect(chains(s)).toEqual(['p1,p2', 'p3,p4']);
      s = drive(strike(s, 0, 1, card('fireStrike', 'club')));
      expect(hurt(s)).toEqual([1, 2]);
      expect(chains(s)).toEqual(['p3,p4']);
    });

    it('binding a third to one of a pair puts all three on one chain', () => {
      let s = bindTwo(bindTwo(table(gens), 1, 2), 3, 2);
      expect(chains(s)).toEqual(['p1,p2,p3']);
      s = drive(strike(s, 0, 1, card('fireStrike', 'club')));
      expect(hurt(s)).toEqual([1, 2, 3]);
      expect(chains(s)).toEqual([]);
    });

    it('binding one of each pair makes them one chain', () => {
      const s = bindTwo(twoPairs(), 2, 3);
      expect(chains(s)).toEqual(['p1,p2,p3,p4']);
    });

    it('two on the same chain are let go; one left alone falls off, two left stay', () => {
      expect(chains(bindTwo(twoPairs(), 1, 2))).toEqual(['p3,p4']);
      expect(chains(bindTwo(bindTwo(bindTwo(table(gens), 1, 2), 2, 3), 1, 2))).toEqual([]);
      expect(chains(bindTwo(bindTwo(twoPairs(), 2, 3), 2, 3))).toEqual(['p1,p4']);
    });

    it('a death frees only the one bound to the dead', () => {
      let s = twoPairs();
      P(s, 1).hp = 1;
      P(s, 0).rangeBonus = 1; // เตียวเลี้ยว (Zhang Liao) is further off when hurt
      s = drive(strike(s, 0, 1, card('strike', 'club')));
      expect(me(s, 1).alive).toBe(false);
      expect(me(s, 2).chained).toBe(false);
      expect(chains(s)).toEqual(['p3,p4']);
    });

    it('a death in the middle leaves the rest of the chain together', () => {
      let s = bindTwo(bindTwo(table(gens), 2, 1), 1, 3);
      P(s, 1).hp = 1;
      P(s, 0).rangeBonus = 1; // เตียวเลี้ยว (Zhang Liao) is further off when hurt
      s = drive(strike(s, 0, 1, card('strike', 'club')));
      expect(chains(s)).toEqual(['p2,p3']);
    });

    it('everyone sees who is bound to whom', () => {
      expect(playerView(twoPairs(), 'p4').links).toEqual([['p1', 'p2'], ['p3', 'p4']]);
    });
  });
});

// ------------------------------------------------------------------ ขุนพลเทพ
describe('ขุนพลเทพ', () => {
  it('gods never become จอเจ๋า forms', () => {
    let s = table(['zuoci', 'zhangliao', 'guojia', 'xuchu']);
    s = nextTurnOf(s, 0);
    expect((me(s, 0).forms ?? []).some((g) => GENERALS[g].god)).toBe(false);
  });

  it('เล่าปี่เทพ: Shu damage gives swords; Guan Yu gives 2', () => {
    let s = table(['guanyu', 'liubeigod', 'caocao', 'zhaoyun']);
    s = strike(s, 0, 3);
    s = drive(s);
    expect(me(s, 1).tokens).toBe(2);
  });

  it('เล่าปี่เทพ: 1 sword cuts damage to anyone by 1', () => {
    let s = table(['caocao', 'liubeigod', 'zhangliao', 'guojia']);
    P(s, 1).tokens = 1;
    s = strike(s, 0, 1);
    s = drive(s, choose('p1', 'yes', 'มังกรหยกพิทักษ์'));
    expect(me(s, 1).hp).toBe(6);
    expect(me(s, 1).tokens).toBe(0);
  });

  it('เล่าปี่เทพ borrows กวนอูเทพ qi with his consent', () => {
    let s = table(['liubeigod', 'guanyugod', 'caocao', 'zhangliao']);
    P(s, 0).tokens = 4;
    P(s, 1).tokens = 2;
    P(s, 0).hp = 3;
    s = applyAction(s, 'p0', { type: 'skill', key: 'jadeSwords', cardIds: [] });
    s = drive(s, any(choose('p0', 'jade6'), choose('p1', 'yes', 'ใจเดียว')));
    expect(me(s, 1).tokens).toBe(0);
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 1);
    expect(me(s, 0).tokens).toBe(3); // each hit by a Shu general gives a sword back
  });

  it('กวนอูเทพ: qi on turn start, 3 qi make a strike unguardable', () => {
    let s = table(['zhangliao', 'guanyugod', 'caocao', 'guojia']);
    s = nextTurnOf(s, 1);
    expect(me(s, 1).tokens).toBe(1);
    P(s, 1).tokens = 3;
    P(s, 2).hand = [card('guard')];
    s = strike(s, 1, 2);
    s = drive(s, any(choose('p1', 'yes', 'ตั้งรับไม่ได้'), give('p2', [P(s, 2).hand[0]?.id ?? 0], 'guard')));
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 1);
  });

  it('โจโฉเทพ: seals for HP lost, redirect with 3', () => {
    let s = table(['zhangliao', 'caocaogod', 'guojia', 'xuchu']);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 1).tokens).toBe(1);
    P(s, 1).tokens = 3;
    s = strike(s, 0, 1);
    s = drive(s, choose('p1', 'p0', 'ทรยศ'));
    expect(me(s, 1).hp).toBe(5);
    expect(me(s, 0).hp).toBe(me(s, 0).maxHp - 1);
  });

  it('สุมาอี้เทพ: stars at turn end, more without striking', () => {
    let s = table(['simayigod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).hand = [];
    s = applyAction(s, 'p0', { type: 'endPlay' });
    s = drive(s);
    expect(me(s, 0).tokens).toBe(2);
  });

  it('ซุนกวนเทพ: kun cuts big hits, peng strikes harder', () => {
    let s = table(['zhangliao', 'sunquangod', 'guojia', 'xuchu']);
    expect(me(s, 1).godForm).toBe('kun');
    expect(distance(seatsOf(s), 'p0', 'p1')).toBe(2);
    P(s, 0).equip.horseMinus = card('swiftHorse');
    P(s, 0).poisoned = true;
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 1).hp).toBe(5); // 2 → 1
    s = table(['sunquangod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 3;
    s = applyAction(s, 'p0', { type: 'skill', key: 'kunpengRise', cardIds: [] });
    expect(me(s, 0).godForm).toBe('peng');
    expect(strikeLimit(me(s, 0))).toBe(2);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp - 2);
  });

  it('จิวยี่เทพ: fire chains spread fire damage', () => {
    let s = table(['zhouyugod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 2;
    s = applyAction(s, 'p0', { type: 'skill', key: 'chainShips', cardIds: [], target: 'p1' });
    s = applyAction(s, 'p0', { type: 'skill', key: 'chainShips', cardIds: [], target: 'p2' });
    s = strike(s, 0, 1, card('fireStrike', 'heart'));
    s = drive(s);
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 1);
    expect(me(s, 0).tokens).toBe(1); // a red card played
  });

  it('เตียวเสี้ยนเทพ: starts with 3 tails, cancels a hit with them', () => {
    let s = table(['zhangliao', 'diaochangod', 'guojia', 'xuchu']);
    expect(me(s, 1).tokens).toBe(3);
    s = strike(s, 0, 1);
    s = drive(s, choose('p1', 'yes', 'เก้าหาง'));
    expect(me(s, 1).hp).toBe(5);
    expect(me(s, 1).tokens).toBe(1); // +1 from the strike, −3
  });
});

// ------------------------------------------------------------------ every god skill, one by one
describe('ขุนพลเทพ: ทุกสกิล', () => {
  // --- เล่าปี่เทพ (Liu Bei, God)
  it('เล่าปี่เทพ สามพี่น้องร่วมสาบาน: 1 for any Shu damage, 2 for Zhang Fei, none for others, up to 6', () => {
    let s = table(['zhaoyun', 'liubeigod', 'caocao', 'zhangfei']);
    s = strike(s, 0, 3);
    s = drive(s);
    expect(me(s, 1).tokens).toBe(1);
    s.current = 3;
    s = strike(s, 3, 0);
    s = drive(s);
    expect(me(s, 1).tokens).toBe(3);
    s.current = 2;
    s = strike(s, 2, 3);
    s = drive(s);
    expect(me(s, 1).tokens).toBe(3); // Cao Cao is not Shu
    P(s, 1).tokens = 5;
    s.current = 3;
    s = strike(s, 3, 2);
    s = drive(s);
    expect(me(s, 1).tokens).toBe(6);
  });

  it('เล่าปี่เทพ วงกระบี่ 2: a strike at any range that does not count toward the turn’s strikes', () => {
    let s = table(['liubeigod', 'zhangliao', 'guojia', 'xuchu', 'caocao']);
    P(s, 0).tokens = 2;
    expect(distance(seatsOf(s), 'p0', 'p2')).toBeGreaterThan(1);
    s = applyAction(s, 'p0', { type: 'skill', key: 'jadeSwords', cardIds: [] });
    s = drive(s, any(choose('p0', 'jade2'), choose('p0', 'p2')));
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 1);
    expect(me(s, 0).strikesUsed).toBe(0);
    expect(me(s, 0).tokens).toBe(1); // 2 spent, then 1 back: he is Shu and dealt the damage
  });

  it('เล่าปี่เทพ วงกระบี่ 4: one player heals 1 and draws 2', () => {
    let s = table(['liubeigod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 4;
    P(s, 2).hp = 1;
    s = applyAction(s, 'p0', { type: 'skill', key: 'jadeSwords', cardIds: [] });
    s = drive(s, any(choose('p0', 'jade4'), choose('p0', 'p2')));
    expect(me(s, 2).hp).toBe(2);
    expect(me(s, 2).hand).toHaveLength(2);
    expect(me(s, 0).tokens).toBe(0);
  });

  it('เล่าปี่เทพ วงกระบี่ 4 as a peach: saves a dying player', () => {
    let s = table(['caocao', 'liubeigod', 'zhangliao', 'guojia']);
    P(s, 1).tokens = 4;
    P(s, 3).hp = 1;
    s = strike(s, 0, 3);
    s = drive(s, choose('p1', 'yes', 'ประทานพร'));
    expect(me(s, 3).alive).toBe(true);
    expect(me(s, 3).hp).toBe(1);
    expect(me(s, 3).hand).toHaveLength(2);
    expect(me(s, 1).tokens).toBe(0); // Cao Cao is Wei: no sword back
  });

  it('เล่าปี่เทพ วงกระบี่ 6: strikes everyone else; guards and armour still work', () => {
    let s = table(['liubeigod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 6;
    const g = card('guard');
    P(s, 2).hand = [g];
    P(s, 3).equip.armor = card('shieldArmor');
    s = applyAction(s, 'p0', { type: 'skill', key: 'jadeSwords', cardIds: [] });
    s = drive(s, any(choose('p0', 'jade6'), give('p2', [g.id])));
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp - 1);
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp);
  });

  it('เล่าปี่เทพ 👑 บัลลังก์มังกรหยก: only as ruler, a sword each time he is hurt', () => {
    let s = table(['caocao', 'liubeigod', 'zhangliao', 'guojia'], ['rebel', 'ruler', 'rebel', 'loyal']);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 1).tokens).toBe(1);
    s = table(['caocao', 'liubeigod', 'zhangliao', 'guojia'], ['ruler', 'loyal', 'rebel', 'spy']);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 1).tokens ?? 0).toBe(0);
  });

  it('เล่าปี่เทพ 👑 3 swords: a player throws a card of their choice from hand', () => {
    let s = table(['liubeigod', 'zhangliao', 'guojia', 'xuchu'], ['ruler', 'rebel', 'loyal', 'spy']);
    P(s, 0).tokens = 3;
    const a = card('strike');
    const b = card('guard');
    P(s, 1).hand = [a, b];
    s = applyAction(s, 'p0', { type: 'skill', key: 'jadeSwords', cardIds: [] });
    s = drive(s, any(choose('p0', 'jade3'), choose('p0', 'p1'), give('p1', [b.id])));
    expect(me(s, 1).hand.map((c) => c.id)).toEqual([a.id]);
    expect(s.discard.some((c) => c.id === b.id)).toBe(true);
    expect(me(s, 0).hand).toHaveLength(0); // thrown, not given
  });

  it('เล่าปี่เทพ 👑 5 swords: knocks off a piece of gear at any range', () => {
    let s = table(['liubeigod', 'zhangliao', 'guojia', 'xuchu', 'caocao'], ['ruler', 'rebel', 'loyal', 'spy', 'rebel']);
    P(s, 0).tokens = 5;
    P(s, 2).equip.weapon = card('longSpear');
    s = applyAction(s, 'p0', { type: 'skill', key: 'jadeSwords', cardIds: [] });
    s = drive(s, any(choose('p0', 'jade5'), choose('p0', 'p2')));
    expect(me(s, 2).equip.weapon).toBeUndefined();
    expect(me(s, 0).tokens).toBe(0);
  });

  // --- กวนอูเทพ (Guan Yu, God)
  it('กวนอูเทพ สั่งสมปราณ: qi for dealing damage and for a strike that was guarded', () => {
    let s = table(['guanyugod', 'zhangliao', 'guojia', 'xuchu']);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 0).tokens).toBe(1);
    const g = card('guard');
    P(s, 1).hand = [g];
    s = strike(s, 0, 1);
    s = drive(s, give('p1', [g.id]));
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp - 1);
    expect(me(s, 0).tokens).toBe(2);
  });

  it('กวนอูเทพ ง้าว: 2 qi stand in for a guard', () => {
    let s = table(['zhangliao', 'guanyugod', 'guojia', 'xuchu']);
    P(s, 1).tokens = 2;
    s = strike(s, 0, 1);
    expect(s.prompt).toMatchObject({ player: 'p1', reason: expect.stringContaining('ใช้ปราณ 2 อัน') });
    expect(s.prompt!.options![0].label).toContain('2 อัน');
    s = drive(s, choose('p1', 'yes', 'แทนการ์ดตั้งรับ'));
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp);
    expect(me(s, 1).tokens).toBe(0);
  });

  it('กวนอูเทพ ทุ่มน้ำท่วมเจ็ดทัพ: 5 qi, everyone else loses 1 life and throws 2 cards, worn gear too', () => {
    let s = table(['guanyugod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 4;
    expect(() => applyAction(s, 'p0', { type: 'skill', key: 'sevenArmies', cardIds: [] })).toThrow();
    P(s, 0).tokens = 5;
    const mine = card('feast');
    P(s, 0).hand = [mine];
    const h1 = [card('strike'), card('guard'), card('elixir')];
    const h2 = [card('strike')];
    const bow = card('greatBow');
    P(s, 1).hand = h1;
    P(s, 2).hand = h2;
    P(s, 2).equip.weapon = bow;
    P(s, 3).hand = [];
    s = applyAction(s, 'p0', { type: 'skill', key: 'sevenArmies', cardIds: [] });
    s = drive(s, any(give('p1', [h1[0].id, h1[1].id]), give('p2', [h2[0].id, bow.id])));
    expect(me(s, 0).tokens).toBe(0); // losing life is not damage he dealt
    expect(me(s, 0)).toMatchObject({ hp: me(s, 0).maxHp, hand: [mine] });
    for (const i of [1, 2, 3]) expect(me(s, i).hp).toBe(me(s, i).maxHp - 1);
    expect(me(s, 1).hand.map((c) => c.id)).toEqual([h1[2].id]);
    expect(me(s, 2).hand).toHaveLength(0);
    expect(me(s, 2).equip.weapon).toBeUndefined();
  });

  it('กวนอูเทพ ใจเดียวกับพี่ใหญ่: without his consent Liu Bei cannot use the qi', () => {
    let s = table(['liubeigod', 'guanyugod', 'caocao', 'zhangliao']);
    P(s, 0).tokens = 4;
    P(s, 1).tokens = 2;
    s = applyAction(s, 'p0', { type: 'skill', key: 'jadeSwords', cardIds: [] });
    s = drive(s, choose('p0', 'jade6'));
    expect(me(s, 1).tokens).toBe(2);
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp);
  });

  // --- โจโฉเทพ (Cao Cao, God)
  it('โจโฉเทพ ทมิฬครองแผ่นดิน: from 3 seals on, keeps the card that hurt him', () => {
    let s = table(['zhangliao', 'caocaogod', 'guojia', 'xuchu']);
    P(s, 1).tokens = 2;
    const c = card('strike');
    s = strike(s, 0, 1, c);
    s = drive(s);
    expect(me(s, 1).tokens).toBe(3);
    expect(me(s, 1).hand.map((x) => x.id)).toContain(c.id);
  });

  it('โจโฉเทพ รวบรวมคนเก่งใต้หล้า: 2 seals when anyone dies; from 4 on, takes 2 of the dead player’s cards', () => {
    let s = table(['caocaogod', 'guanyu', 'guojia', 'xuchu'], ['ruler', 'rebel', 'loyal', 'rebel']);
    P(s, 0).tokens = 2;
    P(s, 1).hp = 1;
    const loot = [card('guard'), card('elixir'), card('strike')];
    P(s, 1).hand = [...loot];
    s = strike(s, 0, 1);
    s = drive(s, give('p0', [loot[0].id, loot[1].id], 'cards'));
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 0).tokens).toBe(4);
    expect(me(s, 0).hand.map((c) => c.id)).toEqual(expect.arrayContaining([loot[0].id, loot[1].id]));
  });

  it('โจโฉเทพ 👑 ทรราชไม่มีวันตาย: 6 seals bring him back to 1, hurt the killer, draw 2', () => {
    let s = table(['zhangliao', 'caocaogod', 'guojia', 'xuchu'], ['rebel', 'ruler', 'loyal', 'spy']);
    P(s, 1).tokens = 6;
    P(s, 1).hp = 1;
    s = strike(s, 0, 1);
    s = drive(s, choose('p1', 'yes', 'ทรราช'));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 1).hand.length).toBeGreaterThanOrEqual(2);
    expect(me(s, 0).hp).toBe(me(s, 0).maxHp - 1);
  });

  // --- สุมาอี้เทพ (Sima Yi, God)
  it('สุมาอี้เทพ อดทนรอวัน: only 1 star in a turn he struck', () => {
    let s = table(['simayigod', 'zhangliao', 'guojia', 'xuchu']);
    s = strike(s, 0, 1);
    s = drive(s);
    P(s, 0).hand = [];
    s = applyAction(s, 'p0', { type: 'endPlay' });
    s = drive(s);
    expect(me(s, 0).tokens).toBe(1);
  });

  it('สุมาอี้เทพ ลิขิตชะตาฟ้า: 2 stars pick a judgment card from the top 3', () => {
    let s = table(['simayigod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 2;
    P(s, 1).delayed = [card('confine')];
    const heart = card('strike', 'heart', 9);
    stack(s, heart, card('strike', 'club', 3), card('strike', 'spade', 4));
    s = nextTurnOf(s, 1, give('p0', [heart.id], 'cards'));
    expect(me(s, 0).tokens).toBe(2); // +2 at the end of his own turn, −2 here
    expect(s.discard.some((c) => c.id === heart.id)).toBe(true);
    expect(me(s, 1).skipPlay ?? false).toBe(false); // a heart frees him
  });

  it('สุมาอี้เทพ หมาป่าเหลียวหลัง: 3 stars take a card from whoever hurt him', () => {
    let s = table(['zhangliao', 'simayigod', 'guojia', 'xuchu']);
    P(s, 1).tokens = 3;
    const w = card('longSpear');
    P(s, 0).equip.weapon = w;
    s = strike(s, 0, 1);
    s = drive(s, choose('p1', 'eq:weapon', 'หมาป่า'));
    expect(me(s, 0).equip.weapon).toBeUndefined();
    expect(me(s, 1).hand.map((c) => c.id)).toContain(w.id);
    expect(me(s, 1).tokens).toBe(0);
  });

  it('สุมาอี้เทพ รัฐประหารสุสานเกาผิง: 7 stars take everything a player holds, and 1 life; once a game', () => {
    let s = table(['simayigod', 'zhangliao', 'guojia', 'xuchu', 'caocao']);
    P(s, 0).tokens = 7;
    P(s, 2).hand = [card('strike'), card('guard')];
    P(s, 2).equip.armor = card('shieldArmor');
    s = applyAction(s, 'p0', { type: 'skill', key: 'gaopingCoup', cardIds: [], target: 'p2' });
    s = drive(s);
    expect(me(s, 0).hand).toHaveLength(3);
    expect(me(s, 2).hand).toHaveLength(0);
    expect(me(s, 2).equip.armor).toBeUndefined();
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 1);
    P(s, 0).tokens = 7;
    expect(activeSkills(me(s, 0), s.players).some((x) => x.key === 'gaopingCoup')).toBe(false);
  });

  // --- ซุนกวนเทพ (Sun Quan, God)
  it('ซุนกวนเทพ kun: a storm for being hurt, for guarding, and for his strike being guarded', () => {
    let s = table(['zhangliao', 'sunquangod', 'guojia', 'xuchu']);
    P(s, 0).equip.horseMinus = card('swiftHorse');
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 1).tokens).toBe(1);
    const g = card('guard');
    P(s, 1).hand = [g];
    s = strike(s, 0, 1);
    s = drive(s, give('p1', [g.id]));
    expect(me(s, 1).tokens).toBe(2);
    s.current = 1;
    const g2 = card('guard');
    P(s, 2).hand = [g2];
    s = strike(s, 1, 2);
    s = drive(s, give('p2', [g2.id]));
    expect(me(s, 1).tokens).toBe(3);
  });

  it('ซุนกวนเทพ peng: draws on damage, no new storms, loses one at turn end and falls back to kun at 0', () => {
    let s = table(['sunquangod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 4;
    s = applyAction(s, 'p0', { type: 'skill', key: 'kunpengRise', cardIds: [] });
    expect(me(s, 0).tokens).toBe(1);
    s = strike(s, 0, 1);
    s = drive(s);
    expect(me(s, 0).hand).toHaveLength(1); // drew 1
    expect(me(s, 0).tokens).toBe(1);
    P(s, 0).hand = [];
    s = applyAction(s, 'p0', { type: 'endPlay' });
    s = drive(s);
    expect(me(s, 0).tokens).toBe(0);
    expect(me(s, 0).godForm).toBe('kun');
  });

  it('ซุนกวนเทพ คุนเผิงทะยานฟ้า: may turn back into kun for free at turn start', () => {
    let s = table(['zhangliao', 'sunquangod', 'guojia', 'xuchu']);
    P(s, 1).godForm = 'peng';
    P(s, 1).tokens = 3;
    s = nextTurnOf(s, 1, choose('p1', 'yes', 'ร่างคุน'));
    expect(me(s, 1).godForm).toBe('kun');
    expect(me(s, 1).tokens).toBe(3);
  });

  it('ซุนกวนเทพ พายุใหญ่ทะเลใต้: black loses 1 life, red throws a card', () => {
    let s = table(['sunquangod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 6;
    P(s, 2).hand = [card('strike')];
    // judged in seat order: p1, p2, p3 (the last card given is revealed first)
    stack(s, card('guard', 'club'), card('guard', 'heart'), card('guard', 'spade'));
    s = applyAction(s, 'p0', { type: 'skill', key: 'southStorm', cardIds: [] });
    s = drive(s);
    expect(me(s, 0).tokens).toBe(0);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp - 1);
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp);
    expect(me(s, 2).hand).toHaveLength(0);
    expect(me(s, 3).hp).toBe(me(s, 3).maxHp - 1);
  });

  // --- จิวยี่เทพ (Zhou Yu, God)
  it('จิวยี่เทพ เพลงพิณเพลิง: a feather per red card played, at most 3 a turn', () => {
    let s = table(['zhouyugod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).hp = 1;
    for (let i = 0; i < 4; i++) {
      const e = card('elixir', 'heart');
      P(s, 0).hand.push(e);
      P(s, 0).hp = 1;
      s = applyAction(s, 'p0', { type: 'play', cardId: e.id });
      s = drive(s);
    }
    expect(me(s, 0).tokens).toBe(3);
  });

  it('จิวยี่เทพ เผาทัพผาแดง: 2 feathers burn everyone in a fire chain, then the chains drop', () => {
    let s = table(['zhouyugod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 1;
    expect(() => applyAction(s, 'p0', { type: 'skill', key: 'redCliffBurn', cardIds: [] })).toThrow();
    P(s, 0).tokens = 2;
    P(s, 1).fireChain = true;
    P(s, 3).fireChain = true;
    P(s, 1).hand = [card('guard')];
    s = applyAction(s, 'p0', { type: 'skill', key: 'redCliffBurn', cardIds: [] });
    s = drive(s);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp - 1); // can't be guarded
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp);
    expect(me(s, 3).hp).toBe(me(s, 3).maxHp - 1);
    expect(s.players.some((p) => p.fireChain)).toBe(false);
    expect(me(s, 0).tokens).toBe(0);
  });

  it('จิวยี่เทพ เพลงพิณเพลิง: red cards in answer count too, in others\' turns, up to 5 feathers', () => {
    let s = table(['zhangliao', 'zhouyugod', 'guojia', 'xuchu']);
    const guardWith = (suit: 'heart' | 'spade') => {
      const g = card('guard', suit);
      P(s, 1).hand = [g];
      s = drive(strike(s, 0, 1), give('p1', [g.id], 'guard'));
      return me(s, 1).tokens ?? 0;
    };
    expect(guardWith('spade')).toBe(0);
    expect([1, 2, 3, 4].map(() => guardWith('heart'))).toEqual([1, 2, 3, 3]); // 3 in one turn
    P(s, 1).turnUsed = [];
    expect([1, 2, 3].map(() => guardWith('heart'))).toEqual([4, 5, 5]); // 5 at most
  });

  it.each([
    [1, 1],
    [3, 3],
    [5, 5],
  ])('จิวยี่เทพ หงส์คืนชีพจากเถ้า: %i feathers bring back %i life, once a game', (feathers, life) => {
    let s = table(['zhangliao', 'zhouyugod', 'guojia', 'xuchu']);
    const die = (n: number, answer = 'yes') => {
      P(s, 1).tokens = n;
      P(s, 1).hp = 1;
      s = drive(strike(s, 0, 1), choose('p1', answer, 'หงส์คืนชีพ'));
    };
    die(feathers);
    expect(me(s, 1)).toMatchObject({ alive: true, hp: life, tokens: 0 });
    die(5);
    expect(me(s, 1).alive).toBe(false);
  });

  it('จิวยี่เทพ หงส์คืนชีพจากเถ้า: nothing without a feather; saying no leaves the elixirs to save him', () => {
    let s = table(['zhangliao', 'zhouyugod', 'guojia', 'xuchu']);
    const e = card('elixir', 'spade');
    P(s, 1).hp = 1;
    P(s, 1).tokens = 4;
    P(s, 1).hand = [e];
    s = drive(strike(s, 0, 1), any(choose('p1', 'no', 'หงส์คืนชีพ'), give('p1', [e.id], 'elixir')));
    expect(me(s, 1)).toMatchObject({ alive: true, hp: 1, tokens: 4 });
    expect(me(s, 1).gameUsed).not.toContain('phoenixRebirth');
    P(s, 1).tokens = 0;
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).alive).toBe(false);
  });

  // --- ลิโป้เทพ (Lü Bu, God)
  it('ลิโป้เทพ ศักดิ์ศรีอันดับหนึ่ง: starts with 2 rage, one more for dealing damage and for taking it', () => {
    let s = table(['zhangliao', 'lubugod', 'guojia', 'xuchu']);
    expect(me(s, 1).tokens).toBe(2);
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).tokens).toBe(3);
    s = table(['lubugod', 'zhangliao', 'guojia', 'xuchu']);
    s = drive(strike(s, 0, 1));
    expect(me(s, 0).tokens).toBe(3);
  });

  it.each([
    [1, 0],
    [2, 1],
  ])('ลิโป้เทพ ทวนกรีดนภา: with %i rage, one guard card leaves %i damage', (rage, lost) => {
    let s = table(['lubugod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = rage;
    const g = card('guard');
    P(s, 1).hand = [g];
    s = strike(s, 0, 1);
    s = drive(s, (st) => (st.prompt?.player === 'p1' && st.prompt.kind === 'guard' && me(st, 1).hand.length ? { type: 'respond', cardIds: [g.id] } : undefined));
    expect(me(s, 1).hand).toHaveLength(0);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp - lost);
  });

  it('ลิโป้เทพ ทวนกรีดนภา: challenges at any distance, the other goes first, rage stands in for a strike, once a turn', () => {
    let s = table(['lubugod', 'zhangliao', 'guojia', 'xuchu', 'caocao', 'zhenji']);
    P(s, 0).tokens = 5;
    const k = card('strike');
    P(s, 3).hand = [k];
    s = applyAction(s, 'p0', { type: 'skill', key: 'skyHalberd', cardIds: [], target: 'p3' });
    expect(me(s, 0).tokens).toBe(3);
    expect(s.prompt).toMatchObject({ player: 'p3', kind: 'strike' });
    expect(s.prompt!.pay).toBeUndefined(); // only he may pay with rage
    expect(() => applyAction(s, 'p3', { type: 'respond', cardIds: [], pay: true })).toThrow();
    s = applyAction(s, 'p3', { type: 'respond', cardIds: [k.id] });
    expect(s.prompt).toMatchObject({ player: 'p0', kind: 'strike' });
    expect(s.prompt!.pay).toBeTruthy();
    s = applyAction(s, 'p0', { type: 'respond', cardIds: [], pay: true });
    expect(me(s, 0).tokens).toBe(2);
    expect(s.prompt).toMatchObject({ player: 'p3', kind: 'strike' });
    s = drive(applyAction(s, 'p3', { type: 'respond', cardIds: [] }));
    expect(me(s, 3).hp).toBe(me(s, 3).maxHp - 1);
    expect(me(s, 0).tokens).toBe(3); // the damage he dealt
    expect(me(s, 0).strikesUsed).toBe(0);
    expect(() => applyAction(s, 'p0', { type: 'skill', key: 'skyHalberd', cardIds: [], target: 'p1' })).toThrow();
  });

  it('ลิโป้เทพ ทวนกรีดนภา: with no rage and no strike left he loses the challenge', () => {
    let s = table(['lubugod', 'zhangliao', 'guojia', 'xuchu']);
    const k = card('strike');
    P(s, 1).hand = [k];
    s = applyAction(s, 'p0', { type: 'skill', key: 'skyHalberd', cardIds: [], target: 'p1' });
    s = applyAction(s, 'p1', { type: 'respond', cardIds: [k.id] });
    expect(s.prompt!.pay).toBeUndefined();
    expect(() => applyAction(s, 'p0', { type: 'respond', cardIds: [], pay: true })).toThrow();
    s = drive(applyAction(s, 'p0', { type: 'respond', cardIds: [] }));
    expect(me(s, 0).hp).toBe(me(s, 0).maxHp - 1);
    expect(me(s, 0).tokens).toBe(1);
  });

  it.each([
    ['yes', 1],
    ['no', 0],
  ])('ลิโป้เทพ ทวนกรีดนภา: having guarded, he may strike back for 1 rage (%s)', (answer, lost) => {
    // p2 reaches p0 with a bow; p0 could not reach back without the skill
    let s = table(['zhangliao', 'guojia', 'lubugod', 'xuchu', 'caocao']);
    P(s, 0).equip.weapon = card('greatBow');
    const g = card('guard');
    P(s, 2).hand = [g];
    s = strike(s, 0, 2);
    s = drive(s, any(give('p2', [g.id], 'guard'), choose('p2', answer, 'ทวนกรีดนภา')));
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp);
    expect(me(s, 0).hp).toBe(me(s, 0).maxHp - lost);
    expect(me(s, 2).tokens).toBe(2); // yes: 1 spent, then 1 back for the damage
  });

  it('ลิโป้เทพ ทวนกรีดนภา: strikes back at the same player once a round, at others still', () => {
    let s = table(['zhangliao', 'lubugod', 'guojia', 'xuchu']);
    /** p`from` strikes him, he guards; was the strike back offered (and taken, if so)? */
    const hit = (from: number, answer = 'yes') => {
      let offered = false;
      const g = card('guard');
      P(s, 1).hand = [g];
      P(s, 1).tokens = 4;
      P(s, from).equip.weapon = card('greatBow');
      s.current = from;
      P(s, from).strikesUsed = 0;
      s = drive(
        strike(s, from, 1),
        any((st) => ((offered ||= !!st.prompt?.options?.some((o) => o.label.includes('โจมตีกลับ'))), undefined), give('p1', [g.id], 'guard'), choose('p1', answer, 'ทวนกรีดนภา')),
      );
      return offered;
    };
    expect(hit(0, 'no')).toBe(true);
    expect(hit(0)).toBe(true); // saying no did not use it up
    expect(me(s, 0).hp).toBe(me(s, 0).maxHp - 1);
    expect(hit(0)).toBe(false);
    expect(me(s, 0).hp).toBe(me(s, 0).maxHp - 1);
    expect(hit(3)).toBe(true); // someone else
    expect(hit(3)).toBe(false);
    s.current = 0;
    s = nextTurnOf(s, 1); // his next turn begins a new round
    expect(hit(0)).toBe(true);
  });

  it('ลิโป้เทพ ทวนกรีดนภา: nothing is offered when the strike got through, or with no rage', () => {
    for (const rage of [0, 3]) {
      let s = table(['zhangliao', 'lubugod', 'guojia', 'xuchu']);
      P(s, 1).tokens = rage;
      const g = card('guard');
      if (!rage) P(s, 1).hand = [g];
      let offered = false;
      s = drive(strike(s, 0, 1), any((st) => ((offered ||= !!st.prompt?.options && !!st.prompt.reason?.includes('ทวนกรีดนภา')), undefined), rage ? () => undefined : give('p1', [g.id], 'guard')));
      expect(offered).toBe(false);
    }
  });

  it('ลิโป้เทพ ⭐ เทพพิโรธ: 1 damage to everyone else, then they all choose two cards to throw at once', () => {
    let s = table(['lubugod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 5;
    expect(() => applyAction(s, 'p0', { type: 'skill', key: 'godWrath', cardIds: [] })).toThrow();
    P(s, 0).tokens = 6;
    const mine = card('feast');
    P(s, 0).hand = [mine];
    const h1 = [card('guard'), card('strike'), card('elixir')];
    const h3 = [card('strike')];
    const bow = card('greatBow');
    P(s, 1).hand = h1;
    P(s, 2).hand = [];
    P(s, 3).hand = h3;
    P(s, 3).equip.weapon = bow;
    s = applyAction(s, 'p0', { type: 'skill', key: 'godWrath', cardIds: [] });
    for (let n = 0; n < 20 && !s.prompt?.reason?.includes('เทพพิโรธ'); n++) s = applyAction(s, s.prompt!.player, { type: 'respond', cardIds: [] });
    for (const i of [1, 2, 3]) expect(me(s, i).hp).toBe(me(s, i).maxHp - 1);
    expect(s.prompt!.group!.filter((x) => x !== 'p2').sort()).toEqual(['p1', 'p3']);
    s = applyAction(s, 'p3', { type: 'respond', cardIds: [h3[0].id, bow.id] }); // worn gear will do
    s = applyAction(s, 'p1', { type: 'respond', cardIds: [h1[0].id, h1[1].id] });
    s = drive(s);
    expect(me(s, 1).hand.map((c) => c.id)).toContain(h1[2].id);
    expect(me(s, 1).hand.map((c) => c.id)).not.toContain(h1[0].id);
    expect(me(s, 3).equip.weapon).toBeUndefined();
    expect(me(s, 0).hp).toBe(me(s, 0).maxHp);
    expect(me(s, 0).hand.map((c) => c.id)).toEqual([mine.id]);
    expect(me(s, 0).tokens).toBe(3); // one for each player hurt
  });

  it.each([
    ['rage', 2, 1, 0],
    ['hp', 2, 2, 1],
    ['hp', 0, 0, 1], // no rage: only life is offered
  ])('ลิโป้เทพ ⚠️ ไม่ถนัดกลอุบาย: a tactic that works at once costs 1 rage or 1 life (%s, holding %i)', (pay, rage, left, lost) => {
    let s = table(['lubugod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = rage;
    const l = card('supply');
    P(s, 0).hand = [l];
    s = applyAction(s, 'p0', { type: 'play', cardId: l.id });
    expect(s.prompt!.options!.map((o) => o.id)).toEqual(rage ? ['rage', 'hp'] : ['hp']);
    s = drive(s, choose('p0', pay));
    expect(me(s, 0).tokens).toBe(left); // losing life this way earns no rage
    expect(me(s, 0).hp).toBe(me(s, 0).maxHp - lost);
    expect(me(s, 0).hand).toHaveLength(2); // the card still does its work
  });

  it('ลิโป้เทพ ⚠️ ไม่ถนัดกลอุบาย: ยับยั้ง costs too; delayed tactics, strikes and his own skills are free', () => {
    let s = table(['lubugod', 'zhangliao', 'guojia', 'xuchu']);
    const l = card('lightning');
    P(s, 0).hand = [l];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: l.id }));
    expect(me(s, 0)).toMatchObject({ tokens: 2, hp: me(s, 0).maxHp });
    expect(me(s, 0).delayed).toHaveLength(1);
    s = drive(applyAction(s, 'p0', { type: 'skill', key: 'skyHalberd', cardIds: [], target: 'p1' }));
    expect(me(s, 0)).toMatchObject({ tokens: 1, hp: me(s, 0).maxHp }); // 2 for the skill, 1 back for the damage
    s = table(['zhangliao', 'lubugod', 'guojia', 'xuchu']);
    const r = card('sabotage');
    const n = card('nullify');
    P(s, 0).hand = [r];
    P(s, 1).hand = [n, card('feast')];
    s = applyAction(s, 'p0', { type: 'play', cardId: r.id, target: 'p1' });
    s = drive(s, any((st) => (st.prompt?.kind === 'nullify' && st.prompt.group?.includes('p1') && me(st, 1).hand.length === 2 ? { type: 'respond', cardIds: [n.id] } : undefined), choose('p1', 'rage')));
    expect(me(s, 1).tokens).toBe(1);
    expect(me(s, 1).hand).toHaveLength(1);
  });

  // --- เตียวเสี้ยนเทพ (Diaochan, God)
  it('เตียวเสี้ยนเทพ เสน่ห์ล่มเมือง: a tail when a man uses a tactic on her, and when a man dies', () => {
    let s = table(['zhangliao', 'diaochangod', 'guojia', 'xuchu'], ['rebel', 'loyal', 'ruler', 'rebel']);
    const r = card('sabotage');
    P(s, 0).hand = [r];
    P(s, 1).hand = [card('strike')];
    s = applyAction(s, 'p0', { type: 'play', cardId: r.id, target: 'p1' });
    s = drive(s);
    expect(me(s, 1).tokens).toBe(4);
    P(s, 3).hp = 1;
    s = strike(s, 0, 3);
    s = drive(s);
    expect(me(s, 3).alive).toBe(false);
    expect(me(s, 1).tokens).toBe(5);
  });

  it('เตียวเสี้ยนเทพ ยุแยงสองพยัคฆ์: two men trade strikes, she picks who goes first, the winner pays her', () => {
    let s = table(['diaochangod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 4;
    const a = card('strike');
    const gift = card('guard');
    P(s, 1).hand = [a, gift];
    P(s, 2).hand = [];
    s = applyAction(s, 'p0', { type: 'skill', key: 'twoTigers', cardIds: [], target: 'p1' });
    s = drive(s, any(choose('p0', 'p2'), choose('p0', 'p1', 'ออกการ์ดโจมตีก่อน'), give('p1', [a.id]), give('p1', [gift.id])));
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 1);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp);
    expect(me(s, 0).hand.map((c) => c.id)).toContain(gift.id);
    expect(me(s, 0).tokens).toBe(0);
  });

  it('เตียวเสี้ยนเทพ เก้าหางคืนร่าง: 9 tails, a man hands over his whole hand and draws 1', () => {
    let s = table(['diaochangod', 'zhangliao', 'guojia', 'xuchu']);
    P(s, 0).tokens = 9;
    P(s, 2).hand = [card('strike'), card('guard'), card('elixir')];
    s = applyAction(s, 'p0', { type: 'skill', key: 'nineTails', cardIds: [], target: 'p2' });
    s = drive(s);
    expect(me(s, 0).hand).toHaveLength(3);
    expect(me(s, 2).hand).toHaveLength(1);
    expect(me(s, 0).tokens).toBe(0);
  });
});

// ------------------------------------------------------------------ เตียวหยุน (Zhao Yun)
describe('เตียวหยุน', () => {
  const yun = (...rest: string[]) => table(['zhaoyungod', ...(rest.length ? rest : ['caocao', 'zhangliao', 'guojia'])]);
  const foe = () => table(['caocao', 'zhaoyungod', 'zhangliao', 'guojia']);

  it('เฉียดตายไม่หวั่น: a red draw saves him, then surviving draws another', () => {
    let s = foe();
    me(s, 1).hp = 1;
    const red = card('strike', 'heart');
    const next = card('strike', 'spade');
    stack(s, next, red);
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 1).hand.map((c) => c.id)).toEqual([red.id, next.id]);
  });

  it('เฉียดตายไม่หวั่น: a black draw does not heal, but the card can be used to live', () => {
    let s = foe();
    me(s, 1).hp = 1;
    stack(s, card('strike', 'spade'));
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).alive).toBe(false);

    s = foe();
    me(s, 1).hp = 1;
    const heart = card('strike', 'heart');
    me(s, 1).hand = [heart];
    stack(s, card('guard', 'spade'), card('strike', 'spade'));
    s = drive(strike(s, 0, 1), any(give('p1', [heart.id], 'elixir')));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 1).hand).toHaveLength(2);
  });

  it('เฉียดตายไม่หวั่น: one red card is not enough at -1', () => {
    let s = foe();
    me(s, 1).hp = 1;
    P(s, 0).bonusDmg = 1;
    stack(s, card('strike', 'heart'));
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).alive).toBe(false);
  });

  it('เฉียดตายไม่หวั่น: holds 2 more cards than his life', () => {
    const s = yun();
    expect(handLimit(me(s, 0), s.players)).toBe(4);
    me(s, 0).hp = 1;
    expect(handLimit(me(s, 0), s.players)).toBe(3);
  });

  it('สี่วิถีทวนเงิน: ♦ is a fire strike that uses the quota', () => {
    let s = yun();
    const a = card('guard', 'diamond');
    const b = card('guard', 'diamond');
    me(s, 0).hand = [a, b];
    s = useSkill(s, 0, 'spearFire', [a.id], 1);
    s = drive(s);
    expect(me(s, 1).hp).toBe(GENERALS.caocao.hp - 1);
    expect(s.log.some((l) => JSON.stringify(l).includes('(ไฟ)'))).toBe(true);
    expect(me(s, 0).strikesUsed).toBe(1);
    expect(() => useSkill(s, 0, 'spearFire', [b.id], 1)).toThrow();
  });

  it('สี่วิถีทวนเงิน: ♥ is an elixir for himself or someone else; other suits are refused', () => {
    let s = yun();
    me(s, 0).hp = 1;
    me(s, 1).hp = 2;
    const [a, b, c] = [card('strike', 'heart'), card('guard', 'heart'), card('guard', 'diamond')];
    me(s, 0).hand = [a, b, c];
    expect(() => useSkill(s, 0, 'spearElixir', [c.id], 0)).toThrow();
    s = drive(useSkill(s, 0, 'spearElixir', [a.id], 0));
    expect(me(s, 0).hp).toBe(2);
    s = drive(useSkill(s, 0, 'spearElixir', [b.id], 1));
    expect(me(s, 1).hp).toBe(3);
  });

  it('สี่วิถีทวนเงิน + ดำฟื้น: ♣ guards, and the black card heals 1', () => {
    let s = foe();
    me(s, 1).hp = 1;
    const club = card('strike', 'club');
    me(s, 1).hand = [club];
    s = drive(strike(s, 0, 1), any(give('p1', [club.id], 'guard')));
    expect(me(s, 1).hp).toBe(2);
    expect(me(s, 1).hand).toHaveLength(0);
  });

  it('สี่วิถีทวนเงิน: ♠ is not a guard', () => {
    let s = foe();
    const spade = card('strike', 'spade');
    me(s, 1).hand = [spade];
    s = strike(s, 0, 1);
    expect(s.prompt?.kind).toBe('guard');
    expect(() => applyAction(s, 'p1', { type: 'respond', cardIds: [spade.id] })).toThrow();
  });

  it('สี่วิถีทวนเงิน + ดำฟื้น: ♠ nullifies a tactic, and heals 1', () => {
    let s = foe();
    me(s, 1).hp = 1;
    const spade = card('guard', 'spade');
    const keep = card('strike', 'heart');
    me(s, 1).hand = [spade, keep];
    const raid = card('raid', 'spade');
    me(s, 0).hand = [raid];
    s = applyAction(s, 'p0', { type: 'play', cardId: raid.id, target: 'p1' });
    s = applyAction(s, 'p1', { type: 'respond', cardIds: [spade.id], ask: s.prompt?.ask });
    s = drive(s);
    expect(me(s, 1).hp).toBe(2);
    expect(me(s, 1).hand.map((c) => c.id)).toEqual([keep.id]);
  });

  it('สี่วิถีทวนเงิน: ♦ answers a duel as a strike', () => {
    let s = foe();
    const dia = card('guard', 'diamond');
    me(s, 1).hand = [dia];
    const duel = card('duel', 'spade');
    me(s, 0).hand = [duel];
    s = applyAction(s, 'p0', { type: 'play', cardId: duel.id, target: 'p1' });
    s = drive(s, any(give('p1', [dia.id], 'strike')));
    expect(me(s, 1).hp).toBe(2);
    expect(me(s, 0).hp).toBe(GENERALS.caocao.hp - 1);
  });

  it('แดงทลาย: picks anyone, then a face-down card; the backs say nothing about the cards', () => {
    let s = yun();
    const mine = card('strike', 'heart');
    const theirs = [card('guard', 'spade'), card('elixir', 'heart'), card('raid', 'club')];
    me(s, 0).hand = [mine];
    me(s, 2).hand = theirs;
    s = strike(s, 0, 1, mine);
    // asked before the target answers the strike, and only about people who hold cards
    expect(s.prompt?.options?.map((o) => o.id)).toEqual(['p2', 'no']);
    s = applyAction(s, 'p0', { type: 'choose', id: 'p2' });
    expect(s.prompt?.backs).toBe(true);
    expect(s.prompt?.options).toHaveLength(3);
    for (const c of theirs) expect(JSON.stringify(playerView(s, 'p0'))).not.toContain(`"id":${c.id},`);
    s = applyAction(s, 'p0', { type: 'choose', id: 'back:1' });
    expect(me(s, 2).hand).toHaveLength(2);
    expect(s.prompt).toMatchObject({ player: 'p1', kind: 'guard' });
  });

  it('แดงทลาย: the destroyed card is shown to its owner; everyone else, the attacker too, gets a card back', () => {
    let s = table(['zhaoyungod', 'caocao', 'xuchu', 'machao']);
    const lost = card('nullify', 'spade', 11);
    me(s, 2).hand = [lost];
    s = drive(strike(s, 0, 1, card('strike', 'heart')), any(choose('p0', 'p2', 'แดงทลาย'), choose('p0', 'back:0', 'แดงทลาย')));
    const seen = (id: string) => playerView(s, id).fx.filter((e) => e.kind === 'destroy');
    expect(seen('p2')).toEqual([expect.objectContaining({ from: 'p0', to: 'p2', label: 'แดงทลาย', card: expect.objectContaining({ id: lost.id, def: 'nullify' }) })]);
    for (const id of ['p0', 'p1', 'p3']) expect(seen(id).map((e) => e.card)).toEqual([undefined]);
    expect(JSON.stringify(publicView(s).fx.filter((e) => e.kind === 'destroy'))).not.toContain('nullify');
  });

  it('แดงทลาย: may be declined, and works outside his turn', () => {
    let s = foe();
    me(s, 1).hp = 1;
    const g = card('guard', 'heart');
    me(s, 1).hand = [g];
    me(s, 0).hand = [card('guard'), card('guard')];
    s = drive(strike(s, 0, 1), any(give('p1', [g.id], 'guard'), choose('p1', 'p0', 'แดงทลาย')));
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 0).hand).toHaveLength(1);
  });

  it('แดงทลาย: once a round, counting only the time it was used; a new round from his next turn', () => {
    let s = yun();
    /** Plays a red supply; was he asked whose card to throw? */
    const red = (answer: string) => {
      const c = card('supply', 'heart');
      me(s, 0).hand = [c];
      me(s, 2).hand = [card('guard'), card('guard')];
      let asked = false;
      s = drive(applyAction(s, 'p0', { type: 'play', cardId: c.id }), any((st) => ((asked ||= !!st.prompt?.reason?.includes('ทิ้งการ์ดในมือของใคร')), undefined), choose('p0', answer, 'ของใคร')));
      expect(me(s, 2).hand).toHaveLength(asked && answer !== 'no' ? 1 : 2);
      return asked;
    };
    expect([red('no'), red('p2'), red('p2')]).toEqual([true, true, false]);
    s = nextTurnOf(s, 0);
    expect(red('p2')).toBe(true);
  });

  it('ดำฟื้น: twice a round, counting only the times it healed, and apart from red', () => {
    let s = yun();
    const black = (hp: number) => {
      const c = card('supply', 'spade');
      me(s, 0).hand = [c];
      me(s, 0).hp = hp;
      s = drive(applyAction(s, 'p0', { type: 'play', cardId: c.id }));
      return me(s, 0).hp;
    };
    me(s, 0).roundUsed = ['redBlack:red'];
    expect([black(2), black(1), black(1), black(1)]).toEqual([2, 2, 2, 1]);
    s = nextTurnOf(s, 0);
    expect(black(1)).toBe(2);
  });

  it('ดำฟื้น: a black card in his own turn heals 1, gear included, never past full', () => {
    let s = yun();
    me(s, 0).hp = 1;
    const sword = card('ironSword', 'spade');
    const horse = card('swiftHorse', 'club');
    me(s, 0).hand = [sword, horse];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: sword.id }));
    expect(me(s, 0).hp).toBe(2);
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: horse.id }));
    expect(me(s, 0).hp).toBe(2);
  });
});

describe('ถามผู้เล่นพร้อมกัน', () => {
  const pass = (s: GameState, id: string) => applyAction(s, id, { type: 'respond', cardIds: [], ask: playerView(s, id).prompt!.ask });
  const choose = (s: GameState, id: string, opt: string) => applyAction(s, id, { type: 'choose', id: opt, ask: playerView(s, id).prompt!.ask });
  const until = (s: GameState, stop: (s: GameState) => boolean) => {
    for (let i = 0; i < 40 && s.prompt && !stop(s); i++) s = drive(s, undefined, 1);
    return s;
  };

  it('someone dying: everyone is asked for an elixir at once, and the first one given saves them', () => {
    let s = table(['caocao', 'xuchu', 'guojia', 'zhenji']);
    const e1 = card('elixir');
    const e2 = card('elixir');
    me(s, 1).hp = 1;
    me(s, 1).hand = [e1];
    me(s, 3).hand = [e2];
    s = until(strike(s, 0, 1), (x) => x.prompt?.kind === 'elixir');
    expect(s.prompt!.group).toEqual(['p0', 'p1', 'p2', 'p3']);
    expect(playerView(s, 'p1').prompt!.reason).toContain('คุณกำลังจะตาย');
    expect(playerView(s, 'p2').prompt!.reason).toContain('P1');
    const old = playerView(s, 'p1').prompt!.ask;
    s = pass(s, 'p2');
    expect(s.prompt!.group).toEqual(['p0', 'p1', 'p3']);
    s = applyAction(s, 'p3', { type: 'respond', cardIds: [e2.id] });
    expect(me(s, 1)).toMatchObject({ alive: true, hp: 1 });
    // the dying player pressed at the same moment: too late, and the elixir is kept
    expect(() => applyAction(s, 'p1', { type: 'respond', cardIds: [e1.id], ask: old })).toThrow('คำถามนี้ผ่านไปแล้ว');
    expect(me(s, 1).hand).toHaveLength(1);
  });

  it('someone two below: a first elixir is not enough, those still in are asked again; all pass means death', () => {
    let s = table(['caocao', 'xuchu', 'guojia', 'zhenji']);
    const e = card('elixir');
    me(s, 1).hp = 1;
    me(s, 3).hand = [e];
    P(s, 0).bonusDmg = 1;
    s = until(strike(s, 0, 1), (x) => x.prompt?.kind === 'elixir');
    s = pass(s, 'p2');
    const ask = s.prompt!.ask;
    s = applyAction(s, 'p3', { type: 'respond', cardIds: [e.id] });
    expect(s.prompt!.group).toEqual(['p0', 'p1', 'p3']);
    expect(s.prompt!.ask).not.toBe(ask);
    for (const id of ['p3', 'p0', 'p1']) s = pass(s, id);
    expect(me(s, 1).alive).toBe(false);
  });

  it('rescue skills and elixirs are offered together, each player seeing their own question', () => {
    let s = table(['zhangfei', 'guojia', 'dianwei', 'caocao']);
    const holder = Object.keys(GENERALS).find((k) => GENERALS[k].skills.some((x) => x.key === 'guardLord'))!;
    P(s, 2).general = holder;
    P(s, 2).hp = 3;
    me(s, 1).hp = 1;
    s = until(strike(s, 0, 1), (x) => !!x.prompt?.asks?.p2);
    expect(s.prompt!.group!.sort()).toEqual(['p0', 'p1', 'p2', 'p3']);
    expect(playerView(s, 'p2').prompt).toMatchObject({ kind: 'choose', player: 'p2' });
    expect(playerView(s, 'p1').prompt).toMatchObject({ kind: 'elixir', player: 'p1' });
    // someone answers the elixir question lying below the skill question
    s = pass(s, 'p3');
    expect(s.prompt!.group!.sort()).toEqual(['p0', 'p1', 'p2']);
    const no = choose(s, 'p2', 'no');
    expect(playerView(no, 'p2').prompt).toMatchObject({ kind: 'elixir', player: 'p2' }); // then his own elixir question
    s = choose(s, 'p2', 'yes');
    expect(me(s, 1)).toMatchObject({ alive: true, hp: 1 });
    expect(me(s, 2).hp).toBe(2);
    expect(s.prompt).toBeNull();
  });

  it('several Shu generals may take the blow for Liu Shan: all asked at once, one takes it, the rest are let go', () => {
    let s = table(['caocao', 'liushan', 'zhangfei', 'machao'], ['rebel', 'ruler', 'loyal', 'spy']);
    s = until(strike(s, 0, 1), (x) => x.prompt?.reason.startsWith('ขุนนางค้ำบัลลังก์') ?? false);
    expect(s.prompt!.group).toEqual(['p2', 'p3']);
    const hp = me(s, 3).hp;
    s = choose(s, 'p3', 'yes'); // the later seat answers first
    s = drive(s);
    expect(me(s, 3).hp).toBe(hp - 1);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp);
  });

  it('ทัพเรือคุ้มกัน: every Wu general is asked at once to guard for Sun Quan', () => {
    let s = table(['caocao', 'sunquan', 'zhouyu', 'huanggai'], ['rebel', 'ruler', 'loyal', 'spy']);
    const g = card('guard');
    me(s, 3).hand = [g];
    s = until(strike(s, 0, 1), (x) => x.prompt?.kind === 'guard');
    expect(s.prompt).toMatchObject({ about: 'p1', group: ['p2', 'p3'] });
    s = applyAction(s, 'p3', { type: 'respond', cardIds: [g.id], ask: s.prompt!.ask });
    expect(s.prompt?.kind).not.toBe('guard');
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp);
    expect(me(s, 3).hand).toHaveLength(0);
  });

  it('เล่าปี่เทพ’s storm of swords: everyone is asked for a guard at once, armor still judges before a card is spent', () => {
    let s = table(['liubeigod', 'xuchu', 'guojia', 'zhenji']);
    P(s, 0).tokens = 6;
    const [g1, g2] = [card('guard'), card('guard')];
    me(s, 1).hand = [g1];
    me(s, 2).hand = [g2];
    me(s, 2).equip.armor = card('rhinoArmor');
    stack(s, card('strike', 'heart'));
    s = applyAction(s, 'p0', { type: 'skill', key: 'jadeSwords', cardIds: [] });
    s = applyAction(s, 'p0', { type: 'choose', id: 'jade6' });
    expect(s.prompt).toMatchObject({ kind: 'guard', group: ['p1', 'p2', 'p3'] });
    s = applyAction(s, 'p3', { type: 'respond', cardIds: [] });
    s = applyAction(s, 'p2', { type: 'respond', cardIds: [g2.id] });
    s = applyAction(s, 'p1', { type: 'respond', cardIds: [g1.id] });
    s = drive(s);
    expect(me(s, 1)).toMatchObject({ hp: me(s, 1).maxHp, hand: [] });
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp);
    expect(me(s, 2).hand.map((c) => c.id)).toContain(g2.id); // the armor held: the guard card stays
    expect(me(s, 3).hp).toBe(me(s, 3).maxHp - 1);
  });

  it('a strike that takes two guards asks each target for the second card straight away', () => {
    let s = table(['liubeigod', 'xuchu', 'guojia', 'zhenji']);
    P(s, 0).tokens = 6;
    P(s, 0).borrowed = { general: 'lubu', key: 'hulao' }; // nobody has both by himself
    const gs = [card('guard'), card('guard'), card('guard')];
    me(s, 1).hand = gs.slice(0, 2);
    me(s, 2).hand = gs.slice(2);
    s = applyAction(s, 'p0', { type: 'skill', key: 'jadeSwords', cardIds: [] });
    s = applyAction(s, 'p0', { type: 'choose', id: 'jade6' });
    expect(s.prompt).toMatchObject({ kind: 'guard', group: ['p1', 'p2', 'p3'] });
    s = pass(s, 'p3');
    s = applyAction(s, 'p1', { type: 'respond', cardIds: [gs[0].id] });
    expect(s.prompt!.group).toEqual(['p1', 'p2']);
    expect(playerView(s, 'p1').prompt!.reason).toContain('ใบที่ 2/2');
    expect(() => applyAction(s, 'p1', { type: 'respond', cardIds: [gs[0].id] })).toThrow('ใช้ไปแล้ว');
    s = applyAction(s, 'p2', { type: 'respond', cardIds: [gs[2].id] });
    s = applyAction(s, 'p1', { type: 'respond', cardIds: [gs[1].id] });
    s = pass(s, 'p2');
    s = drive(s);
    expect(me(s, 1).hp).toBe(me(s, 1).maxHp);
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 1);
    expect(s.discard.map((c) => c.id)).toEqual(expect.arrayContaining(gs.map((c) => c.id)));
  });

  it('ทุ่มน้ำท่วมเจ็ดทัพ: everyone picks what to throw at once; nothing is thrown until all have', () => {
    let s = table(['guanyugod', 'xuchu', 'zhangfei', 'machao']);
    P(s, 0).tokens = 5;
    const hands = [1, 2, 3].map((i) => (me(s, i).hand = [card('guard'), card('strike'), card('elixir')]).map((c) => c.id));
    s = applyAction(s, 'p0', { type: 'skill', key: 'sevenArmies', cardIds: [] });
    expect(s.prompt!.group).toEqual(['p1', 'p2', 'p3']);
    for (const i of [1, 2, 3]) expect(me(s, i).hp).toBe(me(s, i).maxHp - 1);
    for (const i of [3, 2]) s = applyAction(s, `p${i}`, { type: 'respond', cardIds: hands[i - 1].slice(0, 2) });
    expect(me(s, 2).hand).toHaveLength(3);
    s = drive(applyAction(s, 'p1', { type: 'respond', cardIds: hands[0].slice(0, 2) }));
    for (const i of [1, 2, 3]) expect(me(s, i).hand.map((c) => c.id)).toEqual([hands[i - 1][2]]);
  });

  it('บรรยายคัมภีร์: all choose at once; two want the same card, the earlier seat gets it and only the other chooses again', () => {
    const holder = Object.keys(GENERALS).find((k) => GENERALS[k].skills.some((x) => x.key === 'lecture'))!;
    let s = table([holder, 'caocao', 'xuchu', 'machao']);
    s = applyAction(s, 'p0', { type: 'skill', key: 'lecture', cardIds: [] });
    expect(s.prompt!.group).toEqual(['p0', 'p1', 'p2', 'p3']);
    const [a, b, c, d] = s.table!.map((x) => x.id);
    const take = (id: string, cardId: number) => (s = applyAction(s, id, { type: 'respond', cardIds: [cardId] }));
    take('p1', a);
    take('p2', b);
    take('p3', c);
    take('p0', a);
    expect(s.prompt).toMatchObject({ player: 'p1', kind: 'cards' });
    expect(s.prompt!.list!.map((x) => x.id)).toEqual([d]);
    take('p1', d);
    expect([0, 1, 2, 3].map((i) => me(s, i).hand.map((x) => x.id))).toEqual([[a], [d], [b], [c]]);
    expect(s.prompt).toBeNull();
  });
});

describe('จูกัดเหลียงเทพ (Zhuge Liang, God)', () => {
  const ids = (cs: { id: number }[]) => cs.map((c) => c.id);
  /** p0 attacks, p1 is จูกัดเหลียงเทพ with these stars. */
  const duo = (stars: string[] = ['strike', 'guard']) => {
    const s = table(['caocao', 'zhugelianggod', 'xuchu', 'machao']);
    me(s, 1).stars = stars.map((d) => card(d));
    return s;
  };
  const putHand = (s: GameState, i: number, def: string) => {
    const c = card(def);
    me(s, i).hand.push(c);
    return c;
  };
  /** p0's strike lands on p1 for n damage (nobody guards). */
  const hit = (s: GameState, n: number, def = 'strike') => {
    me(s, 0).bonusDmg = n - 1;
    return drive(strike(s, 0, 1, card(def)));
  };
  /** p1 ends his turn, keeping these players safe with these stars; play comes round to p0. */
  const shield = (s: GameState, who: string[], stars: number[]) => {
    s.current = 1;
    s = applyAction(s, 'p1', { type: 'endPlay' });
    const left = [...who];
    for (let i = 0; i < 20 && s.prompt?.reason?.includes('ฟ้าคุ้มมังกรหลับ'); i++)
      s = applyAction(s, 'p1', s.prompt.kind === 'choose' ? { type: 'choose', id: left.shift() ?? 'no' } : { type: 'respond', cardIds: stars });
    return s;
  };
  const omen = (s: GameState, i: number, def = 'spade') => {
    me(s, i).delayed = [card('lightning')];
    s.deck.push(card('strike', def as never, 5));
    return s;
  };

  it('starts the game with 7 stars from the deck besides his 5 cards; others see only how many', () => {
    const seats = ['p1', 'p2', 'p3', 'p4'].map((id, i) => ({ id, name: id, isBot: i > 0 }));
    const s = createGame(seats, 3, { sandbox: { generals: { p1: 'zhugelianggod' }, roles: { p1: 'ruler' } } });
    const z = getPlayer(s, 'p1');
    expect(z.stars).toHaveLength(7);
    expect(z.hand.length).toBeGreaterThanOrEqual(5);
    expect(playerView(s, 'p1').stars).toEqual(z.stars);
    const other = playerView(s, 'p2');
    expect(other.stars).toEqual([]);
    expect(other.players.find((x) => x.id === 'p1')!.starCount).toBe(7);
    expect(JSON.stringify(other.players)).not.toContain('"stars"');
  });

  it('โคมเจ็ดดาว: trades stars for cards in hand, any number of times, only one for one and only in his turn', () => {
    let s = table(['zhugelianggod', 'caocao', 'xuchu', 'machao']);
    me(s, 0).stars = [card('elixir'), card('guard'), card('strike')];
    const [a, b] = [putHand(s, 0, 'strike'), putHand(s, 0, 'raid')];
    const [x, y, z] = me(s, 0).stars!;
    const swap = (g: GameState, cardIds: number[]) => applyAction(g, 'p0', { type: 'skill', key: 'starSwap', cardIds });
    expect(() => swap(s, [x.id])).toThrow();
    expect(() => swap(s, [x.id, y.id, a.id])).toThrow();
    expect(() => swap(s, [x.id, 99999])).toThrow();
    s = swap(s, [x.id, a.id]);
    expect(ids(me(s, 0).hand)).toEqual([x.id, b.id]);
    expect(ids(me(s, 0).stars!)).toEqual([a.id, y.id, z.id]);
    s = swap(s, [y.id, z.id, x.id, b.id]);
    expect(new Set(ids(me(s, 0).hand))).toEqual(new Set([y.id, z.id]));
    expect(me(s, 0).stars).toHaveLength(3);
    const t = duo();
    const h = putHand(t, 1, 'strike');
    expect(() => applyAction(t, 'p1', { type: 'skill', key: 'starSwap', cardIds: [me(t, 1).stars![0].id, h.id] })).toThrow();
  });

  it('โคมเจ็ดดาว: a sealed card cannot be traded away', () => {
    const s = table(['zhugelianggod', 'caocao', 'xuchu', 'machao']);
    me(s, 0).stars = [card('elixir')];
    const a = putHand(s, 0, 'strike');
    me(s, 0).sealed = { card: a.id, by: 'p1' };
    expect(() => applyAction(s, 'p0', { type: 'skill', key: 'starSwap', cardIds: [me(s, 0).stars![0].id, a.id] })).toThrow('ผนึก');
  });

  it('ฟ้าคุ้มมังกรหลับ: at the end of his turn, one star for each player he picks, safe until his next turn', () => {
    let s = duo(['strike', 'guard', 'elixir']);
    const [a, b, c] = ids(me(s, 1).stars!);
    s = shield(s, ['p1', 'p2'], [a, c]);
    expect(ids(me(s, 1).stars!)).toEqual([b]);
    expect(ids(s.discard)).toEqual(expect.arrayContaining([a, c]));
    expect(s.players.map((p) => !!p.starShield)).toEqual([false, true, true, false]);
    P(s, 0).equip.weapon = card('greatBow');
    // p2's own turn going by does not end it
    s = nextTurnOf(s, 0);
    s = hit(s, 3);
    s = drive(strike(s, 0, 2));
    s = drive(strike(s, 0, 3));
    expect([1, 2, 3].map((i) => me(s, i).maxHp - me(s, i).hp)).toEqual([0, 0, 1]);
    s = nextTurnOf(s, 1);
    expect(s.players.some((p) => p.starShield)).toBe(false);
    s.current = 0;
    s = drive(strike(hit(s, 1), 0, 2));
    expect([1, 2].map((i) => me(s, i).maxHp - me(s, i).hp)).toEqual([1, 1]);
  });

  it('ฟ้าคุ้มมังกรหลับ: he may pass, may leave himself out, and picks no more players than he has stars', () => {
    let s = shield(duo(), [], []);
    expect(me(s, 1).stars).toHaveLength(2);
    expect(s.players.some((p) => p.starShield)).toBe(false);
    // both stars go without asking which; the third pick is never offered
    s = shield(duo(), ['p0', 'p3', 'p1'], []);
    expect(me(s, 1).stars).toHaveLength(0);
    expect(s.players.map((p) => !!p.starShield)).toEqual([true, false, false, true]);
    // without stars nothing is asked, and it is not a skill to press in his turn
    s = shield(duo([]), ['p1'], []);
    expect(s.players.some((p) => p.starShield)).toBe(false);
    expect(activeSkills(me(duo(), 1), seatsOf(duo())).map((x) => x.key)).not.toContain('starShield');
  });

  it('ฟ้าคุ้มมังกรหลับ: ends when จูกัดเหลียงเทพ dies', () => {
    let s = duo();
    s = shield(s, ['p2'], [me(s, 1).stars![0].id]);
    expect(me(s, 2).starShield).toBe('p1');
    s = nextTurnOf(s, 0);
    s = hit(s, 9);
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 2).starShield).toBeUndefined();
  });

  it('ดาราพลิกชะตาฟ้า: a star of his stands in for anyone\'s lightning result, for better or worse', () => {
    // p2 would be struck: a red star saves them
    let s = duo([]);
    const [red, black] = [card('strike', 'heart'), card('guard', 'spade')];
    me(s, 1).stars = [red, black];
    omen(s, 2);
    s = nextTurnOf(s, 2, give('p1', [red.id], 'cards'));
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp);
    expect(ids(me(s, 1).stars!)).toEqual([black.id]);
    expect(me(s, 2).delayed).toHaveLength(0);
    // p3 would get away: a spade star brings the lightning down
    s = duo([]);
    me(s, 1).stars = [black];
    omen(s, 3, 'heart');
    s = nextTurnOf(s, 3, give('p1', [black.id], 'cards'));
    expect(me(s, 3).hp).toBe(me(s, 3).maxHp - 2);
    // the star is gone, and the strike brings a new one (ดาวตกเติมโคม)
    expect(ids(me(s, 1).stars!)).not.toContain(black.id);
    expect(me(s, 1).stars).toHaveLength(1);
  });

  it('ดาราพลิกชะตาฟ้า: may be declined', () => {
    let s = duo();
    omen(s, 2);
    s = drive(nextTurnOf(s, 2));
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 2);
    expect(me(s, 1).stars).toHaveLength(3); // none thrown, one more for the strike
  });

  describe('ดาราพลิกชะตาฟ้า: every judgment, read by the suit and colour of the star', () => {
    /** One star of this suit; the deck would show the other; he always throws the star. */
    const starred = (star: string, top: string) => {
      const s = duo([]);
      const c = card('feast', star as never);
      me(s, 1).stars = [c];
      s.deck.push(card('feast', top as never));
      return { s, throwIt: ((g) => (g.prompt?.player === 'p1' && g.prompt.judging ? { type: 'respond', cardIds: [c.id] } : undefined)) as Handler, c };
    };
    const spent = (s: GameState, c: { id: number }) => {
      expect(ids(me(s, 1).stars!)).not.toContain(c.id);
      expect(ids(s.discard)).toContain(c.id);
    };

    it('กักบริเวณ: ♥ sets free, any other suit does not', () => {
      for (const [star, top, skips] of [['heart', 'club', false], ['diamond', 'heart', true]] as const) {
        const { s: s0, throwIt, c } = starred(star, top);
        me(s0, 2).delayed = [card('confine')];
        const s = nextTurnOf(s0, 2, throwIt);
        spent(s, c);
        expect(s.log.some((l) => l.includes('พ้นจากการกักบริเวณ'))).toBe(!skips);
      }
    });

    it('เกราะหนังแรด: a red star stops the strike, a black one lets it through', () => {
      for (const [star, top, lost] of [['diamond', 'club', 0], ['club', 'heart', 1]] as const) {
        const { s: s0, throwIt, c } = starred(star, top);
        me(s0, 3).equip.armor = card('rhinoArmor');
        const s = drive(strike(s0, 0, 3, card('strike', 'heart')), throwIt);
        spent(s, c);
        expect(me(s, 3).hp).toBe(me(s, 3).maxHp - lost);
      }
    });

    it('ดาบสายฟ้า and ไท่ผิงเต้า: only a spade star brings the bolt down', () => {
      for (const [star, top, lost] of [['heart', 'spade', 0], ['club', 'spade', 0], ['spade', 'heart', 1]] as const) {
        const a = starred(star, top);
        me(a.s, 0).equip.weapon = card('thunderSword');
        me(a.s, 3).hand = [card('guard', 'heart')];
        let s = drive(strike(a.s, 0, 3, card('strike', 'heart')), (g) =>
          g.prompt!.kind === 'guard' && me(g, 3).hand[0] ? { type: 'respond', cardIds: [me(g, 3).hand[0].id] } : a.throwIt(g),
        );
        spent(s, a.c);
        expect(me(s, 3).hp).toBe(me(s, 3).maxHp - lost);

        const b = starred(star, top);
        me(b.s, 0).general = 'zhangjiao';
        const sp = card('strike', 'spade');
        me(b.s, 0).hand = [sp];
        s = drive(useSkill(b.s, 0, 'taiping', [sp.id], 3), b.throwIt);
        spent(s, b.c);
        expect(me(s, 3).hp).toBe(me(s, 3).maxHp - lost);
      }
    });

    it('says whose judgment it is and what the suit decides', () => {
      const { s: s0 } = starred('heart', 'club');
      me(s0, 3).equip.armor = card('rhinoArmor');
      const s = strike(s0, 0, 3, card('strike', 'heart'));
      expect(s.prompt).toMatchObject({ player: 'p1', kind: 'cards', zone: 'stars', optional: true, judging: true });
      expect(s.prompt!.reason).toContain('เกราะหนังแรด');
      expect(s.prompt!.reason).toContain('แดง = กันการโจมตีได้');
    });

    it('nothing is asked without a star', () => {
      const s0 = duo([]);
      me(s0, 3).equip.armor = card('rhinoArmor');
      s0.deck.push(card('feast', 'heart'));
      const s = strike(s0, 0, 3, card('strike', 'heart'));
      expect(s.prompt?.player === 'p1').toBe(false);
      expect(me(s, 3).hp).toBe(me(s, 3).maxHp);
    });

    it('a bot saves itself, turns a bolt aimed at it, and keeps its last stars out of small matters', () => {
      const { s: s0, c } = starred('heart', 'spade');
      me(s0, 0).general = 'zhangjiao';
      const sp = card('strike', 'spade');
      me(s0, 0).hand = [sp];
      let s = useSkill(s0, 0, 'taiping', [sp.id], 1);
      expect(botAction(s, 'p1')).toEqual({ type: 'respond', cardIds: [c.id] });
      const small = starred('heart', 'club').s;
      me(small, 3).equip.armor = card('rhinoArmor');
      s = strike(small, 0, 3, card('strike', 'heart'));
      expect(s.prompt!.player).toBe('p1');
      expect(botAction(s, 'p1')).toMatchObject({ cardIds: [] });
    });
  });

  it('without a star thrown, damage goes through and nothing is asked', () => {
    const s = duo();
    const c = card('strike');
    me(s, 0).hand.push(c);
    let t = applyAction(s, 'p0', { type: 'play', cardId: c.id, target: 'p1' });
    for (; t.prompt; t = applyAction(t, t.prompt.player, { type: 'respond', cardIds: [] })) expect(t.prompt.kind).not.toBe('choose');
    expect(me(t, 1).hp).toBe(3);
  });

  it('ฟ้าคุ้มมังกรหลับ: never stops a lightning strike, a thunder sword bolt or a plain loss of life', () => {
    let s = duo();
    me(s, 1).starShield = 'p1';
    s = hit(s, 1, 'thunderStrike');
    expect(me(s, 1).hp).toBe(3);

    s = duo();
    me(s, 1).starShield = 'p1';
    me(s, 0).equip.weapon = card('thunderSword');
    me(s, 1).hand.push(card('guard', 'heart'));
    s.deck.push(card('strike', 'spade', 5));
    s = drive(strike(s, 0, 1), (g) => {
      const c = me(g, 1).hand.find((x) => x.def === 'guard');
      return g.prompt!.kind === 'guard' && c ? { type: 'respond', cardIds: [c.id] } : undefined;
    });
    expect(me(s, 1).hp).toBe(3);

    s = table(['guanyugod', 'zhugelianggod', 'xuchu', 'machao']);
    me(s, 0).tokens = 5;
    me(s, 1).stars = [card('strike')];
    me(s, 1).starShield = 'p1';
    s = drive(applyAction(s, 'p0', { type: 'skill', key: 'sevenArmies', cardIds: [] }));
    expect(me(s, 1)).toMatchObject({ hp: 3 });
    expect(me(s, 1).stars).toHaveLength(1);
  });

  it('ดาวตกเติมโคม: more than 1 damage at once adds a star from the deck, up to 7; exactly 1 does not', () => {
    const top = (s: GameState) => s.deck[s.deck.length - 1].id;
    let s = duo();
    const next = top(s);
    s = hit(s, 2);
    expect(me(s, 1).hp).toBe(2);
    expect(ids(me(s, 1).stars!)).toContain(next);
    s = hit(duo(), 1);
    expect(me(s, 1).stars).toHaveLength(2);
    s = hit(duo(Array(7).fill('strike')), 2);
    expect(me(s, 1).stars).toHaveLength(7);
    s = hit(duo([]), 2);
    expect(me(s, 1).stars).toHaveLength(1);
  });

  it('ดาวตกเติมโคม: the lightning card striking anyone gives a star; on himself both ways count; a miss gives none', () => {
    const strikeDown = (i: number, stars: string[], suit = 'spade') => {
      let s = duo(stars);
      omen(s, i, suit);
      s.current = (i + 3) % 4;
      s = applyAction(s, me(s, s.current).id, { type: 'endPlay' });
      for (let k = 0; k < 20 && s.prompt; k++) {
        const pr = s.prompt;
        s = applyAction(s, pr.player, pr.kind === 'choose' ? { type: 'choose', id: 'no' } : { type: 'respond', cardIds: [] });
        if (s.current === i && !s.stack.length) break;
      }
      return s;
    };
    let s = strikeDown(2, []);
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp - 2);
    expect(me(s, 1).stars).toHaveLength(1);
    // himself: one for the strike and one for losing more than 1 life at once
    s = strikeDown(1, []);
    expect(me(s, 1).hp).toBe(2);
    expect(me(s, 1).stars).toHaveLength(2);
    // never more than seven
    s = strikeDown(1, Array(6).fill('strike'));
    expect(me(s, 1).stars).toHaveLength(7);
    // the lightning passes on
    s = strikeDown(2, [], 'heart');
    expect(me(s, 2).hp).toBe(me(s, 2).maxHp);
    expect(me(s, 1).stars).toHaveLength(0);
  });

  it('his stars go to the discard pile when he dies', () => {
    let s = duo();
    const stars = ids(me(s, 1).stars!);
    s = hit(s, 9);
    expect(me(s, 1).alive).toBe(false);
    for (const id of stars) expect([...s.discard, ...s.deck, ...s.players.flatMap((p) => p.hand)].some((c) => c.id === id)).toBe(true);
  });

  it('a bot trades up once a turn, then throws its least useful star for itself when it is hurt', () => {
    let s = table(['zhugelianggod', 'caocao', 'xuchu', 'machao']);
    me(s, 0).stars = [card('elixir'), card('nullify')];
    putHand(s, 0, 'strike');
    const a = botAction(s, 'p0');
    expect(a).toMatchObject({ type: 'skill', key: 'starSwap' });
    s = applyAction(s, 'p0', a);
    expect(me(s, 0).hand.map((c) => c.def)).toEqual(['elixir']);
    me(s, 0).hp = 2;
    s = applyAction(s, 'p0', { type: 'endPlay' });
    for (let i = 0; i < 3 && s.prompt?.reason?.includes('ฟ้าคุ้มมังกรหลับ'); i++) s = applyAction(s, 'p0', botAction(s, 'p0'));
    expect(me(s, 0).starShield).toBe('p0');
    expect(me(s, 0).stars!.map((c) => c.def)).toEqual(['nullify']);
  });
});

describe('จั่วตัดสิน', () => {
  it('nothing comes between a judgment and its result but a skill that changes it', () => {
    let seen = 0;
    let changers = 0;
    for (let g = 0; g < 24; g++) {
      const seats: SeatInfo[] = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, isBot: true }));
      let s = createGame(seats, g * 91 + 5, { sandbox: { generals: { p1: 'simayigod', p2: 'zhugelianggod', p3: 'zhugeliang' }, hands: { p0: ['lightning', 'confine'], p4: ['lightning', 'rhinoArmor'] } } });
      for (let i = 0; i < 700 && s.phase !== 'over'; i++) {
        const open = s.stack.some((t) => t.t === 'judge' && t.card);
        if (s.prompt?.judging) changers++;
        if (open) {
          seen++;
          expect(s.prompt?.judging, s.prompt?.reason).toBe(true);
        } else expect(s.prompt?.judging).toBeFalsy();
        const who = currentActor(s)!;
        s = applyAction(s, who, botAction(s, who));
      }
    }
    expect(seen).toBeGreaterThan(5);
    expect(changers).toBe(seen);
  });
});
