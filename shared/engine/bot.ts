import { CARD_DEFS, isRed, kindOf, matchFilter } from './cards';
import { currentActor, getPlayer, judgeGood, seatsOf, zoneCards } from './engine';
import { isFemale } from './generals';
import { activeSkills, answersPrompt, attackRange, cannotPlayReason, distance, inRange, skillTargets, strikeLimit, validTargets } from './rules';
import type { Action, Card, EffectInfo, GameState, Player } from './types';

/**
 * A simple rule-based bot. It only uses information its player could know:
 * its own hand and role, public roles (ruler / dead players) and the public "heat" score.
 */
export function botAction(s: GameState, botId: string): Action {
  if (currentActor(s) !== botId) throw new Error('not bot turn');
  const me = getPlayer(s, botId);
  if (s.phase === 'role') {
    const left = (s.roleDeck ?? []).map((r, i) => (r ? i : -1)).filter((i) => i >= 0);
    return { type: 'drawRole', index: left[(s.rng >>> 0) % (left.length || 1)] ?? 0 };
  }
  if (s.phase === 'pick' && s.picks?.[botId]) return { type: 'pick', general: choosePick(s.picks[botId], s.rng ^ me.seat) };
  if (s.prompt) return answerPrompt(s, me);
  return playTurn(s, me);
}

/** The role a player is publicly known to have, or null. */
function knownRole(s: GameState, p: Player) {
  return p.role === 'ruler' || !p.alive ? p.role : null;
}

function rebelsMayRemain(s: GameState): boolean {
  const total = s.players.filter((p) => p.role === 'rebel').length;
  const deadRebels = s.players.filter((p) => !p.alive && p.role === 'rebel').length;
  return deadRebels < total;
}

/** Positive = wants to hurt, negative = wants to help, 0 = unsure. */
function attitude(s: GameState, me: Player, other: Player): number {
  if (other.id === me.id) return -10;
  const heat = s.heat[other.id] ?? 0;
  const otherIsRuler = knownRole(s, other) === 'ruler';
  switch (me.role) {
    case 'ruler':
      return heat;
    case 'loyal':
      return otherIsRuler ? -10 : heat;
    case 'rebel':
      return otherIsRuler ? 10 : -heat;
    case 'spy': {
      if (rebelsMayRemain(s)) return otherIsRuler ? -3 : heat;
      // Only the ruler's side is left: knock out loyals first, the ruler last.
      const aliveOthers = s.players.filter((p) => p.alive && p.id !== me.id).length;
      if (otherIsRuler) return aliveOthers === 1 ? 10 : 1;
      return 5;
    }
  }
}

const isEnemy = (s: GameState, me: Player, o: Player) => attitude(s, me, o) > 0;
const isFriend = (s: GameState, me: Player, o: Player) => attitude(s, me, o) < 0;

/** Bots prefer sturdier generals with simple strong skills. */
const PICK_ORDER = [
  'caocao',
  'zhaoyun',
  'guanyu',
  'dongzhuo',
  'zhangfei',
  'lubu',
  'xiahoudun',
  'sunquan',
  'liubei',
  'zhangliao',
  'ganning',
  'yuanshao',
  'zhugeliang',
  'huatuo',
  'guojia',
  'luxun',
  'zhouyu',
  'simayi',
  'sunshangxiang',
  'diaochan',
];
/** Expansion generals slot in at these ranks (lower = picked sooner). */
const PICK_RANK: Record<string, number> = {
  zhoutai: 2,
  huaxiong: 3,
  machao: 4,
  dianwei: 6,
  xuchu: 7,
  huangzhong: 8,
  yanliang: 9,
  xiahouyuan: 10,
  lvmeng: 11,
  weiyan: 12,
  huanggai: 13,
  xunyu: 14,
  zuoci: 15,
  zhangjiao: 16,
  zhurong: 17,
  daqiao: 18,
  sunjian: 5,
  pangde: 6,
  taishici: 7,
  sunce: 8,
  caopi: 9,
  gongsunzan: 10,
  dengai: 11,
  xuhuang: 12,
  yuanshu: 13,
  wangping: 14,
  zhenji: 15,
  lusu: 16,
  caiwenji: 17,
  ladygan: 18,
  liushan: 19,
  zhugezhan: 19,
  caoren: 5,
  menghuo: 6,
  jiaxu: 7,
  zhangxiu: 8,
  jiangwei: 9,
  mateng: 10,
  lukang: 11,
  panfeng: 12,
  yuejin: 13,
  dingfeng: 13,
  haozhao: 14,
  jiling: 14,
  huangyueying: 15,
  pangtong: 15,
  zhangzhao: 16,
  xiaoqiao: 16,
  yanyan: 16,
  chendao: 17,
  zhanghe: 17,
  guanqiujian: 17,
  kuai: 18,
  wangji: 18,
  luji: 18,
  sunliang: 18,
  zhoufei: 18,
  kongrong: 19,
  ladyzou: 19,
  tianfeng: 19,
  yuji: 19,
  xuyou: 19,
  luzhi: 19,
};
function choosePick(options: string[], salt: number): string {
  // Prefer strong generals, with deterministic jitter from the game seed so bots vary from game to game.
  const jitter = (g: string) => {
    let h = salt >>> 0;
    for (let i = 0; i < g.length; i++) h = Math.imul(h ^ g.charCodeAt(i), 2654435761) >>> 0;
    return (h % 1000) / 1000;
  };
  const rank = (g: string) => (PICK_ORDER.includes(g) ? PICK_ORDER.indexOf(g) : (PICK_RANK[g] ?? 20)) / 20 + jitter(g) * 1.2;
  return [...options].sort((a, b) => rank(a) - rank(b))[0];
}

