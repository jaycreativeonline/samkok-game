/**
 * Every general's skills, one real situation each: the skill fires when it should, does what its
 * text says, and respects its limits (once a turn / round / game).
 */
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, getPlayer, zoneCards } from './engine';
import { GENERALS } from './generals';
import { distance } from './rules';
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
