/**
 * Every general's skills, one real situation each: the skill fires when it should, does what its
 * text says, and respects its limits (once a turn / round / game).
 */
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, getPlayer, seatsOf, zoneCards } from './engine';
import { GENERALS } from './generals';
import { activeSkills, distance, handLimit, strikeLimit, targetsFor } from './rules';
import type { Card, GameState, Player, Role, SeatInfo } from './types';

let nextId = 5000;
const card = (def: string, suit: Card['suit'] = 'spade', rank = 5): Card => ({ id: nextId++, def, suit, rank });

/** A table of these generals (seat order), everyone a bot, empty hands, player 0 in their play phase. */
function table(gens: string[], roles?: Role[]): GameState {
  const seats: SeatInfo[] = gens.map((_, i) => ({ id: `p${i}`, name: `P${i}`, isBot: true }));
  const s = createGame(seats, 7, { pickGenerals: false });
  // the game shuffles the seats: name each seat after its place so tests read naturally
  const heat: Record<string, number> = {};
  s.players.forEach((p, i) => {
    heat[`p${i}`] = s.heat?.[p.id] ?? 0;
    p.id = `p${i}`;
    p.name = `P${i}`;
  });
  if (s.heat) s.heat = heat;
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

describe('ขงเบ้ง', () => {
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
  it('on a volley, the armor judges first; only a black card leads to the guard question', () => {
    let s = table(['caocao', 'zhangfei', 'zhaoyun', 'guojia']);
    me(s, 1).equip.armor = card('rhinoArmor');
    const v = card('volley');
    me(s, 0).hand = [v];
    stack(s, card('strike', 'heart')); // red: the armor blocks
    s = applyAction(s, 'p0', { type: 'play', cardId: v.id });
    const asked: string[] = [];
    s = drive(s, (st) => {
      if (st.prompt?.kind === 'guard') asked.push(...(st.prompt.group ?? [st.prompt.player]));
      return undefined;
    });
    expect(asked).not.toContain('p1');
    expect(me(s, 1).hp).toBe(4);
    expect(me(s, 2).hp).toBe(3);
    // black: the armor fails, then the wearer is asked and takes the hit
    s = table(['caocao', 'zhangfei', 'zhaoyun', 'guojia']);
    me(s, 1).equip.armor = card('rhinoArmor');
    const v2 = card('volley');
    me(s, 0).hand = [v2];
    stack(s, card('strike', 'club'));
    s = applyAction(s, 'p0', { type: 'play', cardId: v2.id });
    const order: string[] = [];
    s = drive(s, (st) => {
      const pr = st.prompt;
      if (pr?.kind === 'guard' && (pr.group ?? [pr.player]).includes('p1')) order.push(st.fx?.some((f) => f.gear === 'rhinoArmor') ? 'after-armor' : 'before-armor');
      return undefined;
    });
    expect(order).toEqual(['after-armor']);
    expect(me(s, 1).hp).toBe(3);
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

describe('เทียนอุย', () => {
  it('ง้าวคู่: +1 without a weapon; a blocked strike costs a card from the hand', () => {
    let s = table(['dianwei', 'zhangliao', 'guojia', 'luxun']);
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(2);
    s = table(['dianwei', 'zhangliao', 'guojia', 'luxun']);
    const g = card('guard');
    me(s, 1).hand = [g];
    me(s, 0).hand = [card('feast')];
    s = drive(strike(s, 0, 1), give('p1', [g.id], 'guard'));
    expect(me(s, 1).hp).toBe(4);
    expect(me(s, 0).hand).toHaveLength(0);
  });
});

describe('แฮหัวเอี๋ยน', () => {
  it('สามวันห้าร้อยลี้: one card fewer, one more strike and +1 range', () => {
    let s = table(['guojia', 'xiahouyuan', 'zhangliao', 'luxun']);
    s = nextTurnOf(s, 1, choose('p1', 'skill'));
    expect(me(s, 1).hand).toHaveLength(1);
    expect(me(s, 1).bonusStrikes).toBe(1);
    expect(canStrike(s, 1, 3)).toBe(true); // two seats away
  });

  it('ทัพม้าเร็ว: on a swift horse, the first hit of the turn draws 1', () => {
    let s = table(['xiahouyuan', 'zhangliao', 'guojia', 'luxun']);
    me(s, 0).equip.horseMinus = card('swiftHorse');
    s = drive(strike(s, 0, 1));
    expect(me(s, 0).hand).toHaveLength(1);
    s = drive(strike(s, 0, 1));
    expect(me(s, 0).hand).toHaveLength(1); // once a turn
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

describe('ลิบอง', () => {
  it('อาเหมิงคนใหม่: each tactic used adds 1 range this turn', () => {
    let s = table(['lvmeng', 'zhangliao', 'guojia', 'luxun']);
    me(s, 2).equip.armor = card('rattan'); // so ห่มขาว does not reach
    expect(canStrike(s, 0, 2)).toBe(false);
    const sup = card('supply');
    me(s, 0).hand = [sup];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: sup.id }));
    expect(canStrike(s, 0, 2)).toBe(true);
  });

  it('ห่มขาวข้ามแม่น้ำ: once a turn, any distance against someone without armor', () => {
    let s = table(['lvmeng', 'zhangliao', 'guojia', 'luxun']);
    expect(canStrike(s, 0, 2)).toBe(true);
    s = drive(strike(s, 0, 2));
    expect(me(s, 2).hp).toBe(2);
    expect(canStrike(s, 0, 2)).toBe(false);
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
  it('แผลร้อยแผล: never more than 1 damage at a time, and no healing from elixirs or feasts', () => {
    let s = table(['zhangliao', 'zhoutai', 'guojia', 'luxun']);
    const poison = card('poison');
    me(s, 0).hand = [poison];
    s = applyAction(s, 'p0', { type: 'play', cardId: poison.id });
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(4);
    expect(targetsFor(seatsOf(s), 'p0', 'elixir')).not.toContain('p1');
    const f = card('feast');
    me(s, 0).hand = [f];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: f.id }));
    expect(me(s, 1).hp).toBe(4);
  });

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

  it('has to throw two strikes each time in a duel', () => {
    let s = table(['zhangliao', 'huaxiong', 'guojia', 'luxun']);
    const d = card('duel');
    me(s, 0).hand = [d];
    me(s, 1).hand = [card('strike')];
    s = applyAction(s, 'p0', { type: 'play', cardId: d.id, target: 'p1' });
    const one = me(s, 1).hand[0].id;
    s = drive(s, any(choose('p0', 'tgt'), give('p1', [one], 'strike')));
    expect(me(s, 1).hp).toBe(4);
    expect(me(s, 1).hand).toHaveLength(0);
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

describe('งันเหลียงและบุนทิว', () => {
  it('สองขุนพลแห่งฮอปัก: draws 3, strikes twice, and pays 1 HP for a turn without damage', () => {
    let s = table(['guojia', 'yanliang', 'zhangliao', 'luxun']);
    s = nextTurnOf(s, 1);
    expect(me(s, 1).hand).toHaveLength(3);
    expect(me(s, 1).bonusStrikes).toBe(1);
    me(s, 1).hand = [];
    s = drive(applyAction(s, 'p1', { type: 'endPlay' }));
    expect(me(s, 1).hp).toBe(4);
  });

  it('keeps its HP after dealing damage in the turn', () => {
    let s = table(['yanliang', 'zhangliao', 'guojia', 'luxun']);
    s = drive(strike(s, 0, 1));
    me(s, 0).hand = [];
    s = drive(applyAction(s, 'p0', { type: 'endPlay' }));
    expect(me(s, 0).hp).toBe(5);
  });
});

describe('จอเจ๋า', () => {
  it('เวทแปลงกาย: two cards become a supply (or a raid)', () => {
    let s = table(['zuoci', 'zhangliao', 'guojia', 'luxun']);
    const two = [card('feast'), card('duel')];
    me(s, 0).hand = [...two];
    s = drive(useSkill(s, 0, 'transform', two.map((c) => c.id)), choose('p0', 'supply'));
    expect(me(s, 0).hand).toHaveLength(2);
    expect(activeSkills(me(s, 0)).some((x) => x.key === 'transform')).toBe(false);
  });

  it('หายตัว: once a round, a ♣ judgment makes a hit miss', () => {
    let s = table(['zhangliao', 'zuoci', 'guojia', 'luxun']);
    stack(s, card('guard', 'club'));
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(3);
    stack(s, card('guard', 'club'));
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(2); // already used this round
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

  it('ปกป้องอาเต๊า: saving another dying player with an elixir draws two', () => {
    let s = table(['zhangliao', 'guojia', 'ladygan', 'luxun']);
    me(s, 1).hp = 1;
    const peach = card('elixir');
    me(s, 2).hand = [peach];
    s = drive(strike(s, 0, 1), give('p2', [peach.id], 'elixir'));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 2).hand).toHaveLength(2);
  });
});

describe('เล่าเสี้ยน', () => {
  it('อาศัยบารมี: a card given → both draw one', () => {
    let s = table(['liushan', 'zhangliao', 'guojia', 'luxun']);
    const c = card('feast');
    me(s, 1).hand = [c];
    s = drive(useSkill(s, 0, 'relyGrace', [], 1), give('p1', [c.id], 'cards'));
    expect(me(s, 0).hand).toHaveLength(2);
    expect(me(s, 1).hand).toHaveLength(1);
  });

  it('ขุนนางค้ำบัลลังก์ and ฟ้าประทาน', () => {
    let s = table(['zhangliao', 'machao', 'liushan', 'luxun'], ['rebel', 'loyal', 'ruler', 'spy']);
    expect(handLimit(me(s, 2), s.players)).toBe(me(s, 2).hp + 2);
    me(s, 1).hp = 1;
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 2).hand).toHaveLength(2); // ฟ้าประทาน
    expect(handLimit(me(s, 2), s.players)).toBe(me(s, 2).hp); // no other Shu left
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

describe('จูกัดเจี๋ยม', () => {
  it('สละชีพที่เมียนก๊ก: drop to 1 HP, strike for that much', () => {
    let s = table(['zhugezhan', 'zhangliao', 'xuchu', 'luxun']);
    s = drive(useSkill(s, 0, 'mianzhu', [], 2));
    expect(me(s, 0).hp).toBe(1);
    expect(me(s, 2).hp).toBe(2);
    expect(activeSkills(me(s, 0)).some((x) => x.key === 'mianzhu')).toBe(false);
  });

  it('สืบปัญญาบิดา: a ♥ judgment draws one', () => {
    let s = table(['zhugezhan', 'zhangliao', 'guojia', 'luxun']);
    me(s, 1).delayed = [card('lightning', 'spade')];
    stack(s, card('supply', 'heart'));
    s = nextTurnOf(s, 1);
    expect(me(s, 0).hand).toHaveLength(1);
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

  it('ป้อมอี้จิง: at 2 HP or less, draw one more at turn start', () => {
    let s = table(['gongsunzan', 'zhangliao', 'guojia', 'luxun']);
    me(s, 0).hp = 2;
    s = nextTurnOf(s, 0);
    expect(me(s, 0).hand).toHaveLength(3);
  });
});

describe('บังเต๊ก', () => {
  it('แบกโลงศพออกรบ: strikes +1 this turn, and no kill costs 1 HP', () => {
    let s = table(['pangde', 'zhangliao', 'guojia', 'luxun']);
    s = useSkill(s, 0, 'coffin');
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(2);
    s = nextTurnOf(s, 1);
    expect(me(s, 0).hp).toBe(3);
  });

  it('ไม่ยอมก้มหัว: one more strike at 2 HP or less', () => {
    const s = table(['pangde', 'zhangliao', 'guojia', 'luxun']);
    expect(strikeLimit(me(s, 0))).toBe(1);
    me(s, 0).hp = 2;
    expect(strikeLimit(me(s, 0))).toBe(2);
  });
});

describe('ไช่เหวินจี', () => {
  it('เพลงพิณสิบแปดท่อน: ♥ heals, anything else draws', () => {
    let s = table(['caiwenji', 'zhangliao', 'guojia', 'luxun']);
    me(s, 1).hp = 2;
    const h = card('feast', 'heart');
    me(s, 0).hand = [h];
    s = useSkill(s, 0, 'eighteenSongs', [h.id], 1);
    expect(me(s, 1).hp).toBe(3);
  });

  it('คืนสู่ฮั่น: once, dropping to 1 HP heals one and draws two', () => {
    let s = table(['zhangliao', 'caiwenji', 'guojia', 'luxun']);
    me(s, 1).hp = 2;
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(2);
    expect(me(s, 1).hand).toHaveLength(2);
  });
});

describe('อ้วนสุด', () => {
  it('จักรพรรดิปลอม: draws 3, keeps one fewer (not as ruler)', () => {
    let s = table(['yuanshu', 'zhangliao', 'guojia', 'luxun'], ['rebel', 'loyal', 'ruler', 'spy']);
    expect(handLimit(me(s, 0), s.players)).toBe(me(s, 0).hp - 1);
    s = nextTurnOf(s, 0);
    expect(me(s, 0).hand).toHaveLength(3);
    const r = table(['yuanshu', 'zhangliao', 'guojia', 'luxun'], ['ruler', 'loyal', 'rebel', 'spy']);
    expect(handLimit(me(r, 0), r.players)).toBe(me(r, 0).hp);
  });

  it('ขุนศึกฮวยหลำ: once a round, another Qun general losing HP draws one', () => {
    let s = table(['zhangliao', 'yuanshao', 'yuanshu', 'luxun']);
    s = drive(strike(s, 0, 1));
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(2);
    expect(me(s, 2).hand).toHaveLength(1);
  });
});

// ================================================================== expansion 3
const roles4: Role[] = ['rebel', 'loyal', 'ruler', 'spy'];

describe('งักจิ้น', () => {
  it('ขึ้นกำแพงก่อนใคร: the first strike ignores war horse and armor', () => {
    let s = table(['yuejin', 'zhangliao', 'luxun', 'caocao']);
    me(s, 1).equip.horsePlus = card('warHorse');
    me(s, 1).equip.armor = card('rhinoArmor');
    expect(canStrike(s, 0, 1)).toBe(true);
    stack(s, card('supply', 'heart')); // would be a red armor judgment
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(3);
    expect(canStrike(s, 0, 1)).toBe(false);
  });
});

describe('โจหยิน', () => {
  it('ตั้งมั่นฟ่านเฉิง: no strike → a camp; a camp stands in for a guard', () => {
    let s = table(['caoren', 'zhangliao', 'luxun', 'caocao']);
    const c = card('feast');
    me(s, 0).hand = [c];
    s = drive(applyAction(s, 'p0', { type: 'endPlay' }), give('p0', [c.id], 'cards'));
    expect(me(s, 0).plans.map((x) => x.id)).toEqual([c.id]);
    expect(s.current).toBe(1);
    s = drive(strike(s, 1, 0), give('p0', [c.id], 'cards'));
    expect(me(s, 0).hp).toBe(4);
    expect(me(s, 0).plans).toHaveLength(0);
  });

  it('ไม่ทิ้งเมือง: with two camps, tactic damage −1', () => {
    let s = table(['caoren', 'zhangliao', 'luxun', 'caocao']);
    me(s, 0).plans = [card('feast'), card('supply')];
    s.current = 1;
    const d = card('duel');
    me(s, 1).hand = [d];
    s = drive(applyAction(s, 'p1', { type: 'play', cardId: d.id, target: 'p0' }));
    expect(me(s, 0).hp).toBe(4);
  });
});

describe('เตียวคับ', () => {
  it('รู้จักเปลี่ยนนาย: throw a card to pass a delayed tactic on', () => {
    let s = table(['luxun', 'zhanghe', 'zhangliao', 'caocao']);
    const cf = card('confine');
    const pay = card('feast');
    me(s, 0).hand = [cf];
    me(s, 1).hand = [pay];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: cf.id, target: 'p1' }), any(choose('p1', 'p2'), give('p1', [pay.id], 'cards')));
    expect(me(s, 1).delayed).toHaveLength(0);
    expect(me(s, 2).delayed.map((c) => c.id)).toEqual([cf.id]);
  });
});

describe('อองกี๋', () => {
  it('รักษาเมือง: targeted by a tactic → draw one, once a round', () => {
    let s = table(['luxun', 'wangji', 'zhangliao', 'caocao']);
    me(s, 1).hand = [card('feast')];
    for (let i = 0; i < 2; i++) {
      const r = card('raid');
      me(s, 0).hand.push(r);
      s = drive(applyAction(s, 'p0', { type: 'play', cardId: r.id, target: 'p1' }));
    }
    expect(me(s, 1).hand).toHaveLength(0); // 1 + 1 drawn − 2 raided
    expect(me(s, 0).hand).toHaveLength(2);
  });

  it('อ่านใจข้าศึก: before someone’s judgment, the top card may go to the bottom', () => {
    let s = table(['caocao', 'zhangliao', 'wangji', 'luxun']);
    me(s, 1).delayed = [card('lightning', 'spade')];
    const under = card('supply', 'heart');
    const top = card('strike', 'spade');
    stack(s, under, top);
    s = nextTurnOf(s, 1, give('p2', [top.id], 'cards'));
    expect(s.deck[0].id).toBe(top.id);
    expect(me(s, 1).hp).toBe(4); // judged the ♥ instead of the ♠
  });
});

describe('ไขว่เหลียงและไขว่โอ๊ด', () => {
  it('แผนสองพี่น้อง (red = supply) + เกลี้ยกล่อมเกงจิ๋ว', () => {
    let s = table(['kuai', 'zhangliao', 'luxun', 'caocao']);
    const two = [card('feast', 'heart'), card('alliance', 'diamond')];
    me(s, 0).hand = [...two];
    s = drive(useSkill(s, 0, 'twinPlans', two.map((c) => c.id)));
    expect(me(s, 0).hand).toHaveLength(2);
    let t = table(['zhangliao', 'luxun', 'kuai', 'caocao'], roles4);
    me(t, 1).hp = 1;
    t = drive(strike(t, 0, 1));
    expect(me(t, 1).alive).toBe(false);
    expect(me(t, 2).hand).toHaveLength(2);
  });
});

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

describe('บู๊ขิวเขียม', () => {
  it('ภักดีต่อตระกูลโจ: the ruler hurt → draw 1 (2 when he did it)', () => {
    let s = table(['zhangliao', 'luxun', 'guanqiujian', 'caocao'], ['rebel', 'ruler', 'loyal', 'spy']);
    s = drive(strike(s, 0, 1));
    expect(me(s, 2).hand).toHaveLength(1);
    s.current = 2;
    s = drive(strike(s, 2, 1));
    expect(me(s, 2).hand).toHaveLength(3);
  });
});

describe('หวงเยว่อิง', () => {
  it('ช่างประดิษฐ์ + ภรรยาผู้ปราดเปรื่อง', () => {
    let s = table(['huangyueying', 'zhangliao', 'luxun', 'caocao', 'guojia', 'simayi']);
    const sword = card('ironSword');
    s.discard.push(sword, card('strike'));
    const pay = card('feast');
    me(s, 0).hand = [pay];
    s = useSkill(s, 0, 'inventor', [pay.id]);
    expect(me(s, 0).hand.map((c) => c.id)).toEqual([sword.id]);
    me(s, 3).hand = [card('feast')];
    expect(targetsFor(seatsOf(s), 'p0', 'raid')).toContain('p3');
  });
});

describe('เบ้งเฮ็ก', () => {
  it('เจ็ดจับเจ็ดปล่อย: back to 1 HP, the attacker takes two cards', () => {
    let s = table(['zhangliao', 'menghuo', 'luxun', 'caocao']);
    me(s, 1).hp = 1;
    me(s, 1).hand = [card('feast'), card('supply'), card('duel')];
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 1).hand).toHaveLength(1);
    expect(me(s, 0).hand).toHaveLength(2);
  });
});

describe('บังทอง', () => {
  it('แผนห่วงโซ่: hurt one, the other loses 1 HP too', () => {
    let s = table(['pangtong', 'zhangliao', 'luxun', 'caocao']);
    const club = card('feast', 'club');
    me(s, 0).hand = [club];
    s = drive(useSkill(s, 0, 'chainPlan', [club.id], 1), choose('p0', 'p2'));
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).hp).toBe(3);
    expect(me(s, 2).hp).toBe(2);
    expect(me(s, 0).chain).toBeUndefined();
  });

  it('หงส์ร่วงเนินลกฮองโห: his cards go to the chosen player', () => {
    let s = table(['zhangliao', 'pangtong', 'caocao', 'luxun'], roles4);
    me(s, 1).hp = 1;
    me(s, 1).hand = [card('feast'), card('supply')];
    me(s, 1).equip.armor = card('rattan');
    s = drive(strike(s, 0, 1), choose('p1', 'p3'));
    expect(me(s, 1).alive).toBe(false);
    expect(me(s, 3).hand).toHaveLength(3);
  });
});

describe('เกียงอุย', () => {
  it('ศิษย์ขงเบ้ง: look at 3, keep 2, put 1 back; ยกทัพบุกเหนือ at 2 HP draws more', () => {
    let s = table(['jiangwei', 'zhangliao', 'luxun', 'caocao']);
    const look = s.deck.slice(-3).reverse();
    s = nextTurnOf(s, 0);
    expect(me(s, 0).hand).toHaveLength(2);
    expect(s.deck[s.deck.length - 1].id).toBe(look[0].id);
    let t = table(['jiangwei', 'zhangliao', 'luxun', 'caocao']);
    me(t, 0).hp = 2;
    t = nextTurnOf(t, 0);
    expect(me(t, 0).hand).toHaveLength(3);
  });
});

describe('เงียมหงัน', () => {
  it('แม่ทัพหัวขาดไม่จำนน: dying, he strikes back first', () => {
    let s = table(['zhangliao', 'yanyan', 'luxun', 'caocao'], roles4);
    me(s, 1).hp = 1;
    const st = card('strike');
    me(s, 1).hand = [st];
    s = drive(strike(s, 0, 1), give('p1', [st.id], 'cards'));
    expect(me(s, 0).hp).toBe(3);
    expect(me(s, 1).alive).toBe(false);
  });
});

describe('ตันโต๋', () => {
  it('องครักษ์ม้าขาว: whoever attacks his neighbor is one step further', () => {
    const s = table(['zhangliao', 'luxun', 'chendao', 'caocao']);
    expect(distance(s.players, 'p0', 'p1')).toBe(2);
    expect(distance(s.players, 'p2', 'p1')).toBe(1);
  });
});

describe('เสียวเกี้ยว', () => {
  it('เพลงพิณยั่วใจ: strike the chosen one or throw two cards', () => {
    let s = table(['xiaoqiao', 'zhangliao', 'luxun', 'caocao']);
    const h = card('feast', 'heart');
    me(s, 0).hand = [h];
    me(s, 1).hand = [card('supply'), card('duel')];
    s = drive(useSkill(s, 0, 'lureZither', [h.id], 1), choose('p0', 'p2'));
    expect(me(s, 1).hand).toHaveLength(0);
    expect(me(s, 2).hp).toBe(3);
  });

  it('จันทร์ในสายน้ำ: someone else’s ♠ judgment draws one', () => {
    let s = table(['xiaoqiao', 'zhangliao', 'luxun', 'caocao']);
    me(s, 1).delayed = [card('lightning', 'spade')];
    stack(s, card('strike', 'spade'));
    s = nextTurnOf(s, 1);
    expect(me(s, 0).hand).toHaveLength(1);
    expect(me(s, 1).hp).toBe(2);
  });
});

describe('เตียวเจียวและเตียวเหียน', () => {
  it('ขุนนางฝ่ายใน + ค้านศึก', () => {
    let s = table(['zhangzhao', 'zhangliao', 'luxun', 'caocao']);
    const c = card('feast');
    me(s, 0).hand = [c];
    s = drive(useSkill(s, 0, 'innerMinister', [c.id], 1));
    expect(me(s, 1).hand).toHaveLength(1);
    let t = table(['zhangliao', 'zhangzhao', 'luxun', 'caocao']);
    for (let i = 0; i < 2; i++) {
      const v = card('volley');
      me(t, 0).hand.push(v);
      t = drive(applyAction(t, 'p0', { type: 'play', cardId: v.id }));
    }
    expect(me(t, 1).hp).toBe(2); // only the second volley hit
  });
});

describe('เตงฮอง', () => {
  it('ดาบสั้นฝ่าหิมะ: without a weapon, a hit draws one', () => {
    let s = table(['dingfeng', 'zhangliao', 'luxun', 'caocao']);
    s = drive(strike(s, 0, 1));
    expect(me(s, 0).hand).toHaveLength(1);
  });
});

describe('ลกเจ๊ก', () => {
  it('ซ่อนส้มให้แม่: a raided hand card draws one; ดูดาว moves the top card down', () => {
    let s = table(['zhangliao', 'luji', 'luxun', 'caocao']);
    const r = card('raid');
    me(s, 0).hand = [r];
    me(s, 1).hand = [card('feast')];
    s = drive(applyAction(s, 'p0', { type: 'play', cardId: r.id, target: 'p1' }));
    expect(me(s, 1).hand).toHaveLength(1);
    const top = card('strike');
    stack(s, top);
    s = nextTurnOf(s, 1, give('p1', [top.id], 'cards'));
    expect(s.deck[0].id).toBe(top.id);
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

describe('จิวเฟย', () => {
  it('พิณมรดกจิวยี่ + เสียงพิณผิดคีย์', () => {
    let s = table(['zhoufei', 'zhangliao', 'luxun', 'caocao']);
    const d = card('strike', 'diamond');
    me(s, 0).hand = [d];
    me(s, 1).hand = [card('feast')];
    s = drive(useSkill(s, 0, 'inheritedZither', [d.id], 1));
    expect(me(s, 1).hand).toHaveLength(0);
    s.current = 1;
    for (let i = 0; i < 3; i++) {
      const sp = card('supply');
      me(s, 1).hand.push(sp);
      s = drive(applyAction(s, 'p1', { type: 'play', cardId: sp.id }));
    }
    expect(me(s, 0).hand).toHaveLength(1);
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

describe('ขงหยง', () => {
  it('แบ่งสาลี่ + วาจาคมคาย', () => {
    let s = table(['kongrong', 'zhangliao', 'luxun', 'caocao']);
    s = nextTurnOf(s, 0, choose('p0', 'p1'));
    expect(me(s, 0).hand).toHaveLength(2);
    expect(me(s, 1).hand).toHaveLength(1);
    let t = table(['zhangliao', 'kongrong', 'luxun', 'caocao']);
    const d = card('duel');
    me(t, 0).hand = [d];
    const top = card('feast');
    stack(t, top);
    t = drive(applyAction(t, 'p0', { type: 'play', cardId: d.id, target: 'p1' }));
    expect(me(t, 1).hand.map((c) => c.id)).toEqual([top.id]);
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

  it('ราตรีแห่งอ้วนเซีย: his next turn has no play phase', () => {
    let s = table(['ladyzou', 'zhangliao', 'luxun', 'caocao']);
    s = useSkill(s, 0, 'wanchengNight', [], 1);
    s = nextTurnOf(s, 1);
    expect(s.current).toBe(2);
    expect(activeSkills(me(s, 0)).some((x) => x.key === 'wanchengNight')).toBe(false);
  });
});

describe('ม้าเท้ง', () => {
  it('ม้าศึกซีเหลียง + ราชโองการในเข็มขัด', () => {
    let s = table(['mateng', 'zhangliao', 'luxun', 'caocao']);
    expect(distance(s.players, 'p0', 'p2')).toBe(1);
    me(s, 0).equip.horseMinus = card('swiftHorse');
    me(s, 1).equip.horsePlus = card('warHorse');
    s = drive(strike(s, 0, 1));
    expect(me(s, 1).equip.horsePlus).toBeUndefined();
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

describe('เดนห้อง', () => {
  it('คาดการณ์ศึก + คำทัดทาน', () => {
    let s = table(['tianfeng', 'zhangliao', 'luxun', 'caocao']);
    stack(s, card('feast', 'heart'));
    s = nextTurnOf(s, 0, choose('p0', 'red'));
    expect(me(s, 0).hand).toHaveLength(3);
    s = drive(useSkill(s, 0, 'remonstrate', [], 1));
    expect(me(s, 0).hand).toHaveLength(4);
    expect(me(s, 1).hand).toHaveLength(1);
    expect(s.reveal).toBeNull();
  });
});

describe('อิ๋วกิ๊ด', () => {
  it('น้ำมนต์ + วิญญาณหลอกหลอน', () => {
    let s = table(['yuji', 'zhangliao', 'luxun', 'caocao']);
    me(s, 1).hp = 2;
    const club = card('feast', 'club');
    me(s, 0).hand = [club];
    s = useSkill(s, 0, 'holyWater', [club.id], 1);
    expect(me(s, 1).hp).toBe(3);
    let t = table(['zhangliao', 'yuji', 'luxun', 'caocao'], roles4);
    me(t, 1).hp = 1;
    t = drive(strike(t, 0, 1));
    expect(me(t, 0).haunted).toBe(true);
    stack(t, card('strike', 'spade'));
    t = nextTurnOf(t, 0);
    expect(me(t, 0).hp).toBe(3);
  });
});

describe('เขาฮิว', () => {
  it('เปิดโปงอัวเชา: one of A’s cards goes to B, then he draws', () => {
    let s = table(['xuyou', 'zhangliao', 'luxun', 'caocao']);
    const x = card('elixir');
    me(s, 1).hand = [x];
    s = drive(useSkill(s, 0, 'exposeWuchao', [], 1), choose('p0', 'p2'));
    expect(me(s, 2).hand.map((c) => c.id)).toEqual([x.id]);
    expect(me(s, 0).hand).toHaveLength(1);
  });
});

describe('โลติด', () => {
  it('สอนศิษย์ + ปราบโจรโพกผ้าเหลือง', () => {
    let s = table(['luzhi', 'zhangliao', 'luxun', 'caocao']);
    const c = card('feast');
    me(s, 0).hand = [c];
    s = useSkill(s, 0, 'teachStudent', [c.id], 1);
    expect(me(s, 0).hand).toHaveLength(1);
    expect(me(s, 1).hand).toHaveLength(2);
    let t = table(['zhangliao', 'luzhi', 'luxun', 'caocao']);
    const g = card('guard');
    me(t, 1).hand = [g];
    const v = card('volley');
    me(t, 0).hand = [v];
    t = drive(applyAction(t, 'p0', { type: 'play', cardId: v.id }), give('p1', [g.id], 'guard'));
    expect(me(t, 1).hp).toBe(3);
    expect(me(t, 1).hand).toHaveLength(1);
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

  it('ยอมสวามิภักดิ์: dying, give the hand to the attacker and live on 1 HP', () => {
    let s = table(['zhangliao', 'zhangxiu', 'luxun', 'caocao']);
    me(s, 1).hp = 1;
    me(s, 1).hand = [card('feast'), card('supply')];
    s = drive(strike(s, 0, 1), choose('p1', 'yes'));
    expect(me(s, 1).alive).toBe(true);
    expect(me(s, 1).hp).toBe(1);
    expect(me(s, 0).hand).toHaveLength(2);
  });
});