function usable(p: Player) {
  return [...p.hand, ...p.plans];
}

function cardValue(me: Player, c: Card): number {
  switch (kindOf(c)) {
    case 'elixir':
      return 10;
    case 'nullify':
      return 8.5;
    case 'guard':
      return 8;
    case 'poison':
      return 7;
    case 'strike':
      return usable(me).filter((x) => kindOf(x) === 'strike').length > 1 ? 3 : 6;
    case 'weapon':
    case 'armor':
    case 'horsePlus':
    case 'horseMinus':
      return 2;
    default:
      return 5;
  }
}

const cheapest = (me: Player, cards: Card[]) => [...cards].sort((a, b) => cardValue(me, a) - cardValue(me, b));
const dearest = (me: Player, cards: Card[]) => [...cards].sort((a, b) => cardValue(me, b) - cardValue(me, a));

/** How much this effect helps (+) or hurts (−) the bot's side. */
function effectValue(s: GameState, me: Player, eff: EffectInfo): number {
  const src = getPlayer(s, eff.src);
  const tgt = eff.tgt ? getPlayer(s, eff.tgt) : null;
  const side = (p: Player | null) => (p ? -Math.sign(attitude(s, me, p)) : 0); // +1 friend, −1 enemy
  switch (eff.kind) {
    case 'sabotage':
    case 'raid':
    case 'duel':
    case 'volley':
    case 'barbarian':
    case 'confine':
    case 'lightning':
      return -side(tgt) * (tgt?.id === me.id ? 2 : 1);
    case 'supply':
      return side(src);
    case 'alliance':
      return side(src) + side(tgt);
    case 'feast':
      return s.players.filter((p) => p.alive && p.hp < p.maxHp).reduce((n, p) => n + side(p), 0);
    default:
      return 0;
  }
}

function answerPrompt(s: GameState, me: Player): Action {
  const prompt = s.prompt!;
  const task = s.stack[s.stack.length - 1];
  const pass: Action = { type: 'respond', cardIds: [] };
  const key = task?.t === 'choice' ? task.key : '';
  const data = task?.t === 'choice' ? task.data : {};

  if (prompt.kind === 'choose') return { type: 'choose', id: chooseFor(s, me, key, data) };
  if (prompt.kind === 'discard' || prompt.kind === 'cards') return cardsFor(s, me, key, data);

  const matching = cheapest(
    me,
    usable(me).filter((c) => answersPrompt(me, prompt.kind, c, prompt.about, prompt.guardAlso)),
  );

  if (prompt.kind === 'nullify') {
    if (task?.t !== 'window' || !matching.length) return pass;
    const v = effectValue(s, me, task.eff);
    const want = task.cancelled ? v > 0 : v < 0;
    return want ? { type: 'respond', cardIds: [matching[0].id] } : pass;
  }

  if (prompt.kind === 'elixir') {
    if (task?.t !== 'dying' || !matching.length) return pass;
    const dying = getPlayer(s, task.who);
    const save = dying.id === me.id || isFriend(s, me, dying);
    // prefer a real elixir, then poison / red cards
    const pick = matching.find((c) => kindOf(c) === 'elixir') ?? matching[0];
    return save ? { type: 'respond', cardIds: [pick.id] } : pass;
  }

  // Guard / strike when attacked or dueling.
  if (task?.t === 'need') {
    if (task.who !== me.id) {
      // asked to guard for someone else (Sun Quan's ruler skill)
      const protegee = getPlayer(s, task.who);
      return isFriend(s, me, protegee) && matching.length ? { type: 'respond', cardIds: [matching[0].id] } : pass;
    }
    const left = task.left ?? 1;
    if (matching.length && matching.length >= left) return { type: 'respond', cardIds: [matching[0].id] };
    if (prompt.alt && !matching.length && left === 1 && (me.hp <= 2 || usable(me).length >= 4)) {
      return { type: 'respond', cardIds: cheapest(me, usable(me)).slice(0, prompt.alt.count).map((c) => c.id) };
    }
    return pass;
  }
  return matching.length ? { type: 'respond', cardIds: [matching[0].id] } : pass;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function chooseFor(s: GameState, me: Player, key: string, d: any): string {
  const opts = s.prompt!.options ?? [];
  const has = (id: string) => opts.some((o) => o.id === id);
  const players = opts.filter((o) => s.players.some((p) => p.id === o.id)).map((o) => getPlayer(s, o.id));
  switch (key) {
    case 'divineDoctor': {
      const f = players.filter((p) => isFriend(s, me, p)).sort((a, b) => a.hp - b.hp)[0];
      return f?.id ?? 'no';
    }
    case 'qunAlliance': {
      const f = [...players].sort((a, b) => attitude(s, me, a) - attitude(s, me, b))[0];
      return f && !isEnemy(s, me, f) ? f.id : 'no';
    }
    case 'cottage':
      return 'skill';
    case 'bloodSword': {
      const t = getPlayer(s, d.tgt);
      return me.hp >= 3 && isEnemy(s, me, t) && t.hp <= 2 ? 'yes' : 'no';
    }
    case 'eastWind': {
      const j = s.stack[s.stack.length - 2];
      if (j?.t !== 'judge' || !j.card) return 'no';
      const target = getPlayer(s, j.who);
      const good = judgeGood(j.kind, j.card);
      if (good && isEnemy(s, me, target)) return 'yes';
      if (!good && isFriend(s, me, target)) return 'yes';
      return 'no';
    }
    case 'shoulder': {
      const t = getPlayer(s, d.tgt);
      return isFriend(s, me, t) && me.hp > (d.n ?? 1) + 1 ? 'yes' : 'no';
    }
    case 'flee':
      return 'yes';
    case 'meiwuPay':
      return me.hp > 5 ? 'hp' : 'gold';
    case 'sabotage':
    case 'tigerBow': {
      for (const slot of ['armor', 'weapon', 'horsePlus', 'horseMinus']) if (has(`eq:${slot}`)) return `eq:${slot}`;
      return has('hand') ? 'hand' : opts[0].id;
    }
    case 'feign': {
      const src = getPlayer(s, d.src);
      if (isEnemy(s, me, src)) {
        const ally = players.find((p) => isFriend(s, me, p));
        if (ally) return ally.id;
      }
      const foe = [...players].sort((a, b) => attitude(s, me, b) - attitude(s, me, a))[0];
      return foe && isEnemy(s, me, foe) ? foe.id : 'no';
    }
    case 'celebrate': {
      const t = players.filter((p) => isEnemy(s, me, p)).sort((a, b) => a.hp - b.hp)[0];
      return t?.id ?? 'no';
    }
    case 'forcedMarch': {
      // worth one card only when there is a strike to make and someone to hit
      const strikes = usable(me).filter((c) => kindOf(c) === 'strike').length;
      const foes = s.players.filter((p) => p.alive && isEnemy(s, me, p)).length;
      return strikes >= 2 && foes > 0 ? 'skill' : 'normal';
    }
    case 'recommend': {
      // yourself, unless a friend is much shorter of cards
      const f = players.filter((p) => p.id !== me.id && isFriend(s, me, p)).sort((a, b) => a.hand.length - b.hand.length)[0];
      return f && f.hand.length + 2 < me.hand.length ? f.id : me.id;
    }
    case 'tigerWolfB': {
      const foe = [...players].sort((a, b) => attitude(s, me, b) - attitude(s, me, a))[0];
      return foe?.id ?? opts[0].id;
    }
    case 'foresee':
      return opts[(s.rng >>> 3) % 2].id;
    case 'sharePears': {
      const f = players.filter((p) => isFriend(s, me, p)).sort((a, b) => a.hand.length - b.hand.length)[0];
      return f?.id ?? 'normal';
    }
    case 'trident':
    case 'changeMaster':
    case 'kuaiPlan':
    case 'exposeTo': {
      const pick = key === 'exposeTo' ? players.find((p) => isFriend(s, me, p)) ?? players.find((p) => !isEnemy(s, me, p)) : players.filter((p) => isEnemy(s, me, p)).sort((a, b) => a.hp - b.hp)[0];
      return pick?.id ?? (has('no') ? 'no' : opts[0].id);
    }
    case 'chainSecond': {
      const a = getPlayer(s, d.a);
      const foe = players.filter((p) => p.id !== a.id && isEnemy(s, me, p))[0];
      return foe?.id ?? players.find((p) => !isFriend(s, me, p) && p.id !== me.id)?.id ?? opts[0].id;
    }
    case 'inciteStrike': {
      const foe = players.filter((p) => isEnemy(s, me, p)).sort((a, b) => a.hp - b.hp)[0];
      if (foe) return foe.id;
      const unknown = players.find((p) => !isFriend(s, me, p));
      return unknown && me.hp <= 2 ? unknown.id : 'no';
    }
    case 'captureTake':
    case 'greatAxe':
      for (const slot of ['weapon', 'armor', 'horseMinus', 'horsePlus']) if (has(`eq:${slot}`)) return `eq:${slot}`;
      return opts[0].id;
    case 'surrender':
      return 'yes';
    case 'phoenixFall': {
      const f = players.filter((p) => isFriend(s, me, p))[0];
      return f?.id ?? 'no';
    }
    case 'yinping':
      return has('horse') && !has('clubs') ? 'horse' : has('clubs') ? 'clubs' : opts[0].id;
    case 'sevenStepsType':
      // equipment is rarest in a hand: most likely to end with a card taken
      return 'equip';
    case 'transform': {
      const t = players.filter((p) => isEnemy(s, me, p)).sort((a, b) => attitude(s, me, b) - attitude(s, me, a))[0];
      return t?.id ?? 'supply';
    }
  }
  return has('no') ? 'no' : opts[0].id;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function cardsFor(s: GameState, me: Player, key: string, d: any): Action {
  const prompt = s.prompt!;
  const n = prompt.count ?? 0;
  const pool = zoneCards(s, me, prompt).filter((c) => !prompt.filter || matchFilter(c, prompt.filter));
  const take = (cards: Card[]): Action => ({ type: 'respond', cardIds: cards.slice(0, n).map((c) => c.id) });
  const pass: Action = { type: 'respond', cardIds: [] };
  switch (key) {
    case 'longPlan': {
      // keep a defensive card in reserve where it can't be stolen
      const best = dearest(me, pool)[0];
      return best && cardValue(me, best) >= 8 ? take([best]) : pass;
    }
    case 'peachOath': {
      const t = getPlayer(s, d.who);
      return isFriend(s, me, t) && pool.length >= 2 ? take(cheapest(me, pool)) : pass;
    }
    case 'tigerWolfStrike': {
      const b = getPlayer(s, d.b);
      // hit an enemy; otherwise only to keep a valuable card from being taken
      return pool.length && (isEnemy(s, me, b) || !isFriend(s, me, b)) ? take(pool) : pass;
    }
    case 'counter':
    case 'feignStrike': {
      const t = getPlayer(s, d.tgt);
      return isEnemy(s, me, t) && pool.length ? take(pool) : pass;
    }
    case 'unity': {
      const t = getPlayer(s, d.tgt);
      return isFriend(s, me, t) && pool.length ? take(cheapest(me, pool)) : pass;
    }
    case 'trap':
      return pool.length ? take(cheapest(me, pool)) : pass;
    case 'redScarf': {
      const need = s.stack[s.stack.length - 1];
      const guards = usable(me).filter((c) => kindOf(c) === 'guard').length;
      const left = need?.t === 'need' ? (need.left ?? 1) : 1;
      if (!pool.length || guards >= left) return pass;
      const order = ['horseMinus', 'horsePlus', 'weapon', 'armor'];
      return take([...pool].sort((a, b) => order.indexOf(kindOf(a)) - order.indexOf(kindOf(b))));
    }
    case 'sevenStepsDrop': {
      const c = cheapest(me, pool)[0];
      return c && cardValue(me, c) < 8 ? take([c]) : pass;
    }
    case 'sevenStepsTake':
    case 'pearPick':
    case 'exposePick':
      return take(dearest(me, pool));
    case 'ratCaseTake':
      return pool.length ? take(dearest(me, pool)) : pass;
    case 'peekTop': {
      // own turn: keep a good card to draw; otherwise leave the deck alone
      if (d.why !== 'ดูดาว' || !pool.length) return pass;
      return cardValue(me, pool[0]) >= 5 ? pass : take(pool);
    }
    case 'fortress':
      return me.hand.length >= 2 ? take(cheapest(me, pool)) : pass;
    case 'fortGuard':
      return pool.length ? take(cheapest(me, pool)) : pass;
    case 'chencangPay':
    case 'tridentPay':
    case 'changeMasterPay': {
      const c = cheapest(me, pool)[0];
      return c && cardValue(me, c) < 8 ? take([c]) : pass;
    }
    case 'survive': {
      const c = cheapest(me, pool)[0];
      const hurts = ['duel', 'sabotage', 'raid', 'confine'].includes(d.kind);
      return c && hurts && cardValue(me, c) < 8 ? take([c]) : pass;
    }
    case 'seeHand':
      return pass;
    case 'relyGraceGive': {
      const to = getPlayer(s, d.to);
      return pool.length && !isEnemy(s, me, to) ? take(cheapest(me, pool)) : pass;
    }
    case 'spyTake':
    case 'gatherTalent':
      return pool.length ? take(dearest(me, pool)) : pass;
    case 'burnPick': {
      const order = ['horseMinus', 'weapon', 'horsePlus', 'armor'];
      return take([...pool].sort((a, b) => order.indexOf(kindOf(a)) - order.indexOf(kindOf(b))));
    }
  }
  if (prompt.optional) return pass;
  return take(cheapest(me, pool));
}

// ---------------------------------------------------------------- own turn

function playTurn(s: GameState, me: Player): Action {
  const table = seatsOf(s);
  const playable = usable(me).filter((c) => !cannotPlayReason(me, c));
  const byKind = (k: string) => playable.filter((c) => kindOf(c) === k);
  const enemies = (ids: string[]) =>
    ids
      .map((id) => getPlayer(s, id))
      .filter((p) => isEnemy(s, me, p))
      .sort((a, b) => attitude(s, me, b) - attitude(s, me, a) || a.hp - b.hp);
  const friends = (ids: string[]) => ids.map((id) => getPlayer(s, id)).filter((p) => isFriend(s, me, p));
  const skills = activeSkills(me);
  const skill = (key: string) => skills.find((x) => x.key === key);

  // 1. Equipment
  for (const c of playable) {
    const def = CARD_DEFS[c.def];
    if (!def.slot) continue;
    const cur = me.equip[def.slot];
    if (!cur) return { type: 'play', cardId: c.id };
    if (def.slot === 'weapon' && (def.range ?? 1) > (CARD_DEFS[cur.def].range ?? 1)) return { type: 'play', cardId: c.id };
  }
  // Spare equipment → cards
  if (skill('conscript')) {
    const spare = usable(me).find((c) => CARD_DEFS[c.def].slot && me.equip[CARD_DEFS[c.def].slot!]);
    if (spare) return { type: 'skill', key: 'conscript', cardIds: [spare.id] };
  }

  // 2. Healing / drawing
  const elixir = byKind('elixir')[0];
  const selfHeal = !!elixir && validTargets(table, me.id, elixir).includes(me.id);
  if (selfHeal && me.hp < me.maxHp - (me.hand.length > me.hp + 1 ? 0 : 1)) return { type: 'play', cardId: elixir.id, target: me.id };
  if (elixir && (me.hp >= me.maxHp - 1 || !selfHeal)) {
    const hurt = friends(validTargets(table, me.id, elixir)).filter((p) => p.id !== me.id && p.hp <= Math.min(2, p.maxHp - 1)).sort((a, b) => a.hp - b.hp)[0];
    if (hurt) return { type: 'play', cardId: elixir.id, target: hurt.id };
  }
  if (skill('fiveBeasts') && me.hp < me.maxHp - 1) {
    const red = cheapest(me, usable(me).filter((c) => isRed(c) && kindOf(c) !== 'elixir' && cardValue(me, c) < 8))[0];
    if (red) return { type: 'skill', key: 'fiveBeasts', cardIds: [red.id] };
  }
  if (skill('spadeHeal') && me.hp < me.maxHp - 1) {
    const spades = cheapest(me, usable(me).filter((c) => c.suit === 'spade' && kindOf(c) !== 'elixir' && cardValue(me, c) < 8)).slice(0, 2);
    if (spades.length === 2) return { type: 'skill', key: 'spadeHeal', cardIds: spades.map((c) => c.id) };
  }
  if (skill('bloodSweep') && me.hp >= 3) {
    // only worth it when it hurts more enemies than friends
    const others = s.players.filter((p) => p.alive && p.id !== me.id);
    const foes = others.filter((p) => isEnemy(s, me, p)).length;
    const pals = others.filter((p) => isFriend(s, me, p)).length;
    if (foes >= pals + 2) return { type: 'skill', key: 'bloodSweep', cardIds: [] };
  }
  const supply = byKind('supply')[0];
  if (supply) return { type: 'play', cardId: supply.id };
  for (const c of byKind('alliance')) {
    const f = friends(validTargets(table, me.id, c))[0];
    if (f) return { type: 'play', cardId: c.id, target: f.id };
  }
  const feast = byKind('feast')[0];
  if (feast && me.hp < me.maxHp) return { type: 'play', cardId: feast.id };
  const lightning = byKind('lightning')[0];
  if (lightning && me.hp >= 4) return { type: 'play', cardId: lightning.id };

  // 3. Skills that give or take cards
  const gift = skill('gift');
  if (gift && usable(me).length) {
    const opts = skillTargets(table, me.id, gift).map((id) => getPlayer(s, id));
    const f = opts.find((p) => isFriend(s, me, p)) ?? opts.find((p) => !isEnemy(s, me, p));
    if (f) return { type: 'skill', key: 'gift', cardIds: [cheapest(me, usable(me))[0].id], target: f.id };
  }
  const invest = skill('invest');
  if (invest && usable(me).length >= 2) {
    const f = friends(skillTargets(table, me.id, invest)).sort((a, b) => b.hp - a.hp)[0];
    if (f) return { type: 'skill', key: 'invest', cardIds: [cheapest(me, usable(me))[0].id], target: f.id };
  }
  const spy = skill('palaceSpy');
  if (spy) {
    const t = enemies(skillTargets(table, me.id, spy))[0];
    if (t) return { type: 'skill', key: 'palaceSpy', cardIds: [], target: t.id };
  }
  if (skill('burnCamps')) {
    const others = s.players.filter((p) => p.alive && p.id !== me.id);
    const score = others.reduce((n, p) => n + Math.sign(attitude(s, me, p)) * Object.keys(p.equip).length, 0);
    if (score >= 2) return { type: 'skill', key: 'burnCamps', cardIds: [] };
  }

  const tea = skill('teaComfort');
  if (tea) {
    const heart = cheapest(me, usable(me).filter((c) => c.suit === 'heart' && kindOf(c) !== 'elixir'))[0];
    const f = friends(skillTargets(table, me.id, tea)).sort((a, b) => a.hp - a.maxHp - (b.hp - b.maxHp))[0];
    if (heart && f && (f.hp < f.maxHp || cardValue(me, heart) < 5)) return { type: 'skill', key: 'teaComfort', cardIds: [heart.id], target: f.id };
  }
  const bitter = skill('bitterFlesh');
  if (bitter && me.hp >= 3) {
    const t = skillTargets(table, me.id, bitter)
      .map((id) => getPlayer(s, id))
      .filter((p) => !isFriend(s, me, p) && usable(p).length >= 2)
      .sort((a, b) => usable(b).length - usable(a).length)[0];
    if (t) return { type: 'skill', key: 'bitterFlesh', cardIds: [], target: t.id };
  }
  const taiping = skill('taiping');
  if (taiping) {
    const spade = cheapest(me, usable(me).filter((c) => c.suit === 'spade' && cardValue(me, c) < 8))[0];
    const t = enemies(skillTargets(table, me.id, taiping))[0];
    if (spade && t) return { type: 'skill', key: 'taiping', cardIds: [spade.id], target: t.id };
  }
  const tiger = skill('tigerWolf');
  if (tiger) {
    // set an enemy on someone else: whatever they do, the bot's side gains
    const a = enemies(skillTargets(table, me.id, tiger))[0];
    if (a) return { type: 'skill', key: 'tigerWolf', cardIds: [], target: a.id };
  }
  const care = skill('careForHeir');
  if (care && me.hp < me.maxHp && usable(me).length >= 3) {
    const f = friends(skillTargets(table, me.id, care))[0];
    if (f) return { type: 'skill', key: 'careForHeir', cardIds: cheapest(me, usable(me)).slice(0, 2).map((c) => c.id), target: f.id };
  }
  const grace = skill('relyGrace');
  if (grace) {
    const opts = skillTargets(table, me.id, grace).map((id) => getPlayer(s, id));
    const t = opts.find((p) => isFriend(s, me, p)) ?? opts.find((p) => !isEnemy(s, me, p)) ?? opts[0];
    if (t) return { type: 'skill', key: 'relyGrace', cardIds: [], target: t.id };
  }
  const songs = skill('eighteenSongs');
  if (songs) {
    const heart = cheapest(me, usable(me).filter((c) => c.suit === 'heart' && kindOf(c) !== 'elixir' && cardValue(me, c) < 8))[0];
    const hurt = skillTargets(table, me.id, songs)
      .map((id) => getPlayer(s, id))
      .filter((p) => (p.id === me.id || isFriend(s, me, p)) && p.hp < p.maxHp)
      .sort((a, b) => a.hp - b.hp)[0];
    if (heart && hurt) return { type: 'skill', key: 'eighteenSongs', cardIds: [heart.id], target: hurt.id };
  }
  const seven = skill('sevenSteps');
  if (seven && usable(me).length >= 3) {
    const t = enemies(skillTargets(table, me.id, seven))[0];
    if (t) return { type: 'skill', key: 'sevenSteps', cardIds: [cheapest(me, usable(me))[0].id], target: t.id };
  }
  const join = skill('joinAlliance');
  if (join) {
    const heart = cheapest(me, usable(me).filter((c) => c.suit === 'heart' && kindOf(c) !== 'elixir' && cardValue(me, c) < 8))[0];
    const f = friends(skillTargets(table, me.id, join))[0];
    if (heart && f) return { type: 'skill', key: 'joinAlliance', cardIds: [heart.id], target: f.id };
  }
  const inv = skill('inventor');
  if (inv && usable(me).length >= 2) {
    const gear = [...s.discard].reverse().find((c) => CARD_DEFS[c.def].slot);
    if (gear && !me.equip[CARD_DEFS[gear.def].slot!]) {
      const c = cheapest(me, usable(me))[0];
      if (cardValue(me, c) <= 5) return { type: 'skill', key: 'inventor', cardIds: [c.id] };
    }
  }
  if (skill('twinPlans') && usable(me).length >= 3) {
    for (const red of [true, false]) {
      const two = cheapest(me, usable(me).filter((c) => isRed(c) === red && cardValue(me, c) <= 5)).slice(0, 2);
      if (two.length < 2) continue;
      if (red || s.players.some((p) => p.alive && isEnemy(s, me, p) && targetsForSab(s, me, p))) return { type: 'skill', key: 'twinPlans', cardIds: two.map((c) => c.id) };
    }
  }
  const chainS = skill('chainPlan');
  if (chainS) {
    const club = cheapest(me, usable(me).filter((c) => c.suit === 'club' && cardValue(me, c) < 8))[0];
    const foes = enemies(skillTargets(table, me.id, chainS));
    if (club && foes.length >= 2) return { type: 'skill', key: 'chainPlan', cardIds: [club.id], target: foes[0].id };
  }
  const lure = skill('lureZither');
  if (lure) {
    const heart = cheapest(me, usable(me).filter((c) => c.suit === 'heart' && kindOf(c) !== 'elixir' && cardValue(me, c) < 8))[0];
    const a = enemies(skillTargets(table, me.id, lure))[0];
    if (heart && a) return { type: 'skill', key: 'lureZither', cardIds: [heart.id], target: a.id };
  }
  const minister = skill('innerMinister');
  if (minister && usable(me).length >= 2) {
    const f = friends(skillTargets(table, me.id, minister)).filter((p) => p.id !== me.id)[0];
    if (f) return { type: 'skill', key: 'innerMinister', cardIds: [cheapest(me, usable(me))[0].id], target: f.id };
  }
  const rat = skill('ratCase');
  if (rat) {
    const t = enemies(skillTargets(table, me.id, rat)).sort((a, b) => b.hand.length - a.hand.length)[0];
    if (t && t.hand.length >= 2) return { type: 'skill', key: 'ratCase', cardIds: [], target: t.id };
  }
  const incite = skill('incite');
  if (incite) {
    const strikes = usable(me).filter((c) => kindOf(c) === 'strike');
    const f = friends(skillTargets(table, me.id, incite)).find((p) => s.players.some((x) => x.alive && x.id !== me.id && isEnemy(s, me, x) && inRange(table, p, x.id)));
    if (f && strikes.length >= 2) return { type: 'skill', key: 'incite', cardIds: [strikes[0].id], target: f.id };
  }
  const night = skill('wanchengNight');
  if (night) {
    const t = enemies(skillTargets(table, me.id, night)).filter((p) => p.hand.length >= 3)[0];
    if (t) return { type: 'skill', key: 'wanchengNight', cardIds: [], target: t.id };
  }
  const rem = skill('remonstrate');
  if (rem) {
    const opts = skillTargets(table, me.id, rem).map((id) => getPlayer(s, id));
    const t = opts.find((p) => isFriend(s, me, p)) ?? opts.find((p) => !isEnemy(s, me, p)) ?? opts[0];
    if (t) return { type: 'skill', key: 'remonstrate', cardIds: [], target: t.id };
  }
  const water = skill('holyWater');
  if (water) {
    const club = cheapest(me, usable(me).filter((c) => c.suit === 'club' && cardValue(me, c) < 8))[0];
    const hurt = skillTargets(table, me.id, water)
      .map((id) => getPlayer(s, id))
      .filter((p) => p.id === me.id || isFriend(s, me, p))
      .sort((a, b) => a.hp - b.hp)[0];
    if (club && hurt) return { type: 'skill', key: 'holyWater', cardIds: [club.id], target: hurt.id };
  }
  const expose = skill('exposeWuchao');
  if (expose) {
    const a = enemies(skillTargets(table, me.id, expose))[0];
    if (a && s.players.some((p) => p.alive && p.id !== me.id && p.id !== a.id)) return { type: 'skill', key: 'exposeWuchao', cardIds: [], target: a.id };
  }
  const teach = skill('teachStudent');
  if (teach && usable(me).length >= 2) {
    const f = friends(skillTargets(table, me.id, teach))[0];
    if (f) return { type: 'skill', key: 'teachStudent', cardIds: [cheapest(me, usable(me))[0].id], target: f.id };
  }
  if (skill('transform') && usable(me).length >= 4) {
    const two = cheapest(me, usable(me)).slice(0, 2);
    if (two.every((c) => cardValue(me, c) <= 5)) return { type: 'skill', key: 'transform', cardIds: two.map((c) => c.id) };
  }

  // 4. Targeted tactics (and skills that act like them)
  for (const kind of ['confine', 'duel', 'raid', 'sabotage']) {
    for (const c of byKind(kind)) {
      const target = enemies(validTargets(table, me.id, c))[0];
      if (target) return { type: 'play', cardId: c.id, target: target.id };
    }
  }
  const raid100 = skill('raid100');
  if (raid100) {
    const strikes = usable(me).filter((c) => kindOf(c) === 'strike');
    const t = enemies(skillTargets(table, me.id, raid100))[0];
    if (t && strikes.length >= 2) return { type: 'skill', key: 'raid100', cardIds: [strikes[0].id], target: t.id };
  }
  const siege = skill('breakSiege');
  if (siege) {
    const club = cheapest(me, usable(me).filter((c) => c.suit === 'club' && cardValue(me, c) < 8))[0];
    const t = enemies(skillTargets(table, me.id, siege))[0];
    if (club && t) return { type: 'skill', key: 'breakSiege', cardIds: [club.id], target: t.id };
  }
  const duelSkill = skill('shentingDuel');
  if (duelSkill) {
    const strikes = usable(me).filter((c) => kindOf(c) === 'strike');
    const t = enemies(skillTargets(table, me.id, duelSkill))[0];
    if (t && strikes.length >= 2) return { type: 'skill', key: 'shentingDuel', cardIds: [strikes[0].id], target: t.id };
  }
  const zither = skill('inheritedZither');
  if (zither) {
    const dia = cheapest(me, usable(me).filter((c) => c.suit === 'diamond' && cardValue(me, c) < 8))[0];
    const t = enemies(skillTargets(table, me.id, zither))[0];
    if (dia && t) return { type: 'skill', key: 'inheritedZither', cardIds: [dia.id], target: t.id };
  }
  const red = skill('redCliff');
  if (red) {
    const dia = cheapest(me, usable(me).filter((c) => c.suit === 'diamond' && cardValue(me, c) < 8))[0];
    const t = enemies(skillTargets(table, me.id, red))[0];
    if (dia && t) return { type: 'skill', key: 'redCliff', cardIds: [dia.id], target: t.id };
  }

  // 5. Area attacks when they hurt enemies more than friends
  for (const c of [...byKind('volley'), ...byKind('barbarian')]) {
    const others = s.players.filter((p) => p.alive && p.id !== me.id);
    const score = others.reduce((sum, p) => sum + Math.sign(attitude(s, me, p)), 0);
    if (score > 0) return { type: 'play', cardId: c.id };
  }

  // 6. Poison right before a strike that has a target
  const poison = byKind('poison')[0];
  const strikeCard = byKind('strike')[0];
  if (poison && strikeCard && !me.poisoned && enemies(validTargets(table, me.id, strikeCard)).length > 0) {
    return { type: 'play', cardId: poison.id };
  }

  // 6b. Skills that make the next strike hit harder or further
  if (strikeCard && me.strikesUsed < strikeLimit(me)) {
    const anyFoe = s.players.some((p) => p.alive && p.id !== me.id && isEnemy(s, me, p));
    const strip = skill('stripArmor');
    if (strip && !me.bonusDmg && enemies(validTargets(table, me.id, strikeCard)).length) {
      const spare = usable(me).find((c) => CARD_DEFS[c.def].slot);
      if (spare) return { type: 'skill', key: 'stripArmor', cardIds: [spare.id] };
    }
    const inReach = enemies(validTargets(table, me.id, strikeCard));
    if (skill('coffin') && inReach.some((p) => p.hp <= 2)) return { type: 'skill', key: 'coffin', cardIds: [] };
    if (skill('yinping') && anyFoe && !inReach.length) {
      const horse = me.equip.horsePlus || me.equip.horseMinus;
      const clubs = usable(me).filter((c) => c.suit === 'club' && kindOf(c) !== 'strike').length;
      if (horse || clubs >= 2) return { type: 'skill', key: 'yinping', cardIds: [] };
    }
    if (skill('ziwuValley') && me.hp >= 3 && anyFoe && !me.freeReach) {
      const far = s.players.filter((p) => p.alive && p.id !== me.id && isEnemy(s, me, p) && !inRange(table, me, p.id));
      const weak = enemies(validTargets(table, me.id, strikeCard)).some((p) => p.hp <= 2);
      if (far.length || weak) return { type: 'skill', key: 'ziwuValley', cardIds: [] };
    }
  }
  const mz = skill('mianzhu');
  if (mz && me.hp >= 3) {
    const t = enemies(skillTargets(table, me.id, mz)).find((p) => p.hp <= me.hp - 1);
    if (t) return { type: 'skill', key: 'mianzhu', cardIds: [], target: t.id };
  }
  const knives = skill('flyingKnives');
  if (knives) {
    const dia = cheapest(me, usable(me).filter((c) => c.suit === 'diamond' && kindOf(c) !== 'elixir' && cardValue(me, c) < 8))[0];
    const t = enemies(skillTargets(table, me.id, knives))[0];
    if (dia && t) return { type: 'skill', key: 'flyingKnives', cardIds: [dia.id], target: t.id };
  }

  // 7. Strike
  for (const c of byKind('strike')) {
    let target = enemies(validTargets(table, me.id, c))[0];
    // Late in the game a ruler-side bot with no leads strikes an unknown player rather than stalling.
    if (!target && s.turn > 25 && (me.role === 'ruler' || me.role === 'loyal')) {
      target = s.players
        .filter((p) => p.alive && p.id !== me.id && attitude(s, me, p) >= 0 && !(me.noStrikeFemale && isFemale(p)))
        .filter((p) => distance(s.players, me.id, p.id) <= attackRange(me))[0];
    }
    if (target) return { type: 'play', cardId: c.id, target: target.id };
  }
  // Strikes made from other cards
  if (me.strikesUsed < strikeLimit(me)) {
    const hefei = skill('hefei');
    const guards = usable(me).filter((c) => kindOf(c) === 'guard');
    if (hefei && guards.length >= 2) {
      const t = enemies(skillTargets(table, me.id, hefei))[0];
      if (t) return { type: 'skill', key: 'hefei', cardIds: [guards[0].id], target: t.id };
    }
    const drill = skill('drill');
    if (drill && usable(me).length >= 4) {
      const t = enemies(skillTargets(table, me.id, drill))[0];
      if (t) return { type: 'skill', key: 'drill', cardIds: cheapest(me, usable(me)).slice(0, 2).map((c) => c.id), target: t.id };
    }
  }
  return { type: 'endPlay' };
}

/** Could this bot's sabotage reach that player? */
function targetsForSab(s: GameState, me: Player, p: Player): boolean {
  return skillTargets(seatsOf(s), me.id, { key: 'x', label: '', count: 0, filter: 'any', zone: 'usable', target: 'sabotage' }).includes(p.id);
}
