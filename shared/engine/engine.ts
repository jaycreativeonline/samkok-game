import { buildDeck, CARD_DEFS, cardLabel, isDelayedKind, isRed, isTacticKind, kindOf, matchFilter, SUIT_SYMBOL } from './cards';
import { GENERALS, hasSkill, isFemale, kingdomOf, type SkillKey } from './generals';
import { randInt, shuffle } from './rng';
import { activeSkills, answersPrompt, cannotPlayReason, distance, handLimit, inRange, skillSpec, skillTargets, strikeLimit, targetsFor, validTargets } from './rules';
import type {
  EquipSlot,
  Fx, Action, Card, CardKind, EffectInfo, GameState, JudgeKind, Player, Prompt, Role, SeatInfo, Task, Timers, Winner } from './types';
import { cleanTimers } from './types';

export const ROLE_NAMES: Record<Role, string> = {
  ruler: 'จักรพรรดิ',
  loyal: 'ภักดี',
  rebel: 'กบฏ',
  spy: 'ทรยศ',
};

export const WINNER_TEXT: Record<Winner, string> = {
  ruler: 'ฝ่ายจักรพรรดิชนะ!',
  rebel: 'ฝ่ายกบฏชนะ!',
  spy: 'ทรยศชนะ!',
};

export const ROLE_SETS: Record<number, Role[]> = {
  4: ['ruler', 'loyal', 'rebel', 'spy'],
  5: ['ruler', 'loyal', 'rebel', 'rebel', 'spy'],
  6: ['ruler', 'loyal', 'rebel', 'rebel', 'rebel', 'spy'],
  7: ['ruler', 'loyal', 'loyal', 'rebel', 'rebel', 'rebel', 'spy'],
  8: ['ruler', 'loyal', 'loyal', 'rebel', 'rebel', 'rebel', 'rebel', 'spy'],
};

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;
const LOG_LIMIT = 80;
const MAX_GOLD = 4;

export class GameError extends Error {}

// ---------------------------------------------------------------- setup

export interface GameOptions {
  /** Let players choose their general (default). false = deal generals at random. */
  pickGenerals?: boolean;
  /** Players draw their own face-down role card (humans first, then bots) instead of being dealt one. */
  drawRoles?: boolean;
  /** Answer and tap-the-deck clocks, in seconds. */
  timers?: Timers;
  /** Test mode: the generals, roles and starting hands are chosen instead of dealt. */
  sandbox?: SandboxSetup;
}

/** A test game set up by hand (all by player id; anything missing is dealt as usual). */
export interface SandboxSetup {
  generals?: Record<string, string>;
  roles?: Record<string, Role>;
  /** The exact starting hand, as card kinds (replaces the random hand). */
  hands?: Record<string, string[]>;
}

/** Generals dealt to each player to choose from (fewer at a full table, so no two players share one). */
const PLAYER_CHOICES = 3;

function newPlayer(info: SeatInfo, seat: number, role: Role): Player {
  return {
    id: info.id,
    name: info.name,
    seat,
    general: '',
    role,
    hp: 0,
    maxHp: 0,
    hand: [],
    equip: {},
    delayed: [],
    plans: [],
    gold: 0,
    alive: true,
    isBot: info.isBot,
    strikesUsed: 0,
    bonusStrikes: 0,
    struck: false,
    rageNext: false,
    skipPlay: false,
    noStrikeFemale: false,
    turnUsed: [],
    roundUsed: [],
    gameUsed: [],
  };
}

export function createGame(seats: SeatInfo[], seed: number, opts: GameOptions = {}): GameState {
  if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    throw new GameError(`ต้องมีผู้เล่น ${MIN_PLAYERS}-${MAX_PLAYERS} คน`);
  }
  const s: GameState = {
    version: 2,
    rng: seed | 0,
    deck: [],
    discard: [],
    players: [],
    current: 0,
    phase: 'pick',
    pool: [],
    pickOptions: [],
    stack: [],
    prompt: null,
    reveal: null,
    log: [],
    winner: null,
    turn: 1,
    seq: 0,
    heat: {},
  };
  if (opts.timers) s.timers = cleanTimers(opts.timers);
  s.deck = shuffle(s, buildDeck());
  const roles = shuffle(s, [...ROLE_SETS[seats.length]]);
  s.pool = shuffle(s, Object.keys(GENERALS));
  // Seats are dealt at random, not in joining order, so where someone sits says nothing about their role.
  seats = shuffle(s, [...seats]);

  if (opts.drawRoles) {
    // Everyone sits at a random seat with no role yet; the cards lie face down and each player takes one.
    s.players = seats.map((info, seat) => newPlayer(info, seat, 'rebel'));
    for (const p of s.players) s.heat[p.id] = 0;
    s.phase = 'role';
    s.roleDeck = roles;
    // humans draw first, in a random order of their own
    s.drawOrder = [...shuffle(s, s.players.filter((p) => !p.isBot)), ...s.players.filter((p) => p.isBot)].map((p) => p.id);
    s.pickGenerals = opts.pickGenerals !== false;
    log(s, `การ์ดบทบาท ${roles.length} ใบคว่ำอยู่บนโต๊ะ — ทุกคนจับชะตาของตัวเอง`);
    offerRole(s);
    return s;
  }

  if (opts.sandbox?.roles) {
    // roles asked for are given first; the others are dealt from what is left
    const want = opts.sandbox.roles;
    const left = [...roles];
    const fixed = seats.map((info) => {
      const r = want[info.id];
      if (!r || !left.includes(r)) return null;
      left.splice(left.indexOf(r), 1);
      return r;
    });
    roles.splice(0, roles.length, ...fixed.map((r) => r ?? left.shift()!));
  }
  if (opts.sandbox) {
    const rulerAt = roles.indexOf('ruler');
    const order = seats.map((_, i) => (i + rulerAt) % seats.length);
    s.players = order.map((seatIdx, seat) => newPlayer(seats[seatIdx], seat, roles[seatIdx]));
    for (const p of s.players) s.heat[p.id] = 0;
    s.phase = 'pick';
    const chosen = opts.sandbox.generals ?? {};
    const taken = new Set(Object.values(chosen).filter((g) => GENERALS[g]));
    s.pool = s.pool.filter((g) => !taken.has(g));
    for (const p of s.players) p.general = GENERALS[chosen[p.id]] ? chosen[p.id] : s.pool.shift()!;
    finishSetup(s, opts.sandbox.hands);
    run(s);
    return s;
  }

  // The ruler sits in seat 0 and takes the first turn; the rest keep their order.
  const rulerIdx = roles.indexOf('ruler');
  const order = seats.map((_, i) => (i + rulerIdx) % seats.length);
  s.players = order.map((seatIdx, seat) => newPlayer(seats[seatIdx], seat, roles[seatIdx]));
  for (const p of s.players) s.heat[p.id] = 0;
  beginGenerals(s, opts.pickGenerals !== false);
  return s;
}

function beginGenerals(s: GameState, pick: boolean) {
  s.phase = 'pick';
  if (!pick) {
    for (const p of s.players) p.general = s.pool.shift()!;
    finishSetup(s);
    run(s);
  } else {
    dealPicks(s);
  }
}

const ROLE_GOAL: Record<Role, string> = {
  ruler: 'ปกป้องตัวเอง แล้วกำจัดกบฏและทรยศให้หมด',
  loyal: 'ปกป้องจักรพรรดิ ชนะไปพร้อมกับจักรพรรดิ',
  rebel: 'โค่นจักรพรรดิให้ได้',
  spy: 'อยู่รอดเป็นคนสุดท้าย โดยกำจัดจักรพรรดิเป็นคนสุดท้าย',
};
export { ROLE_GOAL };

/** Everyone takes a role card at the same time: no question to anyone in particular. */
function offerRole(s: GameState) {
  s.prompt = null;
}

/** Who may take a role card now: every person still without one at once; bots only once the people are done. */
export function roleDrawers(s: GameState): string[] {
  if (s.phase !== 'role' || !s.drawOrder) return [];
  const humans = s.drawOrder.filter((id) => !getPlayer(s, id).isBot);
  return humans.length ? humans : s.drawOrder.slice(0, 1);
}

function drawRole(s: GameState, me: Player, index: number) {
  const deck = s.roleDeck!;
  if (!s.drawOrder!.includes(me.id)) throw new GameError('คุณหยิบการ์ดบทบาทไปแล้ว');
  if (!roleDrawers(s).includes(me.id)) throw new GameError('รอผู้เล่นคนอื่นหยิบก่อน');
  if (!Number.isInteger(index) || index < 0 || index >= deck.length) throw new GameError('เลือกการ์ดใบนี้ไม่ได้');
  // the cards keep their places on the table, so two people tapping at once can't take the same one
  const role = deck[index];
  if (!role) throw new GameError('การ์ดใบนี้มีคนหยิบไปแล้ว');
  deck[index] = null;
  me.role = role;
  s.drawOrder = s.drawOrder!.filter((id) => id !== me.id);
  log(s, me.role === 'ruler' ? `👑 ${me.name} หยิบได้การ์ดจักรพรรดิ!` : `${me.name} หยิบการ์ดบทบาทแล้ว`);
  if (s.drawOrder.length) return;
  // Everyone has a role: the ruler moves to seat 0 and the table keeps its order around them.
  const n = s.players.length;
  const r = s.players.findIndex((p) => p.role === 'ruler');
  s.players = s.players.map((_, i) => s.players[(i + r) % n]);
  s.players.forEach((p, i) => (p.seat = i));
  s.current = 0;
  delete s.roleDeck;
  delete s.drawOrder;
  const pick = s.pickGenerals !== false;
  delete s.pickGenerals;
  beginGenerals(s, pick);
}

/** Everyone is dealt their own generals to choose from at the same time; no two players share an option. */
function dealPicks(s: GameState) {
  s.pickOptions = [];
  s.prompt = null;
  shuffle(s, s.pool);
  const per = Math.max(1, Math.min(PLAYER_CHOICES, Math.floor(s.pool.length / s.players.length)));
  s.picks = {};
  for (const p of s.players) s.picks[p.id] = s.pool.splice(0, per);
  log(s, `ทุกคนเลือกขุนพลพร้อมกัน — ได้ตัวเลือกคนละ ${per} ใบ ไม่ซ้ำกับใคร`);
}

/** Players who still have to choose their general. */
export function stillPicking(s: GameState): string[] {
  if (s.phase !== 'pick' || !s.picks) return [];
  return s.players.filter((p) => !p.general && s.picks![p.id]?.length).map((p) => p.id);
}

function pickGeneral(s: GameState, me: Player, general: string) {
  const mine = s.picks?.[me.id];
  if (me.general) throw new GameError('คุณเลือกขุนพลไปแล้ว');
  if (!mine || !mine.includes(general)) throw new GameError('เลือกขุนพลนี้ไม่ได้');
  me.general = general;
  // the cards not taken go back to the pool
  s.pool.push(...mine.filter((g) => g !== general));
  delete s.picks![me.id];
  log(s, `${me.name} เลือกขุนพลแล้ว`);
  if (stillPicking(s).length) return;
  delete s.picks;
  const ruler = s.players.find((p) => p.role === 'ruler');
  log(s, `ทุกคนเลือกขุนพลครบแล้ว${ruler ? ` — จักรพรรดิ ${ruler.name} คือ ${GENERALS[ruler.general].name}` : ''}`);
  s.current = 0;
  finishSetup(s);
}

/** Cards each player is dealt when the game starts. */
const START_HAND = 5;

/** Everyone has a general: set life, deal starting hands and begin the first turn. */
function finishSetup(s: GameState, hands?: Record<string, string[]>) {
  const n = s.players.length;
  for (const p of s.players) {
    p.maxHp = GENERALS[p.general].hp + (p.role === 'ruler' && n >= 5 ? 1 : 0);
    p.hp = p.maxHp;
    const wanted = hands?.[p.id]?.filter((d) => CARD_DEFS[d]);
    if (wanted?.length) p.hand = wanted.map((d) => takeCard(s, d));
    else draw(s, p, START_HAND);
  }
  s.current = 0;
  s.pool = [];
  s.phase = 'play';
  log(s, `เริ่มเกม! ${s.players[0].name} (${GENERALS[s.players[0].general].name}) เป็นจักรพรรดิ`);
  startTurn(s);
}

// ---------------------------------------------------------------- test mode

/** A card of this kind for the test mode: from the deck, else the discard pile, else a new one. */
function takeCard(s: GameState, def: string): Card {
  for (const pile of [s.deck, s.discard]) {
    for (let i = pile.length - 1; i >= 0; i--) if (pile[i].def === def) return pile.splice(i, 1)[0];
  }
  const all = [...s.deck, ...s.discard, ...s.players.flatMap((p) => [...p.hand, ...p.plans, ...p.delayed, ...Object.values(p.equip)])];
  const id = all.reduce((m, c) => Math.max(m, c!.id), 0) + 1;
  return { id, def, suit: 'heart', rank: 7 };
}

/** Test mode: put a card of this kind into a player's hand. */
export function sandboxGive(prev: GameState, playerId: string, def: string): GameState {
  if (!CARD_DEFS[def]) throw new GameError('ไม่มีการ์ดชนิดนี้');
  const s: GameState = structuredClone(prev);
  const p = getPlayer(s, playerId);
  p.hand.push(takeCard(s, def));
  fx(s, { kind: 'draw', to: p.id, label: '1' });
  log(s, `🧪 โหมดทดสอบ: ${who(p)} ได้การ์ด ${CARD_DEFS[def].name}`);
  s.seq++;
  return s;
}

/** Test mode: back to full health. */
export function sandboxHeal(prev: GameState, playerId: string): GameState {
  const s: GameState = structuredClone(prev);
  const p = getPlayer(s, playerId);
  if (!p.alive) throw new GameError('ผู้เล่นนี้สิ้นชีพแล้ว');
  p.hp = p.maxHp;
  fx(s, { kind: 'heal', to: p.id, label: 'เต็ม' });
  log(s, `🧪 โหมดทดสอบ: ${who(p)} ฟื้นพลังชีวิตเต็ม`);
  s.seq++;
  return s;
}

// ---------------------------------------------------------------- helpers

function fx(s: GameState, e: Omit<Fx, 'n'>) {
  s.fxN = (s.fxN ?? 0) + 1;
  (s.fx ??= []).push({ ...e, n: s.fxN });
  if (s.fx.length > 40) s.fx.splice(0, s.fx.length - 40);
}

function log(s: GameState, msg: string) {
  s.log.push(msg);
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
}

export function getPlayer(s: GameState, id: string): Player {
  const p = s.players.find((x) => x.id === id);
  if (!p) throw new GameError('ไม่พบผู้เล่น');
  return p;
}

const who = (p: Player) => `${p.name}`;
const gname = (p: Player) => GENERALS[p.general]?.name ?? '';
const skillName = (p: Player, key: SkillKey) => GENERALS[p.general]?.skills.find((x) => x.key === key)?.name ?? key;

function draw(s: GameState, p: Player, n: number) {
  let got = 0;
  for (let i = 0; i < n; i++) {
    if (s.deck.length === 0) {
      if (s.discard.length === 0) break;
      s.deck = shuffle(s, s.discard);
      s.discard = [];
      log(s, 'สับกองทิ้งเป็นกองจั่วใหม่');
    }
    p.hand.push(s.deck.pop()!);
    got++;
  }
  // tells the clients to fly this many cards from the deck to this player (however they were drawn)
  if (got) fx(s, { kind: 'draw', to: p.id, label: String(got) });
}

function drawLog(s: GameState, p: Player, n: number, why: string) {
  draw(s, p, n);
  log(s, `${who(p)} ${why} จั่ว ${n} ใบ`);
}

function revealTop(s: GameState): Card | null {
  if (s.deck.length === 0) {
    s.deck = shuffle(s, s.discard);
    s.discard = [];
  }
  const c = s.deck.pop();
  if (!c) return null;
  s.discard.push(c);
  return c;
}

/** Hand + plans: everything a player can play or answer with. */
function usable(p: Player): Card[] {
  return [...p.hand, ...p.plans];
}

function equipCards(p: Player): Card[] {
  return Object.values(p.equip) as Card[];
}

/** Hand + equipment (what sabotage / raid can hit). */
function exposed(p: Player): Card[] {
  return [...p.hand, ...equipCards(p)];
}

/** What can be stripped from a player: each piece of equipment, or a random card from the hand. */
function stripOptions(t: Player): { id: string; label: string }[] {
  const opts = (Object.keys(t.equip) as (keyof typeof t.equip)[]).map((slot) => ({ id: `eq:${slot}`, label: `ถอด${CARD_DEFS[t.equip[slot]!.def].name}` }));
  if (t.hand.length) opts.push({ id: 'hand', label: `ทิ้งการ์ดสุ่มในมือ 1 ใบ (มี ${t.hand.length} ใบ)` });
  return opts;
}

function stripApply(s: GameState, t: Player, opt: string | null, icon: string, prefix: string) {
  if (opt === 'hand' && t.hand.length) {
    const c = t.hand.splice(randInt(s, t.hand.length), 1)[0];
    s.discard.push(c);
    log(s, `${icon} ${prefix}${who(t)} ทิ้ง ${cardLabel(c)} (สุ่มจากมือ)`);
    lostHandCard(s, t);
  } else if (opt?.startsWith('eq:')) {
    const slot = opt.slice(3) as keyof typeof t.equip;
    const c = t.equip[slot];
    if (!c) throw new GameError('ไม่มีอุปกรณ์นี้');
    delete t.equip[slot];
    s.discard.push(c);
    log(s, `${icon} ${prefix}${who(t)} ถูกถอด ${cardLabel(c)}`);
  } else throw new GameError('ตัวเลือกไม่ถูกต้อง');
}

/** Take a card out of wherever this player holds it (hand, plans or equipment). */
function removeCard(p: Player, cardId: number): Card {
  let i = p.hand.findIndex((c) => c.id === cardId);
  if (i >= 0) return p.hand.splice(i, 1)[0];
  i = p.plans.findIndex((c) => c.id === cardId);
  if (i >= 0) return p.plans.splice(i, 1)[0];
  for (const slot of Object.keys(p.equip) as (keyof typeof p.equip)[]) {
    if (p.equip[slot]?.id === cardId) {
      const c = p.equip[slot]!;
      delete p.equip[slot];
      return c;
    }
  }
  throw new GameError('ไม่มีการ์ดใบนี้');
}

function discardFrom(s: GameState, p: Player, cardId: number): Card {
  const c = removeCard(p, cardId);
  s.discard.push(c);
  return c;
}

function giveCard(from: Player, to: Player, cardId: number): Card {
  const c = removeCard(from, cardId);
  to.hand.push(c);
  return c;
}

/** Removes a random card from hand or equipment. */
function removeRandomExposed(s: GameState, p: Player): { card: Card; fromHand: boolean } | null {
  const pool = exposed(p);
  if (pool.length === 0) return null;
  const card = pool[randInt(s, pool.length)];
  const fromHand = p.hand.includes(card);
  removeCard(p, card.id);
  return { card, fromHand };
}

/** ลกเจ๊ก draws when someone else takes or knocks a card out of his hand. */
function lostHandCard(s: GameState, p: Player) {
  if (p.alive && hasSkill(p, 'hideOrange')) drawLog(s, p, 1, 'ซ่อนส้มให้แม่:');
}

/** The top card of the deck, shuffling the discard pile in when the deck is empty. */
function topCard(s: GameState): Card | undefined {
  if (s.deck.length === 0 && s.discard.length) {
    s.deck = shuffle(s, s.discard);
    s.discard = [];
    log(s, 'สับกองทิ้งเป็นกองจั่วใหม่');
  }
  return s.deck[s.deck.length - 1];
}

/** At least k cards in the deck (the shuffled discard pile goes underneath). */
function ensureDeck(s: GameState, k: number) {
  if (s.deck.length >= k || !s.discard.length) return;
  s.deck = [...shuffle(s, s.discard), ...s.deck];
  s.discard = [];
  log(s, 'สับกองทิ้งเป็นกองจั่วใหม่');
}

function heal(s: GameState, p: Player, n: number) {
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + n);
  if (p.hp > before) fx(s, { kind: 'heal', to: p.id, label: `+${p.hp - before}` });
}

function tableFor(s: GameState) {
  return s.players.map((p) => ({ ...p, cardCount: exposed(p).length, handCount: p.hand.length }));
}

function alivePlayers(s: GameState) {
  return s.players.filter((p) => p.alive);
}

/** Living players, starting from the current player, clockwise. */
function fromCurrent(s: GameState): Player[] {
  const n = s.players.length;
  const out: Player[] = [];
  for (let i = 0; i < n; i++) {
    const p = s.players[(s.current + i) % n];
    if (p.alive) out.push(p);
  }
  return out;
}

/** A leader's ⭐ only works while another general of the same kingdom is alive. */
function leaderActive(s: GameState, p: Player): boolean {
  return s.players.some((o) => o.alive && o.id !== p.id && kingdomOf(o) === kingdomOf(p));
}

function holders(s: GameState, key: SkillKey): Player[] {
  return fromCurrent(s).filter((p) => hasSkill(p, key));
}

const used = (list: string[], key: string) => list.includes(key);

/** Who has to act next (null when the game is over). */
export function currentActor(s: GameState): string | null {
  if (s.phase === 'over') return null;
  // A question put to several players at once: bots answer one by one, people answer whenever they like.
  if (s.prompt?.group) return s.prompt.group.find((id) => getPlayer(s, id).isBot) ?? null;
  // Role cards: people take theirs whenever they like (no single actor); bots go one by one afterwards.
  if (s.phase === 'role') return roleDrawers(s).find((id) => getPlayer(s, id).isBot) ?? null;
  // While everyone picks at once there is no single actor: bots go one by one, humans act whenever they like.
  if (s.phase === 'pick' && s.picks) {
    const waiting = stillPicking(s);
    return waiting.find((id) => getPlayer(s, id).isBot) ?? null;
  }
  if (s.prompt) return s.prompt.player;
  return s.players[s.current].id;
}

function adjustHeat(s: GameState, src: Player, tgt: Player) {
  if (src.id === tgt.id) return;
  if (tgt.role === 'ruler') s.heat[src.id] += 2;
  else if (s.heat[tgt.id] > 0) s.heat[src.id] -= 1;
  else if (s.heat[tgt.id] < 0) s.heat[src.id] += 1;
}

function friendlyHeat(s: GameState, src: Player, tgt: Player) {
  if (src.id === tgt.id) return;
  if (tgt.role === 'ruler') s.heat[src.id] -= 1;
}

function choice(s: GameState, key: string, whoId: string, data: object = {}) {
  s.stack.push({ t: 'choice', key, who: whoId, data });
}

// ---------------------------------------------------------------- turn flow

function startTurn(s: GameState) {
  s.stack.push({ t: 'turnStart', stage: 0 });
}

function nextTurn(s: GameState) {
  if (s.phase === 'over') return;
  const n = s.players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (s.current + i) % n;
    if (s.players[idx].alive) {
      s.current = idx;
      break;
    }
  }
  s.turn++;
  startTurn(s);
}

function stepTurnStart(s: GameState, task: Extract<Task, { t: 'turnStart' }>) {
  const p = s.players[s.current];
  if (!p.alive) return pop(s);
  switch (task.stage++) {
    case 0: {
      for (const x of s.players) {
        x.turnUsed = [];
        x.rangeBonus = 0;
      }
      p.roundUsed = [];
      p.strikesUsed = 0;
      p.bonusStrikes = (p.rageNext ? 1 : 0) + (hasSkill(p, 'heBeiDuo') ? 1 : 0);
      if (p.rageNext) log(s, `🔥 ${who(p)} เจ็บแล้วเดือด: เทิร์นนี้โจมตีได้เพิ่ม 1 ครั้ง`);
      p.bonusDmg = 0;
      p.freeReach = false;
      p.chain = undefined; // บังทอง's chain lasts until his next turn
      p.rageNext = false;
      p.struck = false;
      p.skipPlay = false;
      p.noStrikeFemale = false;
      p.poisoned = false;
      p.poisonUsed = false;
      log(s, `— เทิร์นที่ ${s.turn}: ${who(p)} (${gname(p)})`);
      return;
    }
    case 1: {
      if (hasSkill(p, 'throneHeal') && p.hp < p.maxHp) {
        heal(s, p, 1);
        log(s, `👑 ${who(p)} ราชันเหนือบัลลังก์: ฟื้นพลังชีวิต 1 หน่วย (→ ${p.hp})`);
      }
      if (p.invest) {
        const t = s.players.find((x) => x.id === p.invest);
        p.invest = undefined;
        if (t?.alive) drawLog(s, p, 2, `ลงทุนคนได้ผล (${who(t)} ยังมีชีวิต)`);
      }
      if (hasSkill(p, 'yijingFort') && p.hp <= 2) drawLog(s, p, 1, 'ป้อมอี้จิง');
      if (hasSkill(p, 'fatherLegacy') && p.hp <= 2 && leaderActive(s, p)) drawLog(s, p, 2, 'สืบทอดบิดา');
      if (hasSkill(p, 'jadeSeal') && leaderActive(s, p)) s.stack.push({ t: 'judge', who: p.id, kind: 'jadeSeal', card: null, asked: false });
      if (p.haunted) s.stack.push({ t: 'judge', who: p.id, kind: 'haunt', card: null, asked: false });
      return;
    }
    case 2: {
      if (hasSkill(p, 'divineDoctor') && s.players.some((x) => x.alive && x.id !== p.id && x.hp < x.maxHp)) {
        choice(s, 'divineDoctor', p.id);
      }
      return;
    }
    case 3: {
      if (hasSkill(p, 'qunAlliance') && leaderActive(s, p)) choice(s, 'qunAlliance', p.id);
      if (hasSkill(p, 'foresee')) choice(s, 'foresee', p.id);
      if (hasSkill(p, 'stargaze')) choice(s, 'peekTop', p.id, { why: 'ดูดาว' });
      if (p.delayed.length) for (const w of holders(s, 'readEnemy')) choice(s, 'peekTop', w.id, { why: 'อ่านใจข้าศึก' });
      return;
    }
    case 4: {
      // Judgment phase: resolve delayed tactics, newest first.
      if (p.delayed.length > 0) {
        task.stage = 4; // come back here until none are left
        const card = p.delayed.pop()!;
        const kind = kindOf(card);
        // no nullify here: delayed tactics can only be nullified when they are laid down
        s.stack.push({ t: 'effect', eff: { kind, src: p.id, tgt: p.id }, card });
      }
      return;
    }
    case 5: {
      if (p.skipPlay) {
        // confined: no drawing and no playing this turn
        p.skipDraw = false;
        log(s, `🔒 ${who(p)} ถูกกักบริเวณ ข้ามช่วงจั่ว`);
      } else if (p.skipDraw) {
        p.skipDraw = false;
        log(s, `👑 ${who(p)} ข้ามช่วงจั่ว (ราชันไม่สิ้นชีพ)`);
      } else if (hasSkill(p, 'cottage')) {
        choice(s, 'cottage', p.id);
      } else {
        const n = drawCount(s, p);
        if (hasSkill(p, 'forcedMarch')) choice(s, 'forcedMarch', p.id, { n });
        else if (hasSkill(p, 'zhugeDisciple')) choice(s, 'disciple', p.id, { n });
        else if (hasSkill(p, 'sharePears')) choice(s, 'sharePears', p.id, { n });
        else drawPhase(s, p, n);
      }
      return;
    }
    default: {
      pop(s);
      if (p.skipPlay) {
        log(s, `🔒 ${who(p)} ถูกกักบริเวณ ข้ามช่วงเล่นการ์ด`);
        s.stack.push({ t: 'turnEnd', stage: 0 });
      } else if (p.noPlayNext) {
        p.noPlayNext = false;
        log(s, `🌙 ${who(p)} ราตรีแห่งอ้วนเซีย: ข้ามช่วงเล่นการ์ด`);
        s.stack.push({ t: 'turnEnd', stage: 0 });
      }
      // otherwise the play phase begins: the current player acts with an empty stack
    }
  }
}

/** How many cards a draw phase brings. */
function drawCount(s: GameState, p: Player): number {
  let n = 2;
  if (hasSkill(p, 'fakeEmperor')) n++;
  // ซุนเซ็ก as ruler: every Wu general's first draw phase brings one more
  if (!used(p.gameUsed, 'firstDraw')) {
    p.gameUsed.push('firstDraw');
    if (kingdomOf(p) === 'wu' && s.players.some((x) => x.alive && hasSkill(x, 'jiangdongFoundation'))) n++;
  }
  if (hasSkill(p, 'genius')) n++;
  if (hasSkill(p, 'oldButStrong') && p.hp <= 2) n++;
  if (hasSkill(p, 'heBeiDuo')) n++;
  if (hasSkill(p, 'northernExpedition') && p.hp <= 2) n++;
  if (hasSkill(p, 'youngKing') && s.players.every((x) => !x.alive || x.hp >= p.hp)) n++;
  return n;
}

/** A person draws by tapping the deck; bots draw straight away. */
function drawPhase(s: GameState, p: Player, n: number) {
  if (n <= 0) return;
  if (p.isBot) drawLog(s, p, n, 'ช่วงจั่ว');
  else choice(s, 'tapDraw', p.id, { n });
}

function stepTurnEnd(s: GameState, task: Extract<Task, { t: 'turnEnd' }>) {
  const p = s.players[s.current];
  if (!p.alive) return pop(s);
  switch (task.stage++) {
    case 0:
      if ((hasSkill(p, 'calm') || (hasSkill(p, 'inheritLuxun') && leaderActive(s, p))) && !p.struck) drawLog(s, p, 1, 'ใจเย็นดุจน้ำ');
      if (hasSkill(p, 'farmers') && p.hand.length <= 1) drawLog(s, p, 1, 'ทหารทำนา');
      if (used(p.turnUsed, 'coffinOn') && !used(p.turnUsed, 'killed')) {
        log(s, `⚰️ ${who(p)} แบกโลงศพออกรบ: ไม่ได้สังหารใคร เสียพลังชีวิต 1 หน่วย`);
        s.stack.push({ t: 'damage', src: null, tgt: p.id, n: 1, via: 'loss' });
      }
      if (hasSkill(p, 'heBeiDuo') && !used(p.turnUsed, 'heBeiDuo')) {
        log(s, `⚖️ ${who(p)} สองขุนพลแห่งฮอปัก: เทิร์นนี้ไม่ได้ทำดาเมจใครเลย เสียพลังชีวิต 1 หน่วย`);
        s.stack.push({ t: 'damage', src: null, tgt: p.id, n: 1, via: 'loss' });
      }
      return;
    case 1:
      if (hasSkill(p, 'longPlan') && p.plans.length < 2 && p.hand.length > 0) choice(s, 'longPlan', p.id);
      if (hasSkill(p, 'fortress') && !p.struck && p.plans.length < 2 && p.hand.length > 0) choice(s, 'fortress', p.id);
      return;
    case 2: {
      const excess = p.hand.length - handLimit(p, s.players);
      if (excess > 0) choice(s, 'discard', p.id, { count: excess });
      return;
    }
    default:
      pop(s);
      nextTurn(s);
  }
}

// ---------------------------------------------------------------- death & victory

function checkWinner(s: GameState): Winner | null {
  const alive = alivePlayers(s);
  const ruler = s.players.find((p) => p.role === 'ruler')!;
  if (!ruler.alive) {
    return alive.length === 1 && alive[0].role === 'spy' ? 'spy' : 'rebel';
  }
  if (alive.every((p) => p.role === 'ruler' || p.role === 'loyal')) return 'ruler';
  return null;
}

function kill(s: GameState, p: Player, killerId: string | null, phoenixTo?: string) {
  // โจผี inherits a fallen Wei general's hand (the dying one still counts as his kingdom-mate here)
  const heir = kingdomOf(p) === 'wei' && p.hand.length > 0 ? holders(s, 'heir').find((x) => x.id !== p.id) : undefined;
  p.alive = false;
  p.hp = 0;
  fx(s, { kind: 'die', to: p.id });
  if (heir) {
    const n = p.hand.length;
    heir.hand.push(...p.hand.splice(0));
    fx(s, { kind: 'steal', from: p.id, to: heir.id, label: 'สืบบัลลังก์' });
    log(s, `⭐ ${who(heir)} ผู้สืบบัลลังก์: ได้การ์ดในมือ ${n} ใบของ ${who(p)}`);
  }
  const ph = phoenixTo ? s.players.find((x) => x.id === phoenixTo && x.alive) : undefined;
  if (ph) {
    const got = [...p.hand.splice(0), ...equipCards(p)];
    p.equip = {};
    ph.hand.push(...got);
    fx(s, { kind: 'steal', from: p.id, to: ph.id, label: 'หงส์ร่วง' });
    log(s, `🪶 ${who(p)} หงส์ร่วงเนินลกฮองโห: ${who(ph)} ได้การ์ด ${got.length} ใบ`);
  }
  const dropped = [...p.hand, ...p.plans, ...equipCards(p), ...p.delayed];
  s.discard.push(...dropped);
  p.hand = [];
  p.plans = [];
  p.equip = {};
  p.delayed = [];
  log(s, `☠ ${who(p)} สิ้นชีพ — เปิดเผยว่าเป็น${ROLE_NAMES[p.role]}`);
  // Anything still waiting on the dead player is dropped.
  s.stack = s.stack.filter((t) => !(t.t === 'need' && t.who === p.id) && !(t.t === 'choice' && t.who === p.id));
  if (s.reveal?.player === p.id) s.reveal = null;

  const w = checkWinner(s);
  if (w) {
    s.winner = w;
    s.phase = 'over';
    s.prompt = null;
    // cards held by unfinished effects (a delayed tactic mid-resolution) go to the discard pile
    for (const task of s.stack) {
      if (task.t === 'effect' && task.card) s.discard.push(task.card);
      if (task.t === 'judge' && task.delayed) s.discard.push(task.delayed);
    }
    s.stack = [];
    s.reveal = null;
    log(s, `🏆 ${WINNER_TEXT[w]}`);
    return;
  }
  const killer = killerId ? s.players.find((x) => x.id === killerId) : undefined;
  if (killer) killer.turnUsed.push('killed');
  for (const y of holders(s, 'persuade')) if (y.id !== killerId) drawLog(s, y, 2, `เกลี้ยกล่อมเกงจิ๋ว (${who(p)} สิ้นชีพ):`);
  if (killer?.alive && killer.id !== p.id && hasSkill(p, 'haunt')) {
    killer.haunted = true;
    log(s, `👻 ${who(p)} วิญญาณหลอกหลอน: ${who(killer)} ต้องเปิดตัดสินทุกตอนเริ่มเทิร์น`);
  }
  if (kingdomOf(p) === 'shu') for (const y of holders(s, 'heavenGift')) drawLog(s, y, 2, `ฟ้าประทาน (${who(p)} สิ้นชีพ):`);
  if (killer && killer.alive) {
    if (p.role === 'rebel') {
      drawLog(s, killer, 3, 'ได้รางวัลจากการกำจัดกบฏ');
    } else if (p.role === 'loyal' && killer.role === 'ruler') {
      s.discard.push(...killer.hand, ...killer.plans, ...equipCards(killer));
      killer.hand = [];
      killer.plans = [];
      killer.equip = {};
      log(s, `${who(killer)} สังหารภักดีของตน ต้องทิ้งการ์ดทั้งหมด`);
    }
    if (hasSkill(killer, 'fiveGates')) {
      heal(s, killer, 1);
      killer.bonusStrikes++;
      log(s, `⭐ ${who(killer)} ฝ่าห้าด่านหกขุนพล: ฟื้นพลังชีวิต 1 หน่วย และโจมตีได้เพิ่ม 1 ครั้ง`);
    }
  }
  if (p.role === 'rebel' || p.role === 'spy') {
    for (const y of holders(s, 'flock')) {
      heal(s, y, 1);
      drawLog(s, y, 1, 'คนแห่มาสวามิภักดิ์: ฟื้นพลังชีวิต 1 หน่วย และ');
    }
  }
  const pickable = dropped.filter((c) => s.discard.includes(c));
  for (const c of holders(s, 'gatherTalent')) {
    if (pickable.length) choice(s, 'gatherTalent', c.id, { cards: pickable.map((x) => x.id) });
  }
}

// ---------------------------------------------------------------- the stack

/** Advance the stack until input is needed or nothing is left. */
function run(s: GameState) {
  let guard = 0;
  for (;;) {
    while (!s.prompt && s.stack.length > 0 && s.phase !== 'over') {
      if (++guard > 5000) throw new Error('engine loop');
      step(s, s.stack[s.stack.length - 1]);
    }
    if (s.phase === 'over' || s.prompt) return;
    if (!s.players[s.current].alive) {
      nextTurn(s);
      continue;
    }
    return;
  }
}

function pop(s: GameState) {
  s.stack.pop();
}

function step(s: GameState, task: Task) {
  switch (task.t) {
    case 'turnStart':
      return stepTurnStart(s, task);
    case 'turnEnd':
      return stepTurnEnd(s, task);
    case 'strikeEnd': {
      pop(s);
      // An attack is the last thing you do in your play phase, unless a skill or weapon lets you attack again.
      const p = s.players.find((x) => x.id === task.who);
      const cur = s.players[s.current];
      if (s.phase !== 'play' || !p?.alive || cur.id !== p.id || s.stack.some((x) => x.t === 'turnEnd')) return;
      if (p.strikesUsed < strikeLimit(p)) return;
      log(s, `${who(p)} โจมตีแล้ว — จบช่วงเล่นการ์ด`);
      s.stack.push({ t: 'turnEnd', stage: 0 });
      return;
    }
    case 'need':
      return stepNeed(s, task);
    case 'damage':
      return stepDamage(s, task);
    case 'afterDamage':
      return stepAfterDamage(s, task);
    case 'dying':
      return stepDying(s, task);
    case 'duel':
      return stepDuel(s, task);
    case 'effect':
      return stepEffect(s, task);
    case 'window':
      return stepWindow(s, task);
    case 'aoeAsk':
      return stepAoeAsk(s, task);
    case 'judge':
      return stepJudge(s, task);
    case 'choice': {
      const p = s.players.find((x) => x.id === task.who);
      if (!p || !p.alive) return pop(s);
      const prompt = choicePrompt(s, task, p);
      if (!prompt) return pop(s);
      s.prompt = prompt;
      return;
    }
  }
}

// ---------------------------------------------------------------- strikes & needs

/** Put a strike on the stack. */
function launchStrike(s: GameState, src: Player, tgt: Player, cards: Card[], opts: { quota: boolean; note?: string; base?: number }) {
  // ลิบอง: a strike past his range uses up ห่มขาวข้ามแม่น้ำ for this turn
  if (opts.quota && !src.freeReach && hasSkill(src, 'whiteRobe') && !inRange(tableFor(s), src, tgt.id)) src.turnUsed.push('whiteRobe');
  if (opts.quota) src.strikesUsed++;
  src.struck = true;
  const poison = src.poisoned ? 1 : 0;
  src.poisoned = false;
  src.freeReach = false;
  // extra damage from skills, each with its own note in the log
  const extras: string[] = [];
  let extra = 0;
  const plus = (why: string) => {
    extra++;
    extras.push(why);
  };
  for (let i = 0; i < (src.bonusDmg ?? 0); i++) plus('สกิล');
  src.bonusDmg = 0;
  if (used(src.turnUsed, 'coffinOn')) plus('แบกโลงศพ');
  if (hasSkill(src, 'twinHalberds') && !src.equip.weapon) plus('ง้าวคู่');
  if (hasSkill(src, 'fatherVengeance') && kingdomOf(tgt) === 'wei' && !used(src.turnUsed, 'fatherVengeance')) {
    src.turnUsed.push('fatherVengeance');
    plus('แค้นบิดา');
  }
  if (hasSkill(src, 'dingjunArrow') && !used(src.turnUsed, 'dingjunArrow')) {
    src.turnUsed.push('dingjunArrow');
    if (distance(tableFor(s), src.id, tgt.id) >= 2) plus('ศรเขาเตงกุนสัน');
  }
  const base = opts.base ?? 1;
  const far = distance(tableFor(s), src.id, tgt.id) >= 2;
  const firstWall = hasSkill(src, 'firstWall') && !used(src.turnUsed, 'firstWall');
  if (firstWall) src.turnUsed.push('firstWall');
  adjustHeat(s, src, tgt);
  const rebelBone = hasSkill(src, 'rebelBone') && s.players.every((x) => !x.alive || x.id === src.id || x.hp > src.hp);
  const hulao = hasSkill(src, 'hulao') || rebelBone;
  const twoName = rebelBone && !hasSkill(src, 'hulao') ? 'กระดูกกบฏ' : 'ศึกด่านหูเหลา';
  fx(s, { kind: 'strike', from: src.id, to: tgt.id, gear: src.equip.weapon?.def });
  log(
    s,
    `⚔ ${who(src)} โจมตี ${who(tgt)}${opts.note ? ` (${opts.note})` : ''}${hulao ? ` — ${twoName}: ต้องตั้งรับ 2 ใบ` : ''}${poison ? ' 🧪 ยาพิษ +1 ดาเมจ' : ''}${extra ? ` 💢 ${extras.join(', ')} +${extra} ดาเมจ` : ''}`,
  );
  s.stack.push({
    t: 'need',
    who: tgt.id,
    need: 'guard',
    src: src.id,
    dmg: base + poison + extra,
    via: 'strike',
    armorChecked: false,
    left: hulao ? 2 : 1,
    total: hulao ? 2 : 1,
    reason: `${who(src)} โจมตีคุณ!${base + poison + extra > 1 ? ` (${base + poison + extra} ดาเมจ)` : ''}${hulao ? ` (${twoName}: ต้องตั้งรับ 2 ใบจึงจะป้องกันได้)` : ' ใช้ตั้งรับไหม?'}`,
    cards: cards.map((c) => c.id),
    used: [],
    noArmor: firstWall || undefined,
  });
  // pushed after the need, so these come first
  if (hasSkill(tgt, 'chencang') && far) {
    if (usable(src).length) choice(s, 'chencangPay', src.id, { tgt: tgt.id });
    else {
      const need = s.stack[s.stack.length - 1];
      if (need.t === 'need') need.cancelled = true;
      log(s, `🏯 ป้อมตันฉาง: ${who(src)} ไม่มีการ์ดจ่าย การโจมตีไม่มีผล`);
    }
  }
  if (hasSkill(tgt, 'beautyBane') && !isFemale(src) && src.hand.length) choice(s, 'forceDiscard', src.id, { count: 1, why: 'ภัยแห่งความงาม' });
  if (opts.quota && hasSkill(src, 'trident') && !used(src.turnUsed, 'trident') && usable(src).length) choice(s, 'trident', src.id, { tgt: tgt.id });
  // weapons that act as the strike goes out (pushed after the need, so they happen first)
  const w = src.equip.weapon?.def;
  if (w === 'bloodSword' && !used(src.turnUsed, 'bloodSword') && src.hp > 1) choice(s, 'bloodSword', src.id, { tgt: tgt.id });
  if (w === 'veilBow' && !used(src.turnUsed, 'veilBow')) {
    src.turnUsed.push('veilBow');
    if (s.deck.length === 0) {
      s.deck = shuffle(s, s.discard);
      s.discard = [];
    }
    const top = s.deck[s.deck.length - 1];
    if (top) fx(s, { kind: 'gear', to: src.id, gear: 'veilBow', label: kindOf(top) === 'strike' ? 'ม่านศร: ได้การ์ดโจมตี' : 'ม่านศร', good: kindOf(top) === 'strike' });
    if (top && kindOf(top) === 'strike') {
      src.hand.push(s.deck.pop()!);
      fx(s, { kind: 'draw', to: src.id, label: '1' });
      log(s, `🏹 ธนูม่านศร: ${who(src)} เปิดได้ ${cardLabel(top)} เก็บเข้ามือ`);
    } else if (top) {
      log(s, `🏹 ธนูม่านศร: ${who(src)} เปิดได้ ${cardLabel(top)} ไม่ใช่การ์ดโจมตี วางคืนบนกอง`);
    }
  }
}

function ignoresArmor(src: Player) {
  const w = src.equip.weapon;
  return !!w && !!CARD_DEFS[w.def].ignoreArmor;
}

/** Zhang Fei: no guard, but two cards will do once per round. */
function thickSkinAlt(p: Player): Prompt['alt'] {
  if (!hasSkill(p, 'thickSkin') || used(p.roundUsed, 'thickSkin')) return undefined;
  if (usable(p).length < 2) return undefined;
  return { count: 2, label: 'หนังหนาใจเด็ด (ทิ้ง 2 ใบ = ตั้งรับ)' };
}

function stepNeed(s: GameState, task: Extract<Task, { t: 'need' }>) {
  const p = getPlayer(s, task.who);
  const src = getPlayer(s, task.src);
  if (!p.alive) return pop(s);
  if (task.cancelled) {
    pop(s);
    return attackStopped(s, task);
  }
  if (task.blocked) {
    pop(s);
    return blockSucceeded(s, task);
  }
  const isStrike = task.via === 'strike';
  if (isStrike && hasSkill(p, 'charm') && !task.charmChecked) {
    task.charmChecked = true;
    s.stack.push({ t: 'judge', who: p.id, kind: 'charm', card: null, asked: false });
    return;
  }
  if (isStrike && hasSkill(p, 'trap') && !task.trapAsked) {
    task.trapAsked = true;
    if (!used(p.roundUsed, 'trap') && p.plans.length > 0) choice(s, 'trap', p.id);
    return;
  }
  if (task.unguardable && task.need === 'guard') {
    log(s, `🩸 การโจมตีนี้ตั้งรับไม่ได้ (ดาบเลือด) — ตั้งรับและเกราะช่วยไม่ได้`);
    return failNeed(s, task);
  }
  if (task.need === 'guard' && !task.armorChecked) {
    task.armorChecked = true;
    const armor = p.equip.armor;
    if (armor?.def === 'rhinoArmor') {
      if (task.noArmor) {
        log(s, `${who(src)} ขึ้นกำแพงก่อนใคร: เกราะของ ${who(p)} ไม่มีผล`);
      } else if (ignoresArmor(src)) {
        log(s, `${who(src)} ใช้ง้าวทะลวงเกราะ ไม่สนเกราะของ ${who(p)}`);
        fx(s, { kind: 'gear', to: p.id, gear: 'piercer', label: 'ทะลวงเกราะหนังแรด!', good: false });
      } else s.stack.push({ t: 'judge', who: p.id, kind: 'armor', card: null, asked: false });
    }
    return;
  }
  // ซุนเกี๋ยน: once a round, a worn piece of gear may stand in for a guard
  if (isStrike && task.need === 'guard' && hasSkill(p, 'redScarf') && !task.scarfAsked) {
    task.scarfAsked = true;
    if (!used(p.roundUsed, 'redScarf') && equipCards(p).length > 0) {
      choice(s, 'redScarf', p.id);
      return;
    }
  }
  if (isStrike && task.need === 'guard' && hasSkill(p, 'fortress') && !task.fortAsked) {
    task.fortAsked = true;
    if (p.plans.length > 0) {
      choice(s, 'fortGuard', p.id);
      return;
    }
  }
  // Sun Quan as ruler may ask other Wu generals to guard for him.
  if (isStrike && task.need === 'guard' && hasSkill(p, 'navalGuard')) {
    const helpers = fromCurrent(s).filter((x) => x.id !== p.id && kingdomOf(x) === 'wu');
    task.helperIdx ??= 0;
    if (task.helperIdx < helpers.length) {
      const h = helpers[task.helperIdx];
      s.prompt = { player: h.id, kind: 'guard', about: p.id, reason: `ทัพเรือคุ้มกัน: ${who(p)} ขอให้คุณใช้ตั้งรับแทน` };
      return;
    }
  }
  // Always ask, card or not: skipping the question would tell everyone this player has no answer.
  const alt = task.need === 'guard' ? thickSkinAlt(p) : undefined;
  const left = task.left ?? 1;
  const prompt: Prompt = { player: p.id, kind: task.need, reason: needReason(task, left), alt };
  // ไต้เกี้ยว: once a round, a red card guards against a strike from outside Wu
  if (isStrike && task.need === 'guard' && hasSkill(p, 'willowBridge') && !used(p.roundUsed, 'willowBridge') && kingdomOf(src) !== 'wu') {
    prompt.guardAlso = 'red';
    prompt.reason += ' (สะพานต้นหลิว: ใช้การ์ดสีแดงแทนได้)';
  } else if (task.need === 'guard' && hasSkill(p, 'riverDance') && s.players[s.current]?.id !== p.id) {
    prompt.guardAlso = 'club';
    prompt.reason += ' (ระบำริมน้ำ: ใช้การ์ด ♣ แทนได้)';
  }
  s.prompt = prompt;
  if (task.pre) {
    // already answered when everyone was asked at once
    const pre = task.pre;
    task.pre = undefined;
    try {
      respond(s, p, pre);
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
      s.prompt = prompt; // that card is gone by now: ask again
    }
  }
}

function failNeed(s: GameState, task: Extract<Task, { t: 'need' }>) {
  pop(s);
  s.stack.push({ t: 'damage', src: task.src, tgt: task.who, n: task.dmg, via: task.via, noArmor: task.noArmor });
}

/** The attack was fended off by guard cards or armor. */
function blockSucceeded(s: GameState, task: Extract<Task, { t: 'need' }>) {
  const p = getPlayer(s, task.who);
  const src = getPlayer(s, task.src);
  if (task.need === 'guard' && p.alive && hasSkill(p, 'breakthrough')) drawLog(s, p, 1, 'ทะลวงทัพ (ตั้งรับสำเร็จ)');
  if (task.aoe && p.alive && hasSkill(p, 'yellowTurban')) drawLog(s, p, 1, 'ปราบโจรโพกผ้าเหลือง');
  if (task.via === 'strike' && src.alive) {
    const cur = s.players[s.current];
    const z = holders(s, 'ambush').find(
      (x) => x.id !== cur.id && x.id !== src.id && x.id !== p.id && !used(x.turnUsed, 'ambush') && inRange(tableFor(s), x, src.id) && usable(x).some((c) => kindOf(c) === 'strike'),
    );
    if (z) choice(s, 'counter', z.id, { tgt: src.id, key: 'ambush' });
  }
  if (task.via === 'strike' && src.alive && hasSkill(src, 'silverKnight') && src.equip.weapon && (src.equip.horsePlus || src.equip.horseMinus)) {
    const taken = (task.used ?? []).map((id) => s.discard.findIndex((c) => c.id === id)).filter((i) => i >= 0);
    if (taken.length) {
      const cards = taken.sort((a, b) => b - a).map((i) => s.discard.splice(i, 1)[0]);
      src.hand.push(...cards);
      log(s, `⭐ ${who(src)} อัศวินเกราะเงิน: เก็บการ์ดตั้งรับ ${cards.length} ใบ`);
    }
  }
  if (task.via === 'strike' && src.alive && hasSkill(src, 'twinHalberds') && src.hand.length > 0) {
    log(s, `⚖️ ${who(src)} ง้าวคู่: การโจมตีถูกป้องกัน ต้องทิ้งการ์ดในมือ 1 ใบ`);
    choice(s, 'forceDiscard', src.id, { count: 1, why: 'ง้าวคู่แห่งอ้วนเซีย' });
  }
  if (task.via === 'strike' && src.alive && p.alive && src.equip.weapon?.def === 'thunderSword') {
    const c = revealTop(s);
    if (c) {
      const hit = c.suit === 'spade';
      fx(s, { kind: 'judge', to: p.id, label: 'ดาบสายฟ้า', card: c, good: !hit });
      log(s, `⚡ ดาบสายฟ้า: เปิดได้ ${cardLabel(c)}${hit ? ` — ฟ้าผ่า ${who(p)}!` : ' — ไม่เกิดผล'}`);
      if (hit) s.stack.push({ t: 'damage', src: src.id, tgt: p.id, n: 1, via: 'strike' });
    }
  }
  attackStopped(s, task);
}

/** Lu Bu on horseback: once per round, a stopped strike may be made again. */
function attackStopped(s: GameState, task: Extract<Task, { t: 'need' }>) {
  if (task.via !== 'strike') return;
  const a = getPlayer(s, task.src);
  if (!a.alive || !hasSkill(a, 'redHare') || used(a.roundUsed, 'redHare')) return;
  if (!a.equip.horsePlus && !a.equip.horseMinus) return;
  if (s.players[s.current].id !== a.id) return;
  a.roundUsed.push('redHare');
  a.strikesUsed = Math.max(0, a.strikesUsed - 1);
  log(s, `🐎 ${who(a)} ม้าเซ็กเธาว์: การโจมตีถูกป้องกัน โจมตีซ้ำได้อีก 1 ครั้ง`);
}

// ---------------------------------------------------------------- damage

function stepDamage(s: GameState, task: Extract<Task, { t: 'damage' }>) {
  const tgt = getPlayer(s, task.tgt);
  if (!tgt.alive) return pop(s);
  if (!task.asked) {
    task.asked = true;
    if (task.via !== 'loss' && kingdomOf(tgt) === 'shu') {
      const lb = holders(s, 'shoulder').find((x) => x.id !== tgt.id && leaderActive(s, x) && !used(x.roundUsed, 'shoulder'));
      if (lb) choice(s, 'shoulder', lb.id, { tgt: tgt.id, n: task.n });
    }
    return;
  }
  if (task.cancelled) {
    pop(s);
    return;
  }
  const real = getPlayer(s, task.tgt); // Liu Bei may have stepped in
  // จอเจ๋า: once a round, a judgment may make the hit miss
  if (task.via !== 'loss' && !task.vanishChecked && hasSkill(real, 'vanish') && !used(real.roundUsed, 'vanish')) {
    task.vanishChecked = true;
    real.roundUsed.push('vanish');
    s.stack.push({ t: 'judge', who: real.id, kind: 'vanish', card: null, asked: false });
    return;
  }
  pop(s);
  if (task.via === 'tactic' && hasSkill(real, 'holdCity') && real.plans.length >= 2) {
    task.n--;
    log(s, `🏯 ${who(real)} ไม่ทิ้งเมือง: ดาเมจจากกลยุทธ์ −1`);
    if (task.n <= 0) return;
  }
  if (task.n > 1 && hasSkill(real, 'hundredScars')) {
    log(s, `⚖️ ${who(real)} แผลร้อยแผล: ดาเมจเหลือ 1`);
    task.n = 1;
  }
  if (task.via === 'strike' && task.n > 1 && real.equip.armor?.def === 'ironShield') {
    const by = task.src ? getPlayer(s, task.src) : null;
    if (task.noArmor) {
      log(s, `ขึ้นกำแพงก่อนใคร: โล่เหล็กของ ${who(real)} ไม่มีผล`);
    } else if (!by || !ignoresArmor(by)) {
      log(s, `🛡️ โล่เหล็กของ ${who(real)} ลดดาเมจเหลือ 1`);
      fx(s, { kind: 'gear', to: real.id, gear: 'ironShield', label: 'โล่เหล็ก: ดาเมจเหลือ 1', good: true });
      task.n = 1;
    } else {
      log(s, `${who(by)} ใช้ง้าวทะลวงเกราะ ไม่สนโล่เหล็กของ ${who(real)}`);
      fx(s, { kind: 'gear', to: real.id, gear: 'piercer', label: 'ทะลวงโล่เหล็ก!', good: false });
    }
  }
  real.hp -= task.n;
  fx(s, { kind: 'damage', from: task.src ?? undefined, to: real.id, label: `-${task.n}` });
  const src = task.src ? getPlayer(s, task.src) : null;
  log(s, `💥 ${who(real)} เสียพลังชีวิต ${task.n} หน่วย${src ? ` จาก ${who(src)}` : ''} (เหลือ ${real.hp})`);
  s.stack.push({ t: 'afterDamage', src: task.src, tgt: real.id, n: task.n, via: task.via, stage: 0, duel: task.duel });
  if (real.hp <= 0) s.stack.push({ t: 'dying', who: real.id, src: task.src, idx: 0, stage: 0 });
}

function stepAfterDamage(s: GameState, task: Extract<Task, { t: 'afterDamage' }>) {
  const tgt = getPlayer(s, task.tgt);
  const src = task.src ? getPlayer(s, task.src) : null;
  const fromOther = !!src && src.id !== tgt.id;
  switch (task.stage++) {
    case 0: // things that happen to the one who got hurt
      if (!tgt.alive) return;
      if (hasSkill(tgt, 'hero')) drawLog(s, tgt, task.n, 'วีรบุรุษยุคทมิฬ');
      if (hasSkill(tgt, 'seeThrough') && task.via === 'tactic') drawLog(s, tgt, 1, 'รู้ทันกลศึก');
      if (hasSkill(tgt, 'rage')) tgt.rageNext = true;
      if (hasSkill(tgt, 'recommend')) choice(s, 'recommend', tgt.id);
      if (task.via !== 'loss') {
        const linker = s.players.find((x) => x.chain?.includes(tgt.id));
        if (linker) {
          const other = getPlayer(s, linker.chain!.find((id) => id !== tgt.id)!);
          linker.chain = undefined;
          if (other.alive) {
            log(s, `⛓️ แผนห่วงโซ่: ${who(other)} เสียพลังชีวิตตาม ${who(tgt)} (โซ่หลุด)`);
            s.stack.push({ t: 'damage', src: null, tgt: other.id, n: 1, via: 'loss' });
          }
        }
      }
      if (hasSkill(tgt, 'returnToHan') && tgt.hp === 1 && !used(tgt.gameUsed, 'returnToHan')) {
        tgt.gameUsed.push('returnToHan');
        heal(s, tgt, 1);
        drawLog(s, tgt, 2, 'คืนสู่ฮั่น: ฟื้นพลังชีวิต 1 หน่วย และ');
      }
      return;
    case 1: // the one who dealt it
      if (src && fromOther && src.alive && hasSkill(src, 'meiwu') && task.via !== 'loss' && src.gold < MAX_GOLD) {
        src.gold++;
        log(s, `🪙 ${who(src)} คลังเหมยอู๋: ได้ทองคำ 1 (มี ${src.gold})`);
      }
      if (src && fromOther && src.alive && task.via !== 'loss') {
        if (hasSkill(src, 'sishuiGeneral')) drawLog(s, src, 1, 'ขุนพลด่านกิสุยก๋วน');
        if (hasSkill(src, 'heBeiDuo')) src.turnUsed.push('heBeiDuo');
      }
      if (src && fromOther && src.alive && task.duel && hasSkill(src, 'filialHero')) drawLog(s, src, 2, 'วีรชนกตัญญู (ชนะท้าประลอง)');
      if (tgt.role === 'ruler') for (const y of holders(s, 'loyalCao')) if (y.id !== tgt.id) drawLog(s, y, src?.id === y.id ? 2 : 1, 'ภักดีต่อตระกูลโจ');
      if (task.via === 'tactic') {
        for (const w of holders(s, 'warnedIgnored')) {
          if (w.id === tgt.id || used(w.turnUsed, 'warnedIgnored')) continue;
          w.turnUsed.push('warnedIgnored');
          drawLog(s, w, 1, 'เตือนแล้วไม่ฟัง');
        }
      }
      if (kingdomOf(tgt) === 'qun') {
        for (const y of holders(s, 'huainanWarlord')) {
          if (y.id === tgt.id || used(y.roundUsed, 'huainanWarlord')) continue;
          y.roundUsed.push('huainanWarlord');
          drawLog(s, y, 1, 'ขุนศึกฮวยหลำ');
        }
      }
      if (src && fromOther && task.via !== 'loss' && kingdomOf(src) === 'wei') {
        for (const c of holders(s, 'edict')) {
          if (c.id === src.id || used(c.turnUsed, 'edict') || !leaderActive(s, c)) continue;
          c.turnUsed.push('edict');
          drawLog(s, c, 1, 'ราชโองการ');
        }
      }
      return;
    case 2:
      if (src?.alive && fromOther && task.via === 'strike') {
        if (hasSkill(src, 'madTiger') && !src.equip.armor) drawLog(s, src, 1, 'พยัคฆ์คลั่ง');
        if (hasSkill(src, 'shortBlade') && !src.equip.weapon) drawLog(s, src, 1, 'ดาบสั้นฝ่าหิมะ');
        if (tgt.alive && hasSkill(src, 'greatAxe') && (tgt.equip.weapon || tgt.equip.armor)) choice(s, 'greatAxe', src.id, { tgt: tgt.id });
        if (tgt.alive && hasSkill(src, 'beltEdict') && (src.equip.horsePlus || src.equip.horseMinus) && (tgt.equip.horsePlus || tgt.equip.horseMinus)) {
          stripApply(s, tgt, tgt.equip.horsePlus ? 'eq:horsePlus' : 'eq:horseMinus', '📜', `${who(src)} ราชโองการในเข็มขัด: `);
        }
        if (hasSkill(src, 'swiftCavalry') && src.equip.horseMinus && !used(src.turnUsed, 'swiftCavalry')) {
          src.turnUsed.push('swiftCavalry');
          drawLog(s, src, 1, 'ทัพม้าเร็ว');
        }
      }
      if (src?.alive && tgt.alive && fromOther && task.via === 'strike') weaponOnHit(s, src, tgt);
      if (src?.alive && tgt.alive && fromOther && task.via === 'strike' && hasSkill(src, 'tigerBow') && src.equip.weapon && exposed(tgt).length > 0) {
        choice(s, 'tigerBow', src.id, { tgt: tgt.id });
      }
      return;
    case 3:
      if (tgt.alive && src?.alive && fromOther && task.via === 'strike' && hasSkill(tgt, 'bloodline')) {
        choice(s, 'counter', tgt.id, { tgt: src.id, key: 'bloodline' });
      }
      return;
    case 4:
      if (src?.alive && fromOther && tgt.role === 'ruler' && task.via !== 'loss') {
        for (const x of holders(s, 'vanguard')) {
          if (x.id === src.id || used(x.roundUsed, 'vanguard')) continue;
          choice(s, 'counter', x.id, { tgt: src.id, key: 'vanguard' });
          break;
        }
      }
      return;
    case 5:
      if (tgt.alive && kingdomOf(tgt) === 'wu') {
        const sq = holders(s, 'unity').find((x) => x.id !== tgt.id && leaderActive(s, x) && !used(x.roundUsed, 'unity') && usable(x).length > 0);
        if (sq) choice(s, 'unity', sq.id, { tgt: tgt.id });
      }
      return;
    case 6:
      if (tgt.alive && src?.alive && fromOther && hasSkill(tgt, 'feignDefeat') && !used(tgt.roundUsed, 'feignDefeat')) {
        choice(s, 'feign', tgt.id, { src: src.id });
      }
      return;
    case 7:
      if (tgt.alive && src?.alive && fromOther && hasSkill(tgt, 'tribute') && !used(tgt.turnUsed, 'tribute') && usable(src).length > 0) {
        tgt.turnUsed.push('tribute');
        choice(s, 'tributeGive', src.id, { to: tgt.id });
      }
      return;
    default:
      pop(s);
  }
}

function stepDying(s: GameState, task: Extract<Task, { t: 'dying' }>) {
  const p = getPlayer(s, task.who);
  if (!p.alive || p.hp > 0) return pop(s);
  switch (task.stage) {
    case 0:
      task.stage++;
      log(s, `⚠ ${who(p)} ใกล้ตาย!`);
      if (hasSkill(p, 'undying') && !used(p.gameUsed, 'undying')) {
        p.gameUsed.push('undying');
        p.hp = 2;
        log(s, `🛡️ ${who(p)} ไม่ยอมตายง่าย: พลังชีวิตกลับมาเป็น 2 หน่วย`);
      } else if (hasSkill(p, 'undyingKing') && !used(p.gameUsed, 'undyingKing')) {
        p.gameUsed.push('undyingKing');
        s.discard.push(...p.hand.splice(0), ...equipCards(p));
        p.equip = {};
        p.hp = 2;
        p.skipDraw = true;
        fx(s, { kind: 'heal', to: p.id, label: '2' });
        log(s, `👑 ${who(p)} ราชันไม่สิ้นชีพ: ทิ้งการ์ดในมือและอุปกรณ์ทั้งหมด พลังชีวิตกลับมาเป็น 2 หน่วย (เทิร์นหน้าข้ามช่วงจั่ว)`);
      } else if (hasSkill(p, 'sevenCaptures') && p.gameUsed.filter((x) => x === 'release').length < 2) {
        p.gameUsed.push('release');
        p.hp = 1;
        const left = 2 - p.gameUsed.filter((x) => x === 'release').length;
        fx(s, { kind: 'heal', to: p.id, label: '1' });
        log(s, `⚖️ ${who(p)} เจ็ดจับเจ็ดปล่อย: ทิ้งโทเคนปล่อยตัว (เหลือ ${left}) พลังชีวิตกลับมาเป็น 1 หน่วย`);
        const by = task.src ? getPlayer(s, task.src) : null;
        if (by?.alive && by.id !== p.id) {
          choice(s, 'captureTake', by.id, { tgt: p.id });
          choice(s, 'captureTake', by.id, { tgt: p.id });
        }
      }
      return;
    case 1:
      task.stage++;
      if (hasSkill(p, 'flee') && !used(p.gameUsed, 'flee') && equipCards(p).length > 0) choice(s, 'flee', p.id);
      return;
    case 2:
      task.stage++;
      if (kingdomOf(p) === 'shu') {
        const lb = holders(s, 'peachOath').find((x) => !used(x.roundUsed, 'peachOath') && usable(x).length >= 2);
        if (lb) choice(s, 'peachOath', lb.id, { who: p.id });
      }
      return;
    case 3: {
      task.stage++;
      const by = task.src ? getPlayer(s, task.src) : null;
      if (by?.alive && by.id !== p.id && hasSkill(p, 'headless') && usable(p).some((c) => kindOf(c) === 'strike')) {
        choice(s, 'counter', p.id, { tgt: by.id, key: 'headless' });
      }
      return;
    }
    case 4: {
      task.stage++;
      const by = task.src ? getPlayer(s, task.src) : null;
      if (by?.alive && by.id !== p.id && hasSkill(p, 'surrender') && !used(p.gameUsed, 'surrender')) choice(s, 'surrender', p.id, { src: by.id });
      return;
    }
  }
  const order = fromCurrent(s);
  while (task.idx < order.length && !order[task.idx].alive) task.idx++;
  if (task.idx >= order.length) {
    if (hasSkill(p, 'phoenixFall') && !task.phoenixAsked && exposed(p).length) {
      task.phoenixAsked = true;
      choice(s, 'phoenixFall', p.id);
      return;
    }
    pop(s);
    kill(s, p, task.src, task.phoenixTo);
    return;
  }
  const asker = order[task.idx];
  s.prompt = {
    player: asker.id,
    kind: 'elixir',
    about: p.id,
    reason:
      asker.id === p.id
        ? `คุณกำลังจะตาย (พลังชีวิต ${p.hp} หน่วย)! ใช้ยาวิเศษหรือยาพิษช่วยตัวเองไหม?`
        : `${who(p)} กำลังจะตาย (พลังชีวิต ${p.hp} หน่วย) ใช้ยาวิเศษช่วยไหม?`,
  };
}

function stepDuel(s: GameState, task: Extract<Task, { t: 'duel' }>) {
  const a = getPlayer(s, task.src);
  const b = getPlayer(s, task.tgt);
  if (!a.alive || !b.alive) return pop(s);
  // Always asked (passing loses): skipping would reveal an empty hand of strikes.
  const p = getPlayer(s, task.turnOf);
  const two = hasSkill(p, 'sishuiGeneral');
  s.prompt = {
    player: p.id,
    kind: 'strike',
    reason: two
      ? `ท้าประลอง (ขุนพลด่านกิสุยก๋วน: ต้องทิ้ง 2 ใบ ใบที่ ${(task.paid ?? 0) + 1}/2): ทิ้งการ์ดโจมตี ไม่งั้นเสียพลังชีวิต 1 หน่วย`
      : `ท้าประลอง: ทิ้งการ์ดโจมตี ไม่งั้นเสียพลังชีวิต 1 หน่วย`,
  };
}

// ---------------------------------------------------------------- judgments

/** Is this judgment result good for the judged player? */
export function judgeGood(kind: JudgeKind, c: Card): boolean {
  switch (kind) {
    case 'armor':
      return isRed(c);
    case 'charm':
    case 'confine':
      return c.suit === 'heart';
    case 'lightning':
      return c.suit !== 'spade';
    case 'taiping':
      return c.suit === 'spade';
    case 'vanish':
      return c.suit === 'club';
    case 'jadeSeal':
      return c.suit === 'diamond';
    case 'haunt':
      return c.suit !== 'spade';
  }
}

const JUDGE_NAME: Record<JudgeKind, string> = {
  armor: 'เกราะหนังแรด',
  charm: 'เสน่ห์ยวนใจ',
  lightning: 'ฟ้าผ่า',
  confine: 'กักบริเวณ',
  taiping: 'ไท่ผิงเต้า',
  vanish: 'หายตัว',
  jadeSeal: 'ตราหยกแผ่นดิน',
  haunt: 'วิญญาณหลอกหลอน',
};

function stepJudge(s: GameState, task: Extract<Task, { t: 'judge' }>) {
  const p = getPlayer(s, task.who);
  // in your own turn you flip your own judgment card yourself
  if (!task.card && !task.tapped && !p.isBot && p.alive && (task.again || s.players[s.current]?.id === p.id) && s.phase === 'play') {
    task.tapped = true;
    choice(s, 'tapJudge', p.id, { kind: task.kind, again: !!task.again });
    return;
  }
  if (!task.card) {
    task.card = revealTop(s);
    if (!task.card) {
      pop(s);
      return;
    }
    log(s, `🎴 ${who(p)} เปิดตัดสิน${task.again ? 'ใหม่' : ''} (${JUDGE_NAME[task.kind]}) ได้ ${cardLabel(task.card)}`);
    fx(s, { kind: 'judge', to: p.id, label: JUDGE_NAME[task.kind], card: task.card, good: judgeGood(task.kind, task.card) });
  }
  if (!task.asked) {
    task.asked = true;
    // Zhuge Liang may answer any judgment, once in each player's turn
    const zl = holders(s, 'eastWind').find((x) => !used(x.turnUsed, 'eastWind'));
    if (zl) {
      choice(s, 'eastWind', zl.id);
      return;
    }
  }
  pop(s);
  const c = task.card;
  const good = judgeGood(task.kind, c);
  const below = s.stack[s.stack.length - 1];
  // เจินจี keeps her own black judgment cards (the result still stands)
  if (p.alive && hasSkill(p, 'luoGoddess') && !isRed(c)) {
    const i = s.discard.findIndex((x) => x.id === c.id);
    if (i >= 0) {
      p.hand.push(s.discard.splice(i, 1)[0]);
      log(s, `🌙 ${who(p)} เทพีลั่วสุ่ย: เก็บ ${cardLabel(c)} เข้ามือ`);
    }
  }
  if (c.suit === 'spade') for (const x of holders(s, 'moonWater')) if (x.id !== p.id) drawLog(s, x, 1, 'จันทร์ในสายน้ำ (ตัดสินได้ ♠)');
  if (c.suit === 'heart') {
    for (const z of holders(s, 'fatherWisdom')) {
      if (used(z.turnUsed, 'fatherWisdom')) continue;
      z.turnUsed.push('fatherWisdom');
      drawLog(s, z, 1, 'สืบปัญญาบิดา (ตัดสินได้ ♥)');
    }
  }
  switch (task.kind) {
    case 'armor':
      if (good && below?.t === 'need') {
        log(s, `→ เกราะหนังแรดป้องกันได้!`);
        fx(s, { kind: 'guard', to: p.id, gear: 'rhinoArmor', label: 'เกราะหนังแรด: ตัดสินได้สีแดง ป้องกันได้!' });
        below.blocked = true;
      } else if (below?.t === 'need') {
        // the armor was tried and failed: say so before the guard question comes up
        log(s, `→ เกราะหนังแรดป้องกันไม่ได้`);
        fx(s, { kind: 'gear', to: p.id, gear: 'rhinoArmor', label: 'เกราะหนังแรด: ตัดสินได้สีดำ ป้องกันไม่ได้', good: false });
      }
      return;
    case 'charm':
      if (good && below?.t === 'need') {
        log(s, `💗 ${who(p)} เสน่ห์ยวนใจ: ยกเลิกการโจมตี`);
        fx(s, { kind: 'guard', to: p.id });
        below.cancelled = true;
        const ids = below.cards ?? [];
        for (const id of ids) {
          const i = s.discard.findIndex((x) => x.id === id);
          if (i >= 0) p.hand.push(s.discard.splice(i, 1)[0]);
        }
      }
      return;
    case 'lightning': {
      const card = task.delayed!;
      if (!good) {
        s.discard.push(card);
        log(s, `⚡ ฟ้าผ่า ${who(p)}!`);
        s.stack.push({ t: 'damage', src: null, tgt: p.id, n: 2, via: 'tactic' });
      } else {
        passLightning(s, p, card);
      }
      return;
    }
    case 'confine':
      s.discard.push(task.delayed!);
      if (!good) p.skipPlay = true;
      else log(s, `${who(p)} พ้นจากการกักบริเวณ`);
      return;
    case 'taiping': {
      const t = task.about ? s.players.find((x) => x.id === task.about) : undefined;
      if (!t?.alive) return;
      if (good) {
        log(s, `⚡ ไท่ผิงเต้า: สายฟ้าผ่า ${who(t)}!`);
        s.stack.push({ t: 'damage', src: p.id, tgt: t.id, n: 1, via: 'tactic' });
      } else log(s, `ไท่ผิงเต้า: ไม่ใช่ ♠ — ${who(t)} รอดไป`);
      return;
    }
    case 'vanish':
      if (good && below?.t === 'damage') {
        below.cancelled = true;
        log(s, `💨 ${who(p)} หายตัว: ไม่ได้รับดาเมจ`);
        fx(s, { kind: 'guard', to: p.id, label: 'หายตัว!' });
      }
      return;
    case 'jadeSeal':
      if (good && p.alive) drawLog(s, p, 2, 'ตราหยกแผ่นดิน (ได้ ♦)');
      else log(s, `ตราหยกแผ่นดิน: ไม่ใช่ ♦`);
      return;
    case 'haunt':
      if (!good && p.alive) {
        log(s, `👻 วิญญาณหลอกหลอน ${who(p)}!`);
        s.stack.push({ t: 'damage', src: null, tgt: p.id, n: 1, via: 'loss' });
      }
      return;
  }
}

function passLightning(s: GameState, from: Player, card: Card) {
  const n = s.players.length;
  for (let i = 1; i <= n; i++) {
    const next = s.players[(from.seat + i) % n];
    if (!next.alive) continue;
    if (next.delayed.some((c) => kindOf(c) === 'lightning')) continue;
    next.delayed.unshift(card);
    log(s, `⚡ ฟ้าผ่าเคลื่อนไปหา ${who(next)}`);
    fx(s, { kind: 'move', from: from.id, to: next.id, label: 'ฟ้าผ่า', tactic: 'lightning' });
    return;
  }
  s.discard.push(card);
}

// ---------------------------------------------------------------- tactics & nullify

function stepWindow(s: GameState, task: Extract<Task, { t: 'window' }>) {
  const order = fromCurrent(s);
  // skip whoever played the last nullify, and never offer the tactic's own user a chance to cancel it
  // (they are only asked when someone else has cancelled it, to cancel that cancel)
  const skipped = (p: Player) => !p.alive || p.id === task.skip || (!task.cancelled && p.id === task.eff.src);
  // everyone who may answer is asked at the same time; whoever plays a nullify first wins the round
  if (!task.waiting) {
    task.waiting = order.filter((p) => !skipped(p)).map((p) => p.id);
    s.askN = (s.askN ?? 0) + 1;
    task.ask = s.askN;
  }
  task.waiting = task.waiting.filter((id) => getPlayer(s, id).alive);
  if (task.waiting.length) {
    s.prompt = {
      player: task.waiting[0],
      kind: 'nullify',
      group: [...task.waiting],
      ask: task.ask,
      reason: task.cancelled ? `${task.label} ถูกยับยั้งอยู่ — ยับยั้งการยับยั้งไหม?` : `${task.label} — ใช้ยับยั้งไหม?`,
    };
    return;
  }
  pop(s);
  if (task.cancelled) {
    const eff = s.stack[s.stack.length - 1];
    if (eff?.t === 'effect') eff.cancelled = true;
  }
}

function stepAoeAsk(s: GameState, task: Extract<Task, { t: 'aoeAsk' }>) {
  if (!task.waiting) {
    task.waiting = [...task.targets];
    s.askN = (s.askN ?? 0) + 1;
    task.ask = s.askN;
  }
  task.waiting = task.waiting.filter((id) => getPlayer(s, id).alive);
  const need = task.kind === 'volley' ? 'guard' : 'strike';
  if (task.waiting.length) {
    const src = getPlayer(s, task.src);
    s.prompt = {
      player: task.waiting[0],
      kind: need,
      group: [...task.waiting],
      ask: task.ask,
      reason: `${CARD_DEFS[task.kind].name} ของ ${who(src)}! ทิ้ง${CARD_DEFS[need].name} ไม่งั้นเสียพลังชีวิต 1 หน่วย`,
    };
    return;
  }
  pop(s);
  // hand each answer to that player's own hit, which then plays out in turn order
  for (const t of s.stack) {
    if (t.t === 'effect' && t.eff.kind === task.kind && t.eff.src === task.src && t.eff.tgt && t.pre === undefined && task.answers[t.eff.tgt]) {
      t.pre = task.answers[t.eff.tgt];
    }
  }
}

/** Push an effect with a nullify window above it. */
function pushEffect(s: GameState, eff: EffectInfo, label: string, card?: Card) {
  s.stack.push({ t: 'effect', eff, card });
  s.stack.push({ t: 'window', eff, label, idx: 0, cancelled: false, skip: eff.src });
}

/** Using a tactic (from a card or a skill). Pushes everything it does. */
function useTactic(s: GameState, me: Player, kind: CardKind, target: Player | undefined, card: Card | null) {
  const name = CARD_DEFS[kind]?.name ?? kind;
  fx(s, { kind: 'tactic', from: me.id, to: (target ?? me).id, label: name, tactic: kind });
  if (kind === 'lightning') {
    // nullify only now, while it is being laid down; at judgment it can't be stopped
    pushEffect(s, { kind, src: me.id, tgt: me.id, place: true }, `${name} ของ ${who(me)}`, card!);
  } else if (kind === 'confine') {
    adjustHeat(s, me, target!);
    pushEffect(s, { kind, src: me.id, tgt: target!.id, place: true }, `${name} ของ ${who(me)} ต่อ ${who(target!)}`, card!);
    onTargeted(s, me, target!, kind);
  } else {
    if (card) s.discard.push(card);
    switch (kind) {
      case 'volley':
      case 'barbarian': {
        log(s, `${who(me)} ใช้${name}!`);
        // one nullify window for the whole card: a single nullify cancels it for everyone
        pushEffect(s, { kind, src: me.id }, `${name} ของ ${who(me)}`);
        if (kind === 'barbarian') for (const z of holders(s, 'elephantTroop')) drawLog(s, z, 1, 'ทัพช้างหมานอ๋อง:');
        break;
      }
      case 'feast':
        log(s, `${who(me)} จัด${name}`);
        pushEffect(s, { kind, src: me.id }, name);
        break;
      case 'supply':
        log(s, `${who(me)} ใช้${name}`);
        pushEffect(s, { kind, src: me.id }, `${name} ของ ${who(me)}`);
        break;
      default:
        log(s, `${who(me)} ใช้${name} กับ ${who(target!)}`);
        if (kind === 'alliance') friendlyHeat(s, me, target!);
        else adjustHeat(s, me, target!);
        pushEffect(s, { kind, src: me.id, tgt: target!.id }, `${name} ของ ${who(me)} ต่อ ${who(target!)}`);
        onTargeted(s, me, target!, kind);
    }
  }
  afterTacticUsed(s, me, kind);
}

/** Someone else's tactic names this player as its target. */
function onTargeted(s: GameState, src: Player, tgt: Player, kind: CardKind) {
  if (tgt.id === src.id || !tgt.alive) return;
  if (hasSkill(tgt, 'guardCity') && !used(tgt.roundUsed, 'guardCity')) {
    tgt.roundUsed.push('guardCity');
    drawLog(s, tgt, 1, 'รักษาเมือง:');
  }
  if (hasSkill(tgt, 'eloquent') && (kind === 'duel' || kind === 'sabotage')) drawLog(s, tgt, 1, 'วาจาคมคาย:');
  if (hasSkill(tgt, 'survive') && !used(tgt.roundUsed, 'survive') && usable(tgt).length) choice(s, 'survive', tgt.id, { kind, src: src.id });
}

/** Guo Jia draws; Dong Zhuo pays. Runs before the effects resolve. */
function afterTacticUsed(s: GameState, me: Player, kind: CardKind) {
  me.turnUsed.push('tactic');
  if (me.turnUsed.filter((x) => x === 'tactic').length === 2) {
    for (const z of holders(s, 'offKey')) {
      if (z.id === me.id || used(z.turnUsed, 'offKey')) continue;
      z.turnUsed.push('offKey');
      drawLog(s, z, 1, `เสียงพิณผิดคีย์ (${who(me)} ใช้กลยุทธ์ใบที่ 2):`);
    }
  }
  if (hasSkill(me, 'newAmeng')) {
    me.rangeBonus = (me.rangeBonus ?? 0) + 1;
    log(s, `📖 ${who(me)} อาเหมิงคนใหม่: ระยะโจมตี +1 จนจบเทิร์น (รวม +${me.rangeBonus})`);
  }
  if (hasSkill(me, 'strategist') && !used(me.turnUsed, 'strategist')) {
    me.turnUsed.push('strategist');
    drawLog(s, me, 1, 'เสนาธิการ');
  }
  if (hasSkill(me, 'meiwu') && !isDelayedKind(kind)) {
    if (me.gold > 0) choice(s, 'meiwuPay', me.id);
    else {
      log(s, `🪙 ${who(me)} ไม่มีทองคำ ต้องเสียพลังชีวิต 1 หน่วย เพื่อจ้างคน`);
      s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
    }
  }
}

function stepEffect(s: GameState, task: Extract<Task, { t: 'effect' }>) {
  pop(s);
  const { eff } = task;
  const src = getPlayer(s, eff.src);
  const tgt = eff.tgt ? getPlayer(s, eff.tgt) : undefined;
  if (eff.place) {
    const on = tgt ?? src;
    if (task.cancelled || !on.alive) {
      s.discard.push(task.card!);
      if (task.cancelled) log(s, `🚫 ${CARD_DEFS[eff.kind].name} ของ ${who(src)} ถูกยับยั้ง ไม่ได้วาง`);
      return;
    }
    on.delayed.push(task.card!);
    if (eff.kind === 'lightning') log(s, `⚡ ${who(src)} วางฟ้าผ่าไว้หน้าตัวเอง`);
    else log(s, `🔒 ${who(src)} กักบริเวณ ${who(on)}`);
    if (hasSkill(on, 'changeMaster') && !used(on.turnUsed, 'changeMaster') && usable(on).length) choice(s, 'changeMaster', on.id, { card: task.card!.id });
    return;
  }
  if (task.cancelled) {
    if (eff.kind === 'lightning') passLightning(s, src, task.card!);
    else if (eff.kind === 'confine') s.discard.push(task.card!);
    log(s, `🚫 ${CARD_DEFS[eff.kind]?.name ?? ''}${tgt && tgt.id !== src.id ? ` ต่อ ${who(tgt)}` : ''} ถูกยับยั้ง`);
    return;
  }
  switch (eff.kind) {
    case 'lightning':
    case 'confine':
      if (eff.kind === 'lightning' && hasSkill(src, 'blueSkyDead')) {
        log(s, `☯ ${who(src)} ฟ้าเขียวสิ้นแล้ว: ฟ้าผ่าไม่มีผล`);
        passLightning(s, src, task.card!);
        return;
      }
      s.stack.push({ t: 'judge', who: src.id, kind: eff.kind, card: null, asked: false, delayed: task.card });
      return;
    case 'sabotage':
    case 'raid': {
      if (!tgt?.alive || !src.alive) return;
      if (eff.kind === 'sabotage') {
        // the user chooses: a random card from the hand, or one piece of equipment
        const opts = stripOptions(tgt);
        if (opts.length === 1) stripApply(s, tgt, opts[0].id, '🔥', '');
        else if (opts.length > 1) choice(s, 'sabotage', src.id, { tgt: tgt.id });
        return;
      }
      const got = removeRandomExposed(s, tgt);
      if (!got) return;
      src.hand.push(got.card);
      log(s, `${who(src)} ได้การ์ด${got.fromHand ? 'จากมือ' : ` ${cardLabel(got.card)}`} ของ ${who(tgt)}`);
      // a hand carries the card (face down) from the target back to the raider
      fx(s, { kind: 'steal', from: tgt.id, to: src.id, label: 'ปล้น' });
      if (got.fromHand) lostHandCard(s, tgt);
      if (hasSkill(src, 'celebrate') && kindOf(got.card) === 'strike' && targetsFor(tableFor(s), src.id, 'strike').length > 0) {
        choice(s, 'celebrate', src.id, { card: got.card.id });
      }
      return;
    }
    case 'duel':
      if (!tgt?.alive || !src.alive) return;
      for (const x of [src, tgt]) if (hasSkill(x, 'littleConqueror')) drawLog(s, x, 1, 'ฉลามน้อยกังตั๋ง:');
      // the challenger decides who has to throw down a strike first
      choice(s, 'duelFirst', src.id, { tgt: tgt.id });
      return;
    case 'volley':
    case 'barbarian': {
      if (!tgt) {
        // not nullified: it now hits everyone else in turn order
        const n = s.players.length;
        const hit: Player[] = [];
        for (let i = 1; i < n; i++) {
          const p = s.players[(src.seat + i) % n];
          if (p.alive) hit.push(p);
        }
        for (const p of [...hit].reverse()) s.stack.push({ t: 'effect', eff: { kind: eff.kind, src: src.id, tgt: p.id } });
        // ask everyone at the same time instead of one after another (rattan holders aren't hit;
        // Zhang Fei's two-card answer is still asked in its turn)
        const targets = hit
          .filter((p) => !(p.equip.armor?.def === 'rattan' && !ignoresArmor(src)))
          .filter((p) => !(eff.kind === 'barbarian' && hasSkill(p, 'elephantTroop')))
          .filter((p) => eff.kind !== 'volley' || !thickSkinAlt(p))
          .filter((p) => eff.kind !== 'volley' || !hasSkill(p, 'riverDance'))
          .filter((p) => !(hasSkill(p, 'opposeWar') && !used(p.roundUsed, 'opposeWar')))
          // rhino armor judges before its wearer is asked for a guard, so they are asked in their own turn
          .filter((p) => eff.kind !== 'volley' || p.equip.armor?.def !== 'rhinoArmor' || ignoresArmor(src))
          .map((p) => p.id);
        if (targets.length) s.stack.push({ t: 'aoeAsk', kind: eff.kind, src: src.id, targets, answers: {} });
        return;
      }
      if (!tgt.alive) return;
      if (hasSkill(tgt, 'opposeWar') && !used(tgt.roundUsed, 'opposeWar')) {
        tgt.roundUsed.push('opposeWar');
        log(s, `📜 ${who(tgt)} ค้านศึก: ไม่ได้รับผลจาก${CARD_DEFS[eff.kind].name}`);
        return;
      }
      if (eff.kind === 'barbarian' && hasSkill(tgt, 'elephantTroop')) {
        log(s, `${who(tgt)} ทัพช้างหมานอ๋อง: ไม่ได้รับผลจากทัพโจรป่า`);
        return;
      }
      if (tgt.equip.armor?.def === 'rattan') {
        if (!ignoresArmor(src)) {
          log(s, `${who(tgt)} มีโล่หวาย ไม่ได้รับผล`);
          fx(s, { kind: 'guard', to: tgt.id, gear: 'rattan', label: `โล่หวาย: ไม่โดน${CARD_DEFS[eff.kind].name}` });
          if (hasSkill(tgt, 'yellowTurban')) drawLog(s, tgt, 1, 'ปราบโจรโพกผ้าเหลือง');
          return;
        }
        log(s, `${who(src)} ใช้ง้าวทะลวงเกราะ ไม่สนโล่หวายของ ${who(tgt)}`);
        fx(s, { kind: 'gear', to: tgt.id, gear: 'piercer', label: 'ทะลวงโล่หวาย!', good: false });
      }
      const need = eff.kind === 'volley' ? 'guard' : 'strike';
      s.stack.push({
        pre: task.pre,
        t: 'need',
        who: tgt.id,
        need,
        src: src.id,
        dmg: 1,
        via: 'tactic',
        armorChecked: false,
        aoe: true,
        reason: `${CARD_DEFS[eff.kind].name}! ทิ้ง${CARD_DEFS[need].name} ไม่งั้นเสียพลังชีวิต 1 หน่วย`,
      });
      return;
    }
    case 'supply':
      if (src.alive) drawLog(s, src, 2, 'เสบียงหลวง:');
      return;
    case 'feast':
      for (const p of alivePlayers(s)) if (!hasSkill(p, 'hundredScars')) heal(s, p, 1);
      log(s, `🍶 ทุกคนฟื้นพลังชีวิต 1 หน่วย`);
      return;
    case 'alliance':
      if (src.alive) draw(s, src, 1);
      if (tgt?.alive) draw(s, tgt, 1);
      log(s, `🤝 ${who(src)} กับ ${tgt ? who(tgt) : ''} จั่วคนละ 1 ใบ`);
      if (tgt?.alive && tgt.id !== src.id && hasSkill(tgt, 'peaceEnvoy')) drawLog(s, tgt, 1, 'ทูตสันติ: จั่วเพิ่ม');
      return;
  }
}

// ---------------------------------------------------------------- choices (prompts with follow-ups)

type Answer = { cardIds: number[] } | { id: string };

const yesNo = (yes: string, no = 'ไม่ใช้') => [
  { id: 'yes', label: yes },
  { id: 'no', label: no },
];

const COUNTER_NAME: Record<string, string> = { bloodline: 'เลือดเนื้อพ่อแม่', vanguard: 'ทัพหน้าวุย', headless: 'แม่ทัพหัวขาดไม่จำนน', ambush: 'ซุ่มตีอ้วนเซีย' };
const TYPE_NAME: Record<string, string> = { basic: 'การ์ดพื้นฐาน', tactic: 'การ์ดกลยุทธ์', equip: 'การ์ดอุปกรณ์' };

function choicePrompt(s: GameState, task: Extract<Task, { t: 'choice' }>, p: Player): Prompt | null {
  const d = task.data;
  const base = { player: p.id };
  switch (task.key) {
    case 'discard':
      return { ...base, kind: 'discard', count: d.count, zone: 'hand', reason: `ทิ้งการ์ด ${d.count} ใบ (ถือได้ไม่เกิน ${handLimit(p, s.players)} ใบ)` };
    case 'divineDoctor': {
      const opts = s.players.filter((x) => x.alive && x.id !== p.id && x.hp < x.maxHp).map((x) => ({ id: x.id, label: `${who(x)} (${x.hp}/${x.maxHp})` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: 'หมอเทวดา: เลือกผู้เล่นที่จะให้ฟื้นพลังชีวิต 1 หน่วย', options: [...opts, { id: 'no', label: 'ไม่รักษาใคร' }] };
    }
    case 'qunAlliance': {
      const opts = s.players.filter((x) => x.alive && x.id !== p.id && kingdomOf(x) === 'qun').map((x) => ({ id: x.id, label: `${who(x)} (${gname(x)})` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: 'ผู้นำพันธมิตร: เลือกขุนพลอิสระ คุณกับเขาจั่วคนละ 1 ใบ', options: [...opts, { id: 'no', label: 'ไม่ใช้' }] };
    }
    case 'duelFirst': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive) return null;
      return {
        ...base,
        kind: 'choose',
        reason: `ท้าประลองกับ ${who(t)}: เลือกว่าใครต้องทิ้งการ์ดโจมตีก่อน`,
        options: [
          { id: 'tgt', label: `${t.name} ออกก่อน` },
          { id: 'src', label: 'ฉันออกก่อน' },
        ],
      };
    }
    case 'tapDraw':
      return { ...base, kind: 'choose', tap: 'draw', count: d.n, reason: `ช่วงจั่ว: แตะกองการ์ดเพื่อจั่ว ${d.n} ใบ`, options: [{ id: 'go', label: `จั่ว ${d.n} ใบ` }] };
    case 'tapJudge':
      return { ...base, kind: 'choose', tap: 'judge', reason: `${d.again ? 'ยืมลมตะวันออก — เปิดใหม่' : 'เปิดการ์ดตัดสิน'} (${JUDGE_NAME[d.kind as JudgeKind]}): แตะกองการ์ดเพื่อเปิด`, options: [{ id: 'go', label: 'เปิดการ์ดตัดสิน' }] };
    case 'cottage':
      return {
        ...base,
        kind: 'choose',
        reason: 'ช่วงจั่ว: จั่วปกติ หรือใช้เยือนกระท่อมสามครั้ง',
        options: [
          { id: 'normal', label: 'จั่วปกติ 2 ใบ' },
          { id: 'skill', label: 'เยือนกระท่อม: จั่ว 3 ทิ้ง 2' },
        ],
      };
    case 'cottageDiscard':
      if (p.hand.length === 0) return null;
      return { ...base, kind: 'cards', zone: 'hand', filter: 'any', count: Math.min(2, p.hand.length), reason: 'เยือนกระท่อมสามครั้ง: เลือกทิ้งการ์ดในมือ 2 ใบ' };
    case 'longPlan':
      return { ...base, kind: 'cards', zone: 'hand', filter: 'any', count: 1, optional: true, reason: `วางแผนระยะยาว: เลือกการ์ด 1 ใบวางเป็นแผน (มีอยู่ ${p.plans.length}/2)` };
    case 'bloodSword':
      return { ...base, kind: 'choose', reason: `ดาบเลือด: ยอมเสียพลังชีวิต 1 หน่วย ให้การโจมตี ${who(getPlayer(s, d.tgt))} ครั้งนี้ตั้งรับไม่ได้?`, options: yesNo('เสียพลังชีวิต 1 หน่วย (ตั้งรับไม่ได้)', 'ไม่ใช้') };
    case 'trap':
      return { ...base, kind: 'cards', zone: 'plans', filter: 'any', count: 1, optional: true, reason: 'ล่อเข้ากับดัก: ทิ้งการ์ดแผน 1 ใบเพื่อยกเลิกการโจมตีนี้?' };
    case 'eastWind': {
      const j = s.stack[s.stack.length - 2];
      if (j?.t !== 'judge' || !j.card) return null;
      const target = getPlayer(s, j.who);
      return {
        ...base,
        kind: 'choose',
        reason: `ยืมลมตะวันออก: ${who(target)} เปิดตัดสิน${JUDGE_NAME[j.kind]}ได้ ${cardLabel(j.card)} (${judgeGood(j.kind, j.card) ? 'ผลดีต่อเขา' : 'ผลร้ายต่อเขา'}) — เปิดใหม่ไหม?`,
        options: yesNo('ทิ้งแล้วเปิดใหม่', 'ปล่อยไว้'),
      };
    }
    case 'shoulder': {
      const t = getPlayer(s, d.tgt);
      return { ...base, kind: 'choose', reason: `รับแทนพี่น้อง: ${who(t)} จะเสียพลังชีวิต ${d.n} หน่วย — รับแทนแล้วจั่ว 2 ใบไหม?`, options: yesNo('รับแทน', 'ไม่รับ') };
    }
    case 'peachOath': {
      const t = getPlayer(s, d.who);
      if (t.hp > 0 || !t.alive) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 2, optional: true, reason: `คำสาบานสวนท้อ: ทิ้ง 2 ใบเพื่อให้ ${who(t)} กลับมามีพลังชีวิต 1 หน่วย?` };
    }
    case 'flee':
      return { ...base, kind: 'choose', reason: 'หนีกลับกังตั๋ง: ทิ้งอุปกรณ์ทั้งหมดแล้วพลังชีวิตกลับมาเป็น 1 หน่วย?', options: yesNo('หนี (ทิ้งอุปกรณ์ทั้งหมด)') };
    case 'meiwuPay':
      return {
        ...base,
        kind: 'choose',
        reason: `คลังเหมยอู๋: จ่ายค่าจ้างการ์ดกลยุทธ์ (มีทอง ${p.gold})`,
        options: [
          { id: 'gold', label: '🪙 จ่ายทองคำ 1' },
          { id: 'hp', label: '❤️ เสียพลังชีวิต 1 หน่วย' },
        ],
      };
    case 'tigerBow': {
      const t = getPlayer(s, d.tgt);
      const opts = stripOptions(t);
      if (!opts.length || !t.alive) return null;
      return { ...base, kind: 'choose', reason: `คันธนูพยัคฆ์: เลือกสิ่งที่ ${who(t)} ต้องทิ้ง`, options: opts };
    }
    case 'sabotage': {
      const t = getPlayer(s, d.tgt);
      const opts = stripOptions(t);
      if (!opts.length || !t.alive) return null;
      return { ...base, kind: 'choose', reason: `เผาเสบียง: เลือกว่าจะให้ ${who(t)} ทิ้งการ์ดสุ่มในมือ หรือถอดอุปกรณ์ชิ้นไหน`, options: opts };
    }
    case 'counter': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'strike', count: 1, optional: true, reason: `${COUNTER_NAME[d.key]}: ใช้การ์ดโจมตีโจมตี ${who(t)} ทันที?` };
    }
    case 'unity': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, optional: true, reason: `ร่วมใจกังตั๋ง: มอบการ์ด 1 ใบให้ ${who(t)} แล้วจั่ว 1 ใบ?` };
    }
    case 'feign': {
      const src = getPlayer(s, d.src);
      const opts = s.players.filter((x) => x.alive && x.id !== p.id && x.id !== src.id).map((x) => ({ id: x.id, label: who(x) }));
      if (!opts.length || !src.alive) return null;
      return { ...base, kind: 'choose', reason: `แสร้งพ่าย: เลือกผู้เล่นที่ต้องโจมตี ${who(src)} (ไม่งั้นมอบการ์ดให้คุณ)`, options: [...opts, { id: 'no', label: 'ไม่ใช้' }] };
    }
    case 'feignStrike': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'strike', count: 1, optional: true, reason: `แสร้งพ่ายของ ${who(getPlayer(s, d.zy))}: ใช้การ์ดโจมตีกับ ${who(t)} ไม่งั้นต้องมอบการ์ด 1 ใบให้จิวยี่` };
    }
    case 'feignGive':
    case 'giveTo':
    case 'tributeGive': {
      const to = getPlayer(s, d.to);
      if (!to.alive || usable(p).length === 0) return null;
      const why = task.key === 'tributeGive' ? 'ส่วยราชสำนัก' : d.why ?? 'มอบการ์ด';
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, reason: `${why}: เลือกการ์ด 1 ใบมอบให้ ${who(to)}` };
    }
    case 'celebrate': {
      const card = p.hand.find((c) => c.id === d.card);
      if (!card) return null;
      const opts = targetsFor(tableFor(s), p.id, 'strike').map((id) => ({ id, label: `โจมตี ${who(getPlayer(s, id))}` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: 'ฉลองชัย: ใช้การ์ดโจมตีที่ปล้นมาโจมตีทันที (ไม่นับโควตา)?', options: [...opts, { id: 'no', label: 'เก็บไว้' }] };
    }
    case 'spyTake': {
      if (!s.reveal || s.reveal.player !== p.id) return null;
      const hearts = s.reveal.cards.filter((c) => c.suit === 'heart');
      return {
        ...base,
        kind: 'cards',
        zone: 'reveal',
        filter: 'heart',
        count: 1,
        optional: hearts.length === 0,
        reason: hearts.length ? `สายลับในวัง: เลือกการ์ด ♥ 1 ใบจากมือของ ${who(getPlayer(s, d.tgt))}` : `สายลับในวัง: ${who(getPlayer(s, d.tgt))} ไม่มีการ์ด ♥`,
      };
    }
    case 'burnPick': {
      if (equipCards(p).length === 0) return null;
      return { ...base, kind: 'cards', zone: 'equipped', filter: 'any', count: 1, reason: 'เผาค่ายเจ็ดร้อยลี้: เลือกอุปกรณ์ 1 ชิ้นที่จะทิ้ง' };
    }
    case 'forcedMarch':
      return {
        ...base,
        kind: 'choose',
        reason: 'ช่วงจั่ว: จั่วปกติ หรือใช้สามวันห้าร้อยลี้',
        options: [
          { id: 'normal', label: `จั่วปกติ ${d.n} ใบ` },
          { id: 'skill', label: `สามวันห้าร้อยลี้: จั่ว ${d.n - 1} ใบ โจมตีได้เพิ่ม 1 ครั้ง ระยะ +1` },
        ],
      };
    case 'forceDiscard': {
      const pool = d.zone === 'usable' ? usable(p) : p.hand;
      if (pool.length === 0) return null;
      const n = Math.min(d.count, pool.length);
      return { ...base, kind: 'cards', zone: d.zone === 'usable' ? 'usable' : 'hand', filter: 'any', count: n, reason: `${d.why}: เลือกทิ้งการ์ด ${n} ใบ` };
    }
    case 'recommend': {
      const opts = alivePlayers(s).map((x) => ({ id: x.id, label: x.id === p.id ? `ตัวเอง (${who(x)})` : `${who(x)} (${gname(x)})` }));
      return { ...base, kind: 'choose', reason: 'แนะนำคนเก่ง: เลือกผู้เล่นที่จะจั่วการ์ด 2 ใบ', options: opts };
    }
    case 'tigerWolfB': {
      const a = getPlayer(s, d.a);
      if (!a.alive) return null;
      const table = tableFor(s);
      const opts = alivePlayers(s)
        .filter((b) => b.id !== a.id && b.id !== p.id && inRange(table, a, b.id))
        .map((b) => ({ id: b.id, label: `${who(b)} (${gname(b)})` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: `${d.lure ? 'เพลงพิณยั่วใจ' : 'ล่อเสือกลืนหมาป่า'}: เลือกคนที่ ${who(a)} ต้องโจมตี`, options: opts };
    }
    case 'tigerWolfStrike': {
      const b = getPlayer(s, d.b);
      if (!b.alive) return null;
      if (d.lure) return { ...base, kind: 'cards', zone: 'usable', filter: 'strike', count: 1, optional: true, reason: `เพลงพิณยั่วใจของ ${who(getPlayer(s, d.xy))}: ใช้การ์ดโจมตีกับ ${who(b)} ไม่งั้นทิ้งการ์ด 2 ใบ` };
      return { ...base, kind: 'cards', zone: 'usable', filter: 'strike', count: 1, optional: true, reason: `ล่อเสือกลืนหมาป่าของ ${who(getPlayer(s, d.xy))}: ใช้การ์ดโจมตีกับ ${who(b)} ไม่งั้นเขาเอาการ์ดสุ่ม 1 ใบจากคุณ` };
    }
    case 'transform': {
      const raid = targetsFor(tableFor(s), p.id, 'raid').map((id) => ({ id, label: `ปล้นค่าย ${who(getPlayer(s, id))}` }));
      return { ...base, kind: 'choose', reason: 'เวทแปลงกาย: ใช้เป็นการ์ดอะไร?', options: [{ id: 'supply', label: 'เสบียงหลวง (จั่ว 2 ใบ)' }, ...raid] };
    }
    case 'redScarf':
      if (equipCards(p).length === 0) return null;
      return { ...base, kind: 'cards', zone: 'equipped', filter: 'any', count: 1, optional: true, reason: 'ผ้าโพกหัวแดง: ทิ้งอุปกรณ์ที่สวมอยู่ 1 ชิ้นแทนการ์ดตั้งรับ?' };
    case 'yinping': {
      const opts = [];
      if (p.equip.horsePlus || p.equip.horseMinus) opts.push({ id: 'horse', label: `ทิ้ง${CARD_DEFS[(p.equip.horsePlus ?? p.equip.horseMinus)!.def].name}` });
      if (usable(p).filter((c) => c.suit === 'club').length >= 2) opts.push({ id: 'clubs', label: 'ทิ้งการ์ด ♣ 2 ใบ' });
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: 'ลอบข้ามอิมเป๋ง: จ่ายด้วยอะไร?', options: [...opts, { id: 'no', label: 'ยกเลิก' }] };
    }
    case 'yinpingClubs':
      return { ...base, kind: 'cards', zone: 'usable', filter: 'club', count: 2, reason: 'ลอบข้ามอิมเป๋ง: เลือกการ์ด ♣ 2 ใบที่จะทิ้ง' };
    case 'sevenStepsType': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive) return null;
      return {
        ...base,
        kind: 'choose',
        reason: `กลอนเจ็ดก้าว: เลือกชนิดการ์ดที่ ${who(t)} ต้องทิ้ง`,
        options: Object.entries(TYPE_NAME).map(([id, label]) => ({ id, label })),
      };
    }
    case 'sevenStepsDrop': {
      const cp = getPlayer(s, d.cp);
      if (!cp.alive || p.hand.length === 0) return null;
      return {
        ...base,
        kind: 'cards',
        zone: 'hand',
        filter: d.type,
        count: 1,
        optional: true,
        reason: `กลอนเจ็ดก้าวของ ${who(cp)}: ทิ้ง${TYPE_NAME[d.type]}จากมือ 1 ใบ ไม่งั้นเขาดูมือคุณแล้วเอาไป 1 ใบ`,
      };
    }
    case 'sevenStepsTake': {
      if (!s.reveal || s.reveal.player !== p.id || !s.reveal.cards.length) return null;
      return { ...base, kind: 'cards', zone: 'reveal', filter: 'any', count: 1, reason: `กลอนเจ็ดก้าว: เลือกการ์ด 1 ใบจากมือของ ${who(getPlayer(s, d.tgt))}` };
    }
    case 'relyGraceGive': {
      const to = getPlayer(s, d.to);
      if (!to.alive || p.hand.length === 0) return null;
      return { ...base, kind: 'cards', zone: 'hand', filter: 'any', count: 1, optional: true, reason: `อาศัยบารมี: ${who(to)} ขอการ์ด 1 ใบ ถ้าให้ ทั้งคู่จั่วคนละ 1 ใบ` };
    }
    case 'peekTop': {
      const top = topCard(s);
      if (!top) return null;
      s.reveal = { player: p.id, cards: [top] };
      return { ...base, kind: 'cards', zone: 'reveal', filter: 'any', count: 1, optional: true, reason: `${d.why}: การ์ดบนสุดของกองจั่ว — เลือกการ์ดเพื่อย้ายไปไว้ใต้กอง หรือข้ามเพื่อปล่อยไว้` };
    }
    case 'foresee':
      if (!topCard(s)) return null;
      return {
        ...base,
        kind: 'choose',
        reason: 'คาดการณ์ศึก: ทายสีการ์ดบนสุดของกองจั่ว (ถูก = เก็บเข้ามือ)',
        options: [
          { id: 'red', label: '♥♦ สีแดง' },
          { id: 'black', label: '♠♣ สีดำ' },
        ],
      };
    case 'disciple': {
      ensureDeck(s, d.n + 1);
      const look = s.deck.slice(-(d.n + 1)).reverse();
      if (!look.length) return null;
      s.reveal = { player: p.id, cards: look };
      return { ...base, kind: 'cards', zone: 'reveal', filter: 'any', count: 1, reason: `ศิษย์ขงเบ้ง: เลือก 1 ใบวางคืนบนกอง ที่เหลือ ${look.length - 1} ใบเก็บเข้ามือ` };
    }
    case 'sharePears': {
      const opts = s.players.filter((x) => x.alive && x.id !== p.id).map((x) => ({ id: x.id, label: `แบ่งให้ ${who(x)}` }));
      return { ...base, kind: 'choose', reason: `ช่วงจั่ว: จั่ว ${d.n} ใบ — แบ่งสาลี่ให้ใครเลือก 1 ใบ แล้วคุณจั่วเพิ่ม 1 ใบไหม?`, options: [{ id: 'normal', label: `จั่วปกติ ${d.n} ใบ` }, ...opts] };
    }
    case 'pearPick': {
      const from = getPlayer(s, d.from);
      const list = from.hand.filter((c) => (d.ids as number[]).includes(c.id));
      if (!list.length) return null;
      s.reveal = { player: p.id, cards: list };
      return { ...base, kind: 'cards', zone: 'reveal', filter: 'any', count: 1, reason: `แบ่งสาลี่: เลือกการ์ด 1 ใบจากที่ ${who(from)} เพิ่งจั่ว` };
    }
    case 'fortress':
      return { ...base, kind: 'cards', zone: 'hand', filter: 'any', count: 1, optional: true, reason: `ตั้งมั่นฟ่านเฉิง: วางการ์ด 1 ใบเป็นค่าย (การ์ดแผน มีอยู่ ${p.plans.length}/2)` };
    case 'fortGuard':
      if (!p.plans.length) return null;
      return { ...base, kind: 'cards', zone: 'plans', filter: 'any', count: 1, optional: true, reason: 'ตั้งมั่นฟ่านเฉิง: ทิ้งการ์ดแผน 1 ใบแทนการ์ดตั้งรับ?' };
    case 'chencangPay':
      if (!usable(p).length) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, optional: true, reason: `ป้อมตันฉาง: ทิ้งการ์ดเพิ่ม 1 ใบ ไม่งั้นการโจมตี ${who(getPlayer(s, d.tgt))} ไม่มีผล` };
    case 'trident': {
      const t = getPlayer(s, d.tgt);
      const ring = alivePlayers(s).sort((a, b) => a.seat - b.seat);
      const i = ring.findIndex((x) => x.id === t.id);
      if (i < 0) return null;
      const near = [ring[(i + 1) % ring.length], ring[(i - 1 + ring.length) % ring.length]].filter((x, k, arr) => x.id !== p.id && x.id !== t.id && arr.indexOf(x) === k);
      if (!near.length) return null;
      return { ...base, kind: 'choose', reason: `ทวนสามแฉก: ทิ้งการ์ดเพิ่ม 1 ใบ เพื่อโจมตีคนที่นั่งติด ${who(t)} ด้วย?`, options: [...near.map((x) => ({ id: x.id, label: `โจมตี ${who(x)} ด้วย` })), { id: 'no', label: 'ไม่ใช้' }] };
    }
    case 'tridentPay':
      if (!usable(p).length) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, optional: true, reason: `ทวนสามแฉก: เลือกการ์ด 1 ใบที่จะทิ้ง (โจมตี ${who(getPlayer(s, d.tgt))})` };
    case 'captureTake': {
      const t = getPlayer(s, d.tgt);
      const opts = stripOptions(t).map((o) => ({ id: o.id, label: o.id === 'hand' ? `เอาการ์ดสุ่มในมือ 1 ใบ (มี ${t.hand.length} ใบ)` : o.label.replace('ถอด', 'เอา') }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: `เจ็ดจับเจ็ดปล่อย: เลือกการ์ดที่จะเอาจาก ${who(t)}`, options: opts };
    }
    case 'surrender':
      return { ...base, kind: 'choose', reason: `ยอมสวามิภักดิ์: มอบการ์ดในมือทั้งหมดให้ ${who(getPlayer(s, d.src))} แล้วพลังชีวิตกลับมาเป็น 1 หน่วย?`, options: yesNo('ยอมสวามิภักดิ์') };
    case 'phoenixFall': {
      const opts = s.players.filter((x) => x.alive && x.id !== p.id).map((x) => ({ id: x.id, label: `${who(x)} (${gname(x)})` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: 'หงส์ร่วงเนินลกฮองโห: เลือกผู้เล่นที่จะได้การ์ดในมือและอุปกรณ์ทั้งหมดของคุณ', options: [...opts, { id: 'no', label: 'ไม่ให้ใคร' }] };
    }
    case 'greatAxe': {
      const t = getPlayer(s, d.tgt);
      const opts = stripOptions(t).filter((o) => o.id === 'eq:weapon' || o.id === 'eq:armor');
      if (!opts.length || !t.alive) return null;
      return { ...base, kind: 'choose', reason: `ขวานใหญ่: เลือกอุปกรณ์ที่ ${who(t)} ต้องทิ้ง`, options: opts };
    }
    case 'survive':
      if (!usable(p).length) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, optional: true, reason: `รู้จักเอาตัวรอด: ทิ้งการ์ด 1 ใบ เพื่อไม่ได้รับผลจาก${CARD_DEFS[d.kind as CardKind].name}ของ ${who(getPlayer(s, d.src))}?` };
    case 'changeMaster': {
      const card = p.delayed.find((c) => c.id === d.card);
      if (!card) return null;
      const kind = kindOf(card);
      const opts = s.players.filter((x) => x.alive && x.id !== p.id && !x.delayed.some((c) => kindOf(c) === kind)).map((x) => ({ id: x.id, label: `ย้ายไปหน้า ${who(x)}` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: `รู้จักเปลี่ยนนาย: ทิ้งการ์ด 1 ใบ เพื่อย้าย${CARD_DEFS[card.def].name}ไปหน้าคนอื่น?`, options: [...opts, { id: 'no', label: 'ไม่ใช้' }] };
    }
    case 'changeMasterPay':
      if (!usable(p).length) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, optional: true, reason: 'รู้จักเปลี่ยนนาย: เลือกการ์ด 1 ใบที่จะทิ้ง' };
    case 'kuaiPlan': {
      const opts = targetsFor(tableFor(s), p.id, 'sabotage').map((id) => ({ id, label: `เผาเสบียง ${who(getPlayer(s, id))}` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: 'แผนสองพี่น้อง: เผาเสบียงใคร?', options: opts };
    }
    case 'chainSecond': {
      const a = getPlayer(s, d.a);
      const opts = s.players.filter((x) => x.alive && x.id !== a.id).map((x) => ({ id: x.id, label: x.id === p.id ? `ตัวเอง (${who(x)})` : who(x) }));
      if (!opts.length || !a.alive) return null;
      return { ...base, kind: 'choose', reason: `แผนห่วงโซ่: เลือกคนที่จะล่ามโซ่ไว้กับ ${who(a)}`, options: opts };
    }
    case 'ratCaseTake': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive) return null;
      s.reveal = { player: p.id, cards: [...t.hand] };
      const has = t.hand.some((c) => matchFilter(c, 'tactic'));
      return {
        ...base,
        kind: 'cards',
        zone: 'reveal',
        filter: 'tactic',
        count: 1,
        optional: !has,
        reason: has ? `สืบคดีขี้หนู: เลือกการ์ดกลยุทธ์ 1 ใบที่ ${who(t)} ต้องทิ้ง` : `สืบคดีขี้หนู: ${who(t)} ไม่มีการ์ดกลยุทธ์ — คุณต้องทิ้งการ์ด 1 ใบ`,
      };
    }
    case 'inciteStrike': {
      const hasStrike = usable(p).some((c) => kindOf(c) === 'strike');
      const opts = hasStrike ? targetsFor(tableFor(s), p.id, 'strike').filter((id) => id !== d.jx).map((id) => ({ id, label: `โจมตี ${who(getPlayer(s, id))}` })) : [];
      return { ...base, kind: 'choose', reason: `ยุให้บุกเมืองของ ${who(getPlayer(s, d.jx))}: ต้องโจมตีใครสักคนทันที ไม่งั้นเสียพลังชีวิต 1 หน่วย`, options: [...opts, { id: 'no', label: 'ไม่โจมตี (เสียพลังชีวิต 1 หน่วย)' }] };
    }
    case 'seeHand': {
      const of = getPlayer(s, d.of);
      if (!of.alive || !of.hand.length) return null;
      s.reveal = { player: p.id, cards: [...of.hand] };
      return { ...base, kind: 'cards', zone: 'reveal', filter: 'none', count: 1, optional: true, reason: `คำทัดทาน: การ์ดในมือของ ${who(of)} (ดูได้อย่างเดียว) — กดข้ามเมื่อดูเสร็จ` };
    }
    case 'exposePick': {
      const a = getPlayer(s, d.a);
      if (!a.alive || !a.hand.length) return null;
      s.reveal = { player: p.id, cards: [...a.hand] };
      return { ...base, kind: 'cards', zone: 'reveal', filter: 'any', count: 1, reason: `เปิดโปงอัวเชา: เลือกการ์ด 1 ใบของ ${who(a)} ที่จะมอบให้คนอื่น` };
    }
    case 'exposeTo': {
      const a = getPlayer(s, d.a);
      const opts = s.players.filter((x) => x.alive && x.id !== p.id && x.id !== a.id).map((x) => ({ id: x.id, label: `มอบให้ ${who(x)}` }));
      if (!opts.length || !a.hand.some((c) => c.id === d.card)) return null;
      return { ...base, kind: 'choose', reason: `เปิดโปงอัวเชา: มอบการ์ดของ ${who(a)} ให้ใคร?`, options: opts };
    }
    case 'gatherTalent': {
      const list = (d.cards as number[]).map((id) => s.discard.find((c) => c.id === id)).filter(Boolean) as Card[];
      if (!list.length) return null;
      return { ...base, kind: 'cards', zone: 'list', list, filter: 'any', count: 1, optional: true, reason: 'รวบรวมคนเก่ง: เลือกการ์ด 1 ใบจากผู้ที่เพิ่งตาย' };
    }
  }
  throw new Error(`unknown choice ${task.key}`);
}

function resolveChoice(s: GameState, task: Extract<Task, { t: 'choice' }>, me: Player, ans: Answer, cards: Card[]) {
  const d = task.data;
  const opt = 'id' in ans ? ans.id : null;
  switch (task.key) {
    case 'discard':
      for (const c of cards) discardFrom(s, me, c.id);
      log(s, `${who(me)} ทิ้ง ${cards.map(cardLabel).join(', ')}`);
      return;
    case 'divineDoctor':
      if (opt && opt !== 'no') {
        const t = getPlayer(s, opt);
        heal(s, t, 1);
        friendlyHeat(s, me, t);
        log(s, `🌿 ${who(me)} หมอเทวดา: ${who(t)} ฟื้นพลังชีวิต 1 หน่วย`);
      }
      return;
    case 'qunAlliance':
      if (opt && opt !== 'no') {
        const t = getPlayer(s, opt);
        draw(s, me, 1);
        draw(s, t, 1);
        log(s, `⭐ ${who(me)} ผู้นำพันธมิตร: ${who(me)} กับ ${who(t)} จั่วคนละ 1 ใบ`);
      }
      return;
    case 'duelFirst': {
      const t = getPlayer(s, d.tgt);
      const first = opt === 'src' ? me : t;
      log(s, `⚔ ${who(me)} ท้าประลอง ${who(t)} — ${who(first)} ต้องออกการ์ดโจมตีก่อน`);
      s.stack.push({ t: 'duel', src: me.id, tgt: t.id, turnOf: first.id });
      return;
    }
    case 'tapDraw':
      drawLog(s, me, d.n, 'ช่วงจั่ว');
      return;
    case 'tapJudge':
      return; // the judgment underneath now flips
    case 'cottage':
      if (opt === 'skill') {
        drawLog(s, me, 3, 'เยือนกระท่อมสามครั้ง:');
        choice(s, 'cottageDiscard', me.id);
      } else {
        drawLog(s, me, 2, 'ช่วงจั่ว');
      }
      return;
    case 'cottageDiscard':
      for (const c of cards) discardFrom(s, me, c.id);
      log(s, `${who(me)} ทิ้ง 2 ใบ`);
      return;
    case 'longPlan':
      if (cards.length) {
        me.plans.push(removeCard(me, cards[0].id));
        log(s, `📜 ${who(me)} วางแผนระยะยาว: วางการ์ดเป็นแผน (มี ${me.plans.length} ใบ)`);
      }
      return;
    case 'bloodSword':
      if (opt === 'yes') {
        me.turnUsed.push('bloodSword');
        const need = [...s.stack].reverse().find((x) => x.t === 'need');
        if (need?.t === 'need') need.unguardable = true;
        log(s, `🩸 ${who(me)} ดาบเลือด: ยอมเสียพลังชีวิต 1 หน่วย`);
        fx(s, { kind: 'gear', to: me.id, gear: 'bloodSword', label: 'ดาบเลือด: ตั้งรับไม่ได้!', good: false });
        s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
      }
      return;
    case 'trap':
      if (cards.length) {
        discardFrom(s, me, cards[0].id);
        me.roundUsed.push('trap');
        const need = s.stack[s.stack.length - 1];
        if (need?.t === 'need') need.cancelled = true;
        log(s, `📜 ${who(me)} ล่อเข้ากับดัก: ทิ้งแผน ${cardLabel(cards[0])} ยกเลิกการโจมตี`);
      }
      return;
    case 'eastWind':
      if (opt === 'yes') {
        me.turnUsed.push('eastWind');
        const j = s.stack[s.stack.length - 1];
        if (j?.t === 'judge' && j.card) {
          // the old card stays in the discard pile (where every revealed card goes); the judged player flips a new one
          log(s, `🌬 ${who(me)} ยืมลมตะวันออก: ทิ้ง ${cardLabel(j.card)} แล้วให้ ${who(getPlayer(s, j.who))} เปิดตัดสินใหม่`);
          fx(s, { kind: 'tactic', from: me.id, to: j.who, label: 'ยืมลมตะวันออก' });
          j.card = null;
          j.tapped = false;
          j.again = true;
          j.asked = false; // asked again only if some other Zhuge Liang has not used his in this turn
        }
      }
      return;
    case 'shoulder':
      if (opt === 'yes') {
        me.roundUsed.push('shoulder');
        const dmg = s.stack[s.stack.length - 1];
        if (dmg?.t === 'damage') {
          log(s, `⭐ ${who(me)} รับแทนพี่น้อง: รับความเสียหายแทน ${who(getPlayer(s, dmg.tgt))}`);
          dmg.tgt = me.id;
        }
        drawLog(s, me, 2, 'รับแทนพี่น้อง:');
      }
      return;
    case 'peachOath':
      if (cards.length === 2) {
        for (const c of cards) discardFrom(s, me, c.id);
        me.roundUsed.push('peachOath');
        const t = getPlayer(s, d.who);
        t.hp = 1;
        log(s, `👑 ${who(me)} คำสาบานสวนท้อ: ${who(t)} กลับมามีพลังชีวิต 1 หน่วย`);
      }
      return;
    case 'flee':
      if (opt === 'yes') {
        me.gameUsed.push('flee');
        s.discard.push(...equipCards(me));
        me.equip = {};
        me.hp = 1;
        log(s, `🏃‍♀️ ${who(me)} หนีกลับกังตั๋ง: ทิ้งอุปกรณ์ทั้งหมด พลังชีวิตกลับมาเป็น 1 หน่วย`);
      }
      return;
    case 'meiwuPay':
      if (opt === 'gold' && me.gold > 0) {
        me.gold--;
        log(s, `🪙 ${who(me)} จ่ายทองคำ 1 (เหลือ ${me.gold})`);
      } else {
        log(s, `🪙 ${who(me)} เสียพลังชีวิต 1 หน่วย เพื่อจ้างคน`);
        s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
      }
      return;
    case 'tigerBow':
      stripApply(s, getPlayer(s, d.tgt), opt, '🏹', `${who(me)} คันธนูพยัคฆ์: `);
      return;
    case 'sabotage':
      stripApply(s, getPlayer(s, d.tgt), opt, '🔥', `${who(me)} เผาเสบียง: `);
      return;
    case 'counter':
      if (cards.length) {
        const c = discardFrom(s, me, cards[0].id);
        if (d.key === 'vanguard') me.roundUsed.push('vanguard');
        if (d.key === 'ambush') me.turnUsed.push('ambush');
        launchStrike(s, me, getPlayer(s, d.tgt), [c], { quota: false, note: COUNTER_NAME[d.key] });
      }
      return;
    case 'unity':
      if (cards.length) {
        const t = getPlayer(s, d.tgt);
        giveCard(me, t, cards[0].id);
        me.roundUsed.push('unity');
        draw(s, me, 1);
        log(s, `⭐ ${who(me)} ร่วมใจกังตั๋ง: มอบการ์ดให้ ${who(t)} แล้วจั่ว 1 ใบ`);
      }
      return;
    case 'feign':
      if (opt && opt !== 'no') {
        me.roundUsed.push('feignDefeat');
        const forced = getPlayer(s, opt);
        log(s, `🎭 ${who(me)} แสร้งพ่าย: ${who(forced)} ต้องโจมตี ${who(getPlayer(s, d.src))} ไม่งั้นมอบการ์ดให้`);
        // pushed in reverse: the strike question first, the give-a-card fallback after
        s.stack.push({ t: 'choice', key: 'feignGive', who: forced.id, data: { to: me.id, why: 'แสร้งพ่าย' } });
        choice(s, 'feignStrike', forced.id, { tgt: d.src, zy: me.id });
      }
      return;
    case 'feignStrike': {
      const give = s.stack[s.stack.length - 1];
      if (cards.length) {
        if (give?.t === 'choice' && give.key === 'feignGive') s.stack.pop();
        const c = discardFrom(s, me, cards[0].id);
        launchStrike(s, me, getPlayer(s, d.tgt), [c], { quota: false, note: 'แสร้งพ่าย' });
      }
      return;
    }
    case 'feignGive':
    case 'giveTo':
    case 'tributeGive': {
      const to = getPlayer(s, d.to);
      giveCard(me, to, cards[0].id);
      log(s, `${who(me)} มอบการ์ด 1 ใบให้ ${who(to)}${task.key === 'tributeGive' ? ' (ส่วยราชสำนัก)' : ''}`);
      return;
    }
    case 'celebrate':
      if (opt && opt !== 'no') {
        const t = getPlayer(s, opt);
        if (!targetsFor(tableFor(s), me.id, 'strike').includes(t.id)) throw new GameError('เลือกเป้าหมายนี้ไม่ได้');
        const c = discardFrom(s, me, d.card);
        launchStrike(s, me, t, [c], { quota: false, note: 'ฉลองชัย' });
      }
      return;
    case 'spyTake': {
      const t = getPlayer(s, d.tgt);
      s.reveal = null;
      if (cards.length) {
        giveCard(t, me, cards[0].id);
        log(s, `🕵️ ${who(me)} สายลับในวัง: เอา ${cardLabel(cards[0])} จาก ${who(t)}`);
        lostHandCard(s, t);
      } else log(s, `🕵️ ${who(me)} สายลับในวัง: ไม่พบการ์ด ♥`);
      return;
    }
    case 'burnPick':
      discardFrom(s, me, cards[0].id);
      log(s, `🔥 ${who(me)} ทิ้ง ${cardLabel(cards[0])}`);
      return;
    case 'forcedMarch': {
      let n = d.n;
      if (opt === 'skill') {
        n--;
        me.bonusStrikes++;
        me.rangeBonus = (me.rangeBonus ?? 0) + 1;
        log(s, `🏇 ${who(me)} สามวันห้าร้อยลี้: จั่วน้อยลง 1 ใบ เทิร์นนี้โจมตีได้เพิ่ม 1 ครั้ง ระยะ +1`);
      }
      drawPhase(s, me, n);
      return;
    }
    case 'forceDiscard':
      for (const c of cards) discardFrom(s, me, c.id);
      log(s, `${who(me)} ทิ้ง ${cards.map(cardLabel).join(', ')} (${d.why})`);
      return;
    case 'recommend': {
      const t = getPlayer(s, opt!);
      friendlyHeat(s, me, t);
      drawLog(s, t, 2, `แนะนำคนเก่ง (จาก ${who(me)}):`);
      return;
    }
    case 'tigerWolfB': {
      const a = getPlayer(s, d.a);
      const b = getPlayer(s, opt!);
      log(s, d.lure ? `🎵 ${who(me)} เพลงพิณยั่วใจ: ${who(a)} ต้องโจมตี ${who(b)} ไม่งั้นทิ้งการ์ด 2 ใบ` : `🐯 ${who(me)} ล่อเสือกลืนหมาป่า: ${who(a)} ต้องโจมตี ${who(b)} ไม่งั้นเสียการ์ด 1 ใบ`);
      choice(s, 'tigerWolfStrike', a.id, { b: b.id, xy: me.id, lure: d.lure });
      return;
    }
    case 'tigerWolfStrike': {
      const b = getPlayer(s, d.b);
      if (cards.length) {
        const c = discardFrom(s, me, cards[0].id);
        launchStrike(s, me, b, [c], { quota: false, note: d.lure ? 'เพลงพิณยั่วใจ' : 'ล่อเสือกลืนหมาป่า' });
        return;
      }
      if (d.lure) {
        if (usable(me).length) choice(s, 'forceDiscard', me.id, { count: 2, why: 'เพลงพิณยั่วใจ', zone: 'usable' });
        return;
      }
      const xy = getPlayer(s, d.xy);
      if (!xy.alive) return;
      const got = removeRandomExposed(s, me);
      if (!got) return log(s, `${who(me)} ไม่โจมตี แต่ไม่มีการ์ดให้เอา`);
      xy.hand.push(got.card);
      fx(s, { kind: 'steal', from: me.id, to: xy.id, label: 'ล่อเสือ' });
      log(s, `🐯 ${who(me)} ไม่โจมตี — ${who(xy)} เอาการ์ด${got.fromHand ? 'จากมือ' : ` ${cardLabel(got.card)}`} ไป`);
      if (got.fromHand) lostHandCard(s, me);
      return;
    }
    case 'transform':
      if (opt === 'supply') useTactic(s, me, 'supply', undefined, null);
      else {
        if (!targetsFor(tableFor(s), me.id, 'raid').includes(opt!)) throw new GameError('เลือกเป้าหมายนี้ไม่ได้');
        useTactic(s, me, 'raid', getPlayer(s, opt!), null);
      }
      return;
    case 'redScarf':
      if (cards.length) {
        discardFrom(s, me, cards[0].id);
        me.roundUsed.push('redScarf');
        const need = s.stack[s.stack.length - 1];
        log(s, `🧣 ${who(me)} ผ้าโพกหัวแดง: ทิ้ง ${cardLabel(cards[0])} แทนการ์ดตั้งรับ`);
        fx(s, { kind: 'guard', to: me.id, label: 'ผ้าโพกหัวแดง' });
        if (need?.t === 'need') {
          need.left = (need.left ?? 1) - 1;
          if (need.left <= 0) need.blocked = true;
        }
      }
      return;
    case 'yinping':
      if (opt === 'horse') {
        const h = (me.equip.horsePlus ?? me.equip.horseMinus)!;
        discardFrom(s, me, h.id);
        me.turnUsed.push('yinping');
        me.freeReach = true;
        log(s, `🏔 ${who(me)} ลอบข้ามอิมเป๋ง: ทิ้ง${CARD_DEFS[h.def].name} การโจมตีครั้งถัดไปไม่สนระยะ`);
      } else if (opt === 'clubs') choice(s, 'yinpingClubs', me.id);
      return;
    case 'yinpingClubs':
      for (const c of cards) discardFrom(s, me, c.id);
      me.turnUsed.push('yinping');
      me.freeReach = true;
      log(s, `🏔 ${who(me)} ลอบข้ามอิมเป๋ง: ทิ้ง ${cards.map(cardLabel).join(', ')} การโจมตีครั้งถัดไปไม่สนระยะ`);
      return;
    case 'sevenStepsType': {
      const t = getPlayer(s, d.tgt);
      log(s, `📜 ${who(me)} กลอนเจ็ดก้าว: ${who(t)} ต้องทิ้ง${TYPE_NAME[opt!]} 1 ใบ`);
      choice(s, 'sevenStepsDrop', t.id, { cp: me.id, type: opt });
      return;
    }
    case 'sevenStepsDrop': {
      const cp = getPlayer(s, d.cp);
      if (cards.length) {
        discardFrom(s, me, cards[0].id);
        log(s, `${who(me)} ทิ้ง ${cardLabel(cards[0])} (กลอนเจ็ดก้าว)`);
        return;
      }
      if (!cp.alive || !me.hand.length) return;
      s.reveal = { player: cp.id, cards: [...me.hand] };
      log(s, `📜 ${who(me)} ไม่ทิ้ง — ${who(cp)} ดูมือแล้วเลือกเอาไป 1 ใบ`);
      choice(s, 'sevenStepsTake', cp.id, { tgt: me.id });
      return;
    }
    case 'sevenStepsTake': {
      const t = getPlayer(s, d.tgt);
      s.reveal = null;
      giveCard(t, me, cards[0].id);
      fx(s, { kind: 'steal', from: t.id, to: me.id, label: 'กลอนเจ็ดก้าว' });
      log(s, `📜 ${who(me)} เอาการ์ด 1 ใบจากมือของ ${who(t)}`);
      lostHandCard(s, t);
      return;
    }
    case 'relyGraceGive': {
      const to = getPlayer(s, d.to);
      if (!cards.length) return log(s, `${who(me)} ไม่ให้การ์ด ${who(to)}`);
      giveCard(me, to, cards[0].id);
      friendlyHeat(s, me, to);
      draw(s, me, 1);
      draw(s, to, 1);
      log(s, `🙏 ${who(me)} มอบการ์ด 1 ใบให้ ${who(to)} (อาศัยบารมี) — ทั้งคู่จั่วคนละ 1 ใบ`);
      return;
    }
    case 'peekTop':
      s.reveal = null;
      if (cards.length && s.deck[s.deck.length - 1]?.id === cards[0].id) {
        s.deck.unshift(s.deck.pop()!);
        log(s, `🔭 ${who(me)} ${d.why}: ย้ายการ์ดบนสุดไปไว้ใต้กอง`);
      } else log(s, `🔭 ${who(me)} ${d.why}: ดูการ์ดบนสุดแล้วปล่อยไว้`);
      return;
    case 'foresee': {
      const top = topCard(s);
      if (!top) return;
      const right = (opt === 'red') === isRed(top);
      log(s, `🔮 ${who(me)} คาดการณ์ศึก: ทาย${opt === 'red' ? 'สีแดง' : 'สีดำ'} — การ์ดบนสุดคือ ${cardLabel(top)}${right ? ' ทายถูก! เก็บเข้ามือ' : ' ทายผิด'}`);
      if (right) {
        me.hand.push(s.deck.pop()!);
        fx(s, { kind: 'draw', to: me.id, label: '1' });
      }
      return;
    }
    case 'disciple': {
      const look = s.reveal?.cards ?? [];
      s.reveal = null;
      const back = cards[0];
      for (const c of look) {
        const i = s.deck.findIndex((x) => x.id === c.id);
        if (i < 0) continue;
        const [card] = s.deck.splice(i, 1);
        if (card.id === back.id) continue;
        me.hand.push(card);
      }
      s.deck.push(back);
      fx(s, { kind: 'draw', to: me.id, label: String(look.length - 1) });
      log(s, `📖 ${who(me)} ศิษย์ขงเบ้ง: ดู ${look.length} ใบ เก็บ ${look.length - 1} ใบ วางคืน 1 ใบ`);
      return;
    }
    case 'sharePears': {
      const before = me.hand.length;
      drawLog(s, me, d.n, 'ช่วงจั่ว');
      const ids = me.hand.slice(before).map((c) => c.id);
      if (opt !== 'normal' && ids.length) {
        log(s, `🍐 ${who(me)} แบ่งสาลี่ให้ ${who(getPlayer(s, opt!))} เลือก 1 ใบ`);
        choice(s, 'pearPick', opt!, { from: me.id, ids });
      }
      return;
    }
    case 'pearPick': {
      s.reveal = null;
      const from = getPlayer(s, d.from);
      giveCard(from, me, cards[0].id);
      friendlyHeat(s, from, me);
      log(s, `🍐 ${who(me)} เลือกการ์ด 1 ใบจาก ${who(from)}`);
      if (from.alive) drawLog(s, from, 1, 'แบ่งสาลี่: จั่วเพิ่ม');
      return;
    }
    case 'fortress':
      if (cards.length) {
        me.plans.push(removeCard(me, cards[0].id));
        log(s, `🏯 ${who(me)} ตั้งมั่นฟ่านเฉิง: วางการ์ดเป็นค่าย (มี ${me.plans.length} ใบ)`);
      }
      return;
    case 'fortGuard':
      if (cards.length) {
        discardFrom(s, me, cards[0].id);
        const need = s.stack[s.stack.length - 1];
        log(s, `🏯 ${who(me)} ตั้งมั่นฟ่านเฉิง: ทิ้งการ์ดค่ายแทนการ์ดตั้งรับ`);
        fx(s, { kind: 'guard', to: me.id, label: 'ตั้งมั่นฟ่านเฉิง' });
        if (need?.t === 'need') {
          need.left = (need.left ?? 1) - 1;
          if (need.left <= 0) need.blocked = true;
        }
      }
      return;
    case 'chencangPay': {
      if (cards.length) {
        discardFrom(s, me, cards[0].id);
        log(s, `🏯 ป้อมตันฉาง: ${who(me)} ทิ้ง ${cardLabel(cards[0])} เพื่อโจมตีต่อ`);
        return;
      }
      const need = [...s.stack].reverse().find((x) => x.t === 'need' && x.who === d.tgt);
      if (need?.t === 'need') need.cancelled = true;
      log(s, `🏯 ป้อมตันฉาง: ${who(me)} ไม่ทิ้งการ์ด การโจมตีไม่มีผล`);
      return;
    }
    case 'trident':
      if (opt && opt !== 'no') choice(s, 'tridentPay', me.id, { tgt: opt });
      return;
    case 'tridentPay':
      if (cards.length) {
        discardFrom(s, me, cards[0].id);
        me.turnUsed.push('trident');
        const t = getPlayer(s, d.tgt);
        if (t.alive) launchStrike(s, me, t, [], { quota: false, note: 'ทวนสามแฉก' });
      }
      return;
    case 'captureTake': {
      const t = getPlayer(s, d.tgt);
      let c: Card | undefined;
      if (opt === 'hand' && t.hand.length) c = t.hand.splice(randInt(s, t.hand.length), 1)[0];
      else if (opt?.startsWith('eq:')) {
        const slot = opt.slice(3) as keyof typeof t.equip;
        c = t.equip[slot];
        delete t.equip[slot];
      }
      if (!c) return;
      me.hand.push(c);
      fx(s, { kind: 'steal', from: t.id, to: me.id, label: 'เจ็ดจับเจ็ดปล่อย' });
      log(s, `⚖️ ${who(me)} เอาการ์ด${opt === 'hand' ? 'จากมือ' : ` ${cardLabel(c)}`} ของ ${who(t)} (เจ็ดจับเจ็ดปล่อย)`);
      return;
    }
    case 'surrender':
      if (opt === 'yes') {
        const to = getPlayer(s, d.src);
        me.gameUsed.push('surrender');
        const n = me.hand.length;
        if (to.alive) to.hand.push(...me.hand.splice(0));
        me.hp = 1;
        fx(s, { kind: 'heal', to: me.id, label: '1' });
        log(s, `🏳️ ${who(me)} ยอมสวามิภักดิ์: มอบการ์ด ${n} ใบให้ ${who(to)} พลังชีวิตกลับมาเป็น 1 หน่วย`);
      }
      return;
    case 'phoenixFall': {
      const dying = s.stack[s.stack.length - 1];
      if (opt && opt !== 'no' && dying?.t === 'dying') dying.phoenixTo = opt;
      return;
    }
    case 'greatAxe':
      stripApply(s, getPlayer(s, d.tgt), opt, '🪓', `${who(me)} ขวานใหญ่: `);
      return;
    case 'survive': {
      if (!cards.length) return;
      discardFrom(s, me, cards[0].id);
      me.roundUsed.push('survive');
      let idx = -1;
      for (let i = s.stack.length - 1; i >= 0; i--) {
        const t = s.stack[i];
        if (t.t === 'effect' && !t.cancelled && t.eff.tgt === me.id && t.eff.kind === d.kind && t.eff.src === d.src) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return;
      const eff = s.stack[idx];
      if (eff.t === 'effect') eff.cancelled = true;
      const w = s.stack[idx + 1];
      if (w?.t === 'window' && w.eff.kind === d.kind && w.eff.tgt === me.id) s.stack.splice(idx + 1, 1);
      log(s, `🏃 ${who(me)} รู้จักเอาตัวรอด: ทิ้ง ${cardLabel(cards[0])} ไม่ได้รับผลจาก${CARD_DEFS[d.kind as CardKind].name}`);
      return;
    }
    case 'changeMaster':
      if (opt && opt !== 'no') choice(s, 'changeMasterPay', me.id, { card: d.card, to: opt });
      return;
    case 'changeMasterPay': {
      if (!cards.length) return;
      const i = me.delayed.findIndex((c) => c.id === d.card);
      const to = getPlayer(s, d.to);
      if (i < 0 || !to.alive) return;
      discardFrom(s, me, cards[0].id);
      me.turnUsed.push('changeMaster');
      const [card] = me.delayed.splice(i, 1);
      to.delayed.push(card);
      fx(s, { kind: 'move', from: me.id, to: to.id, label: CARD_DEFS[card.def].name, tactic: kindOf(card) });
      log(s, `🔀 ${who(me)} รู้จักเปลี่ยนนาย: ย้าย${CARD_DEFS[card.def].name}ไปหน้า ${who(to)}`);
      return;
    }
    case 'kuaiPlan':
      if (!targetsFor(tableFor(s), me.id, 'sabotage').includes(opt!)) throw new GameError('เลือกเป้าหมายนี้ไม่ได้');
      useTactic(s, me, 'sabotage', getPlayer(s, opt!), null);
      return;
    case 'chainSecond': {
      const a = getPlayer(s, d.a);
      const b = getPlayer(s, opt!);
      me.chain = [a.id, b.id];
      log(s, `⛓️ ${who(me)} แผนห่วงโซ่: ล่ามโซ่ ${who(a)} กับ ${who(b)} ไว้จนถึงเทิร์นหน้าของเขา`);
      return;
    }
    case 'ratCaseTake': {
      const t = getPlayer(s, d.tgt);
      s.reveal = null;
      if (cards.length) {
        discardFrom(s, t, cards[0].id);
        log(s, `🐀 ${who(me)} สืบคดีขี้หนู: ${who(t)} ต้องทิ้ง ${cardLabel(cards[0])}`);
        lostHandCard(s, t);
      } else {
        log(s, `🐀 ${who(me)} สืบคดีขี้หนู: ${who(t)} ไม่มีการ์ดกลยุทธ์`);
        if (me.hand.length) choice(s, 'forceDiscard', me.id, { count: 1, why: 'สืบคดีขี้หนู' });
      }
      return;
    }
    case 'inciteStrike': {
      if (opt && opt !== 'no') {
        const t = getPlayer(s, opt);
        if (opt === d.jx || !targetsFor(tableFor(s), me.id, 'strike').includes(opt)) throw new GameError('เลือกเป้าหมายนี้ไม่ได้');
        const c = usable(me).find((x) => x.id === d.card) ?? usable(me).find((x) => kindOf(x) === 'strike');
        if (!c) throw new GameError('ไม่มีการ์ดโจมตี');
        discardFrom(s, me, c.id);
        launchStrike(s, me, t, [c], { quota: false, note: 'ยุให้บุกเมือง' });
        return;
      }
      log(s, `${who(me)} ไม่โจมตี — เสียพลังชีวิต 1 หน่วย (ยุให้บุกเมือง)`);
      s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
      return;
    }
    case 'seeHand':
      s.reveal = null;
      return;
    case 'exposePick':
      s.reveal = null;
      choice(s, 'exposeTo', me.id, { a: d.a, card: cards[0].id });
      return;
    case 'exposeTo': {
      const a = getPlayer(s, d.a);
      const b = getPlayer(s, opt!);
      giveCard(a, b, d.card);
      fx(s, { kind: 'steal', from: a.id, to: b.id, label: 'เปิดโปงอัวเชา' });
      log(s, `🔦 ${who(me)} เปิดโปงอัวเชา: การ์ด 1 ใบของ ${who(a)} ไปอยู่กับ ${who(b)}`);
      lostHandCard(s, a);
      drawLog(s, me, 1, 'เปิดโปงอัวเชา:');
      return;
    }
    case 'gatherTalent':
      if (cards.length) {
        const i = s.discard.findIndex((c) => c.id === cards[0].id);
        if (i >= 0) me.hand.push(s.discard.splice(i, 1)[0]);
        log(s, `👑 ${who(me)} รวบรวมคนเก่ง: เก็บ ${cardLabel(cards[0])}`);
      }
      return;
  }
  throw new Error(`unknown choice ${task.key}`);
}

/** The cards a 'cards' prompt may choose from. */
export function zoneCards(s: GameState, me: Player, prompt: Prompt): Card[] {
  switch (prompt.zone) {
    case 'hand':
      return me.hand;
    case 'usable':
      return usable(me);
    case 'equipAll':
      return [...usable(me), ...equipCards(me)];
    case 'equipped':
      return equipCards(me);
    case 'plans':
      return me.plans;
    case 'reveal':
      return s.reveal?.player === me.id ? s.reveal.cards : [];
    case 'list':
      return prompt.list ?? [];
    default:
      return me.hand;
  }
}

function checkCards(s: GameState, me: Player, prompt: Prompt, ids: number[]): Card[] {
  const need = prompt.count ?? 0;
  if (ids.length === 0 && prompt.optional) return [];
  if (new Set(ids).size !== ids.length || ids.length !== need) throw new GameError(`ต้องเลือก ${need} ใบ`);
  const pool = zoneCards(s, me, prompt);
  return ids.map((id) => {
    const c = pool.find((x) => x.id === id);
    if (!c) throw new GameError('เลือกการ์ดใบนี้ไม่ได้');
    if (prompt.filter && !matchFilter(c, prompt.filter)) throw new GameError('การ์ดไม่ตรงกับที่ต้องใช้');
    return c;
  });
}

// ---------------------------------------------------------------- actions

export function applyAction(prev: GameState, actorId: string, action: Action): GameState {
  if (prev.phase === 'over') throw new GameError('เกมจบแล้ว');
  const s: GameState = structuredClone(prev);
  if (s.phase === 'pick' && s.picks) {
    if (action.type !== 'pick') throw new GameError('ต้องเลือกขุนพลก่อน');
    const picker = s.players.find((p) => p.id === actorId);
    if (!picker) throw new GameError('ไม่พบผู้เล่น');
    pickGeneral(s, picker, action.general);
    run(s);
    s.seq++;
    return s;
  }
  if (s.prompt?.group?.includes(actorId)) {
    if (action.type !== 'respond') throw new GameError('ต้องตอบคำถามก่อน');
    if (action.ask !== undefined && action.ask !== s.prompt.ask) throw new GameError('คำถามนี้ผ่านไปแล้ว');
    respond(s, getPlayer(s, actorId), action.cardIds);
    run(s);
    s.seq++;
    return s;
  }
  if (s.phase === 'role') {
    if (action.type !== 'drawRole') throw new GameError('ต้องหยิบการ์ดบทบาทก่อน');
    drawRole(s, getPlayer(s, actorId), action.index);
    run(s);
    s.seq++;
    return s;
  }
  if (currentActor(s) !== actorId) throw new GameError('ยังไม่ถึงตาของคุณ');
  const me = getPlayer(s, actorId);

  if (s.prompt) {
    if (action.type === 'respond') respond(s, me, action.cardIds);
    else if (action.type === 'choose') chooseOption(s, me, action.id);
    else throw new GameError('ต้องตอบสนองก่อน');
  } else if (s.stack.length > 0) {
    throw new GameError('รอสักครู่');
  } else if (action.type === 'endPlay') {
    log(s, `${who(me)} จบช่วงเล่นการ์ด`);
    s.stack.push({ t: 'turnEnd', stage: 0 });
  } else if (action.type === 'play') {
    play(s, me, action.cardId, action.target);
  } else if (action.type === 'skill') {
    useSkill(s, me, action.key, action.cardIds ?? [], action.target);
  } else {
    throw new GameError('คำสั่งไม่ถูกต้อง');
  }
  run(s);
  s.seq++;
  return s;
}

function chooseOption(s: GameState, me: Player, id: string) {
  const prompt = s.prompt!;
  if (prompt.kind !== 'choose') throw new GameError('ต้องเลือกการ์ด');
  if (!prompt.options?.some((o) => o.id === id)) throw new GameError('ตัวเลือกไม่ถูกต้อง');
  const task = s.stack[s.stack.length - 1];
  if (task.t !== 'choice') throw new Error('choose without choice task');
  s.prompt = null;
  pop(s);
  resolveChoice(s, task, me, { id }, []);
}

function respond(s: GameState, me: Player, cardIds: number[]) {
  const prompt = s.prompt!;
  const task = s.stack[s.stack.length - 1];

  if (prompt.kind === 'choose') throw new GameError('ต้องเลือกตัวเลือก');
  if (prompt.kind === 'discard' || prompt.kind === 'cards') {
    if (task.t !== 'choice') throw new Error('cards prompt without choice task');
    const cards = checkCards(s, me, prompt, cardIds);
    s.prompt = null;
    pop(s);
    resolveChoice(s, task, me, { cardIds }, cards);
    return;
  }

  // guard / strike / elixir / nullify: one card (or Zhang Fei's two)
  const alt = prompt.alt && cardIds.length === prompt.alt.count;
  let cards: Card[] = [];
  if (alt) {
    cards = cardIds.map((id) => {
      const c = usable(me).find((x) => x.id === id);
      if (!c) throw new GameError('ไม่มีการ์ดใบนี้');
      return c;
    });
    if (new Set(cardIds).size !== cardIds.length) throw new GameError('เลือกการ์ดซ้ำ');
  } else {
    if (cardIds.length > 1) throw new GameError('เลือกได้ 1 ใบ');
    if (cardIds.length === 1) {
      const c = usable(me).find((x) => x.id === cardIds[0]);
      if (!c || !answersPrompt(me, prompt.kind, c, prompt.about, prompt.guardAlso)) throw new GameError('การ์ดไม่ตรงกับที่ต้องใช้');
      cards = [c];
    }
  }
  s.prompt = null;
  const card = cards[0];

  if (prompt.kind === 'nullify' && task.t === 'window') {
    if (card) {
      discardFrom(s, me, card.id);
      task.cancelled = !task.cancelled;
      task.skip = me.id;
      fx(s, { kind: 'nullify', to: me.id, label: CARD_DEFS.nullify.name });
      task.waiting = undefined; // a new round: everyone (but this player) is asked again
      log(s, `🚫 ${who(me)} ใช้ยับยั้ง${task.cancelled ? '' : ' (ยกเลิกการยับยั้ง)'} — ${task.label}`);
      afterTacticUsed(s, me, 'nullify');
    } else {
      task.waiting = (task.waiting ?? []).filter((id) => id !== me.id);
    }
    return;
  }

  if (task.t === 'aoeAsk') {
    // only noted for now: the card is played when this player's turn in the volley/barbarian comes
    task.answers[me.id] = card ? [card.id] : [];
    task.waiting = (task.waiting ?? []).filter((id) => id !== me.id);
    return;
  }

  if (prompt.kind === 'elixir' && task.t === 'dying') {
    if (card) {
      discardFrom(s, me, card.id);
      const dying = getPlayer(s, task.who);
      if (kindOf(card) === 'poison' && dying.id === me.id) {
        dying.hp = 1;
        fx(s, { kind: 'heal', to: dying.id, label: '1' });
        log(s, `☠ ${who(me)} ใช้ยาพิษฝืนลมหายใจ พลังชีวิตกลับมาเป็น 1 หน่วย`);
        return;
      }
      dying.hp += 1;
      fx(s, { kind: 'heal', from: me.id, to: dying.id, label: '+1' });
      if (dying.role === 'ruler' && me.id !== dying.id) s.heat[me.id] -= 2;
      const how = kindOf(card) === 'elixir' ? 'ยาวิเศษ' : `ตำรับห้าสัตว์ (${CARD_DEFS[card.def].name} ${SUIT_SYMBOL[card.suit]})`;
      log(s, `🍑 ${who(me)} ใช้${how}ช่วย ${who(dying)} (พลังชีวิต ${dying.hp} หน่วย)`);
      if (me.id !== dying.id) {
        if (kindOf(card) === 'elixir' && (hasSkill(me, 'enemyFriend') || hasSkill(dying, 'enemyFriend'))) {
          draw(s, me, 1);
          draw(s, dying, 1);
          log(s, `🤝 มิตรในศัตรู: ${who(me)} กับ ${who(dying)} จั่วคนละ 1 ใบ`);
        }
        if (hasSkill(me, 'protectADou') && dying.hp > 0) drawLog(s, me, 2, `ปกป้องอาเต๊า (ช่วย ${who(dying)} รอด):`);
        if (hasSkill(dying, 'jiangdongTiger') && kingdomOf(me) === 'wu') drawLog(s, me, 1, 'พยัคฆ์กังตั๋ง:');
      }
    } else {
      task.idx++;
    }
    return;
  }

  if (task.t === 'need') {
    const helper = me.id !== task.who;
    if (cards.length) {
      for (const c of cards) discardFrom(s, me, c.id);
      if (alt) {
        me.roundUsed.push('thickSkin');
        log(s, `🛡 ${who(me)} หนังหนาใจเด็ด: ทิ้ง 2 ใบแทนตั้งรับ`);
      } else if (prompt.guardAlso === 'red' && kindOf(card) !== 'guard') {
        me.roundUsed.push('willowBridge');
        log(s, `🌉 ${who(me)} สะพานต้นหลิว: ใช้ ${cardLabel(card)} แทนตั้งรับ`);
      } else if (prompt.guardAlso === 'club' && kindOf(card) !== 'guard') {
        log(s, `🌊 ${who(me)} ระบำริมน้ำ: ใช้ ${cardLabel(card)} แทนตั้งรับ`);
      } else {
        log(s, `${who(me)} ใช้${CARD_DEFS[card.def].name}${helper ? ` แทน ${who(getPlayer(s, task.who))} (ทัพเรือคุ้มกัน)` : ''}`);
      }
      // a guard card did the blocking, not the armor: no armor badge (it only shows when the armor itself works)
      fx(s, { kind: 'guard', to: task.who, from: helper ? me.id : undefined });
      task.used = [...(task.used ?? []), ...cards.filter((c) => kindOf(c) === 'guard').map((c) => c.id)];
      task.left = (task.left ?? 1) - 1;
      if (task.left <= 0) task.blocked = true;
    } else if (helper) {
      task.helperIdx = (task.helperIdx ?? 0) + 1;
    } else {
      failNeed(s, task);
    }
    return;
  }

  if (task.t === 'duel') {
    if (card) {
      discardFrom(s, me, card.id);
      log(s, `${who(me)} ทิ้งการ์ดโจมตีสู้ต่อ`);
      // ฮัวหยง has to throw two strikes each time before the other side answers
      if (hasSkill(me, 'sishuiGeneral') && (task.paid ?? 0) < 1) {
        task.paid = 1;
        return;
      }
      task.paid = 0;
      task.turnOf = task.turnOf === task.src ? task.tgt : task.src;
    } else {
      pop(s);
      const other = me.id === task.src ? task.tgt : task.src;
      log(s, `${who(me)} ยอมแพ้การประลอง`);
      s.stack.push({ t: 'damage', src: other, tgt: me.id, n: 1, via: 'tactic', duel: true });
    }
    return;
  }
  throw new Error('prompt without matching task');
}

function findUsable(me: Player, cardId: number): Card {
  const c = usable(me).find((x) => x.id === cardId);
  if (!c) throw new GameError('ไม่มีการ์ดใบนี้ในมือ');
  return c;
}

function play(s: GameState, me: Player, cardId: number, targetId?: string) {
  const card = findUsable(me, cardId);
  const def = CARD_DEFS[card.def];
  const reason = cannotPlayReason(me, card);
  if (reason) throw new GameError(reason);

  let target: Player | undefined;
  // an elixir with no target heals whoever played it
  if (def.kind === 'elixir' && !targetId) targetId = me.id;
  if (def.needsTarget) {
    if (!targetId) throw new GameError('ต้องเลือกเป้าหมาย');
    if (!validTargets(tableFor(s), me.id, card).includes(targetId))
      throw new GameError(def.kind === 'elixir' ? (targetId === me.id ? 'พลังชีวิตเต็มอยู่แล้ว' : 'ผู้เล่นคนนี้พลังชีวิตเต็มอยู่แล้ว') : 'เลือกเป้าหมายนี้ไม่ได้');
    target = getPlayer(s, targetId);
  }

  removeCard(me, card.id);

  if (def.slot) {
    // one weapon, one armor and one horse at a time: a new one replaces the old
    const slots: EquipSlot[] = def.slot === 'horsePlus' || def.slot === 'horseMinus' ? ['horsePlus', 'horseMinus'] : [def.slot];
    const replaced: string[] = [];
    for (const sl of slots) {
      const old = me.equip[sl];
      if (!old) continue;
      s.discard.push(old);
      delete me.equip[sl];
      replaced.push(CARD_DEFS[old.def].name);
    }
    me.equip[def.slot] = card;
    fx(s, { kind: 'gear', to: me.id, gear: card.def, label: `สวม ${def.name}`, good: true });
    log(s, `${who(me)} สวมใส่ ${def.name}${replaced.length ? ` (แทน ${replaced.join(', ')} ที่ถูกทิ้งไป)` : ''}`);
    return;
  }

  if (isTacticKind(def.kind)) {
    useTactic(s, me, def.kind, target, card);
    return;
  }

  s.discard.push(card);
  switch (def.kind) {
    case 'strike':
      s.stack.push({ t: 'strikeEnd', who: me.id });
      launchStrike(s, me, target!, [card], { quota: true });
      return;
    case 'elixir': {
      const to = target ?? me;
      heal(s, to, 1);
      log(s, to === me ? `🍑 ${who(me)} ใช้ยาวิเศษ ฟื้นพลังชีวิต (→ ${me.hp})` : `🍑 ${who(me)} ใช้ยาวิเศษรักษา ${who(to)} ฟื้นพลังชีวิต (→ ${to.hp})`);
      if (to !== me && (hasSkill(me, 'enemyFriend') || hasSkill(to, 'enemyFriend'))) {
        draw(s, me, 1);
        draw(s, to, 1);
        log(s, `🤝 มิตรในศัตรู: ${who(me)} กับ ${who(to)} จั่วคนละ 1 ใบ`);
      }
      return;
    }
    case 'poison':
      me.poisoned = true;
      me.poisonUsed = true;
      fx(s, { kind: 'tactic', from: me.id, to: me.id, label: 'ยาพิษ', tactic: 'poison' });
      log(s, `🧪 ${who(me)} ชโลมอาวุธด้วยยาพิษ การโจมตีครั้งถัดไป +1 ดาเมจ`);
      return;
    default:
      throw new GameError('ใช้การ์ดนี้ตอนนี้ไม่ได้');
  }
}

function useSkill(s: GameState, me: Player, key: string, cardIds: number[], targetId?: string) {
  const spec = skillSpec(key);
  if (!spec || !activeSkills(me).some((x) => x.key === key)) throw new GameError('ใช้สกิลนี้ตอนนี้ไม่ได้');
  if (new Set(cardIds).size !== cardIds.length || cardIds.length !== spec.count) throw new GameError(`ต้องเลือกการ์ด ${spec.count} ใบ`);
  const pool = spec.zone === 'equipAll' ? [...usable(me), ...equipCards(me)] : usable(me);
  const cards = cardIds.map((id) => {
    const c = pool.find((x) => x.id === id);
    if (!c) throw new GameError('ไม่มีการ์ดใบนี้');
    if (!matchFilter(c, spec.filter)) throw new GameError('การ์ดไม่ตรงกับสกิล');
    return c;
  });
  let target: Player | undefined;
  if (spec.target) {
    if (!targetId || !skillTargets(tableFor(s), me.id, spec).includes(targetId)) throw new GameError('เลือกเป้าหมายนี้ไม่ได้');
    target = getPlayer(s, targetId);
  }
  const sname = skillName(me, key as SkillKey);
  switch (key) {
    case 'drill':
    case 'hefei': {
      if (key === 'drill') me.turnUsed.push('drill');
      for (const c of cards) discardFrom(s, me, c.id);
      s.stack.push({ t: 'strikeEnd', who: me.id });
      launchStrike(s, me, target!, cards, { quota: true, note: sname });
      return;
    }
    case 'redCliff':
    case 'raid100': {
      me.turnUsed.push(key);
      const c = removeCard(me, cards[0].id);
      log(s, `${who(me)} ใช้สกิล ${sname}`);
      useTactic(s, me, key === 'redCliff' ? 'sabotage' : 'raid', target, null);
      s.discard.push(c);
      return;
    }
    case 'fiveBeasts': {
      discardFrom(s, me, cards[0].id);
      heal(s, me, 1);
      log(s, `🌿 ${who(me)} ตำรับห้าสัตว์: ใช้ ${cardLabel(cards[0])} เป็นยาวิเศษ (→ ${me.hp})`);
      return;
    }
    case 'invest': {
      me.turnUsed.push('invest');
      giveCard(me, target!, cards[0].id);
      me.invest = target!.id;
      friendlyHeat(s, me, target!);
      log(s, `💰 ${who(me)} ลงทุนคน: มอบการ์ด 1 ใบให้ ${who(target!)}`);
      return;
    }
    case 'gift': {
      me.turnUsed.push('gift');
      giveCard(me, target!, cards[0].id);
      me.noStrikeFemale = true;
      friendlyHeat(s, me, target!);
      drawLog(s, me, 2, `ของกำนัลแด่นารี: มอบการ์ดให้ ${who(target!)} แล้ว`);
      return;
    }
    case 'conscript': {
      me.turnUsed.push('conscript');
      discardFrom(s, me, cards[0].id);
      drawLog(s, me, 2, `เกณฑ์ทหาร: ทิ้ง ${CARD_DEFS[cards[0].def].name} แล้ว`);
      return;
    }
    case 'palaceSpy': {
      me.turnUsed.push('palaceSpy');
      adjustHeat(s, me, target!);
      s.reveal = { player: me.id, cards: [...target!.hand] };
      log(s, `🕵️ ${who(me)} สายลับในวัง: ดูการ์ดในมือของ ${who(target!)}`);
      choice(s, 'spyTake', me.id, { tgt: target!.id });
      return;
    }
    case 'bloodSweep': {
      if (me.hp < 2) throw new GameError('ต้องมีพลังชีวิตอย่างน้อย 2 หน่วย');
      me.turnUsed.push('bloodSweep');
      log(s, `🩸 ${who(me)} กวาดล้างโลหิต! เสียพลังชีวิต 1 หน่วย แล้วโจมตีทุกคน`);
      const n = s.players.length;
      const hit: Player[] = [];
      for (let i = 1; i < n; i++) {
        const p = s.players[(me.seat + i) % n];
        if (p.alive) hit.push(p);
      }
      for (const p of hit) fx(s, { kind: 'strike', from: me.id, to: p.id });
      for (const p of [...hit].reverse()) {
        s.stack.push({ t: 'need', who: p.id, need: 'guard', src: me.id, dmg: 1, via: 'tactic', armorChecked: false, reason: `กวาดล้างโลหิตของ ${who(me)}! ทิ้งการ์ดตั้งรับ ไม่งั้นเสียพลังชีวิต 1 หน่วย` });
      }
      // the price is paid first
      s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
      return;
    }
    case 'spadeHeal': {
      me.turnUsed.push('spadeHeal');
      for (const c of cards) discardFrom(s, me, c.id);
      heal(s, me, 1);
      log(s, `♠ ${who(me)} ราชันไม่สิ้นชีพ: ทิ้ง ${cards.map(cardLabel).join(', ')} ฟื้นพลังชีวิต 1 หน่วย (→ ${me.hp})`);
      return;
    }
    case 'stripArmor': {
      const c = cards[0];
      const worn = equipCards(me).some((x) => x.id === c.id);
      if (worn && me.equip.armor?.id !== c.id) throw new GameError('ทิ้งได้เฉพาะเกราะที่สวมอยู่ หรือการ์ดอุปกรณ์ในมือ');
      me.turnUsed.push('stripArmor');
      discardFrom(s, me, c.id);
      me.bonusDmg = (me.bonusDmg ?? 0) + 1;
      log(s, `💪 ${who(me)} ${sname}: ทิ้ง ${cardLabel(c)} การโจมตีครั้งถัดไป +1 ดาเมจ`);
      return;
    }
    case 'tigerWolf': {
      me.turnUsed.push('tigerWolf');
      choice(s, 'tigerWolfB', me.id, { a: target!.id });
      return;
    }
    case 'ziwuValley': {
      me.turnUsed.push('ziwuValley');
      me.bonusDmg = (me.bonusDmg ?? 0) + 1;
      me.freeReach = true;
      log(s, `🗻 ${who(me)} ${sname}: เสียพลังชีวิต 1 หน่วย การโจมตีครั้งถัดไปไม่สนระยะ +1 ดาเมจ`);
      s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
      return;
    }
    case 'flyingKnives': {
      me.turnUsed.push('flyingKnives');
      for (const c of cards) discardFrom(s, me, c.id);
      s.stack.push({ t: 'strikeEnd', who: me.id });
      launchStrike(s, me, target!, cards, { quota: true, note: sname });
      return;
    }
    case 'bitterFlesh': {
      me.turnUsed.push('bitterFlesh');
      log(s, `🩸 ${who(me)} ${sname}: เสียพลังชีวิต 1 หน่วย แล้วขอการ์ดจาก ${who(target!)}`);
      draw(s, me, 1);
      choice(s, 'giveTo', target!.id, { to: me.id, why: sname });
      // the price is paid first
      s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
      return;
    }
    case 'teaComfort': {
      me.turnUsed.push('teaComfort');
      giveCard(me, target!, cards[0].id);
      friendlyHeat(s, me, target!);
      if (target!.hp < target!.maxHp) {
        heal(s, target!, 1);
        log(s, `🍵 ${who(me)} ${sname}: มอบ ${cardLabel(cards[0])} ให้ ${who(target!)} ฟื้นพลังชีวิต 1 หน่วย`);
      } else drawLog(s, target!, 1, `ได้รับชาจาก ${who(me)} (พลังชีวิตเต็ม)`);
      return;
    }
    case 'taiping': {
      me.turnUsed.push('taiping');
      discardFrom(s, me, cards[0].id);
      adjustHeat(s, me, target!);
      log(s, `☯ ${who(me)} ${sname}: ทิ้ง ${cardLabel(cards[0])} เรียกสายฟ้าใส่ ${who(target!)}`);
      s.stack.push({ t: 'judge', who: me.id, kind: 'taiping', card: null, asked: false, about: target!.id });
      return;
    }
    case 'transform': {
      me.turnUsed.push('transform');
      for (const c of cards) discardFrom(s, me, c.id);
      log(s, `🪄 ${who(me)} ${sname}: ทิ้ง ${cards.map(cardLabel).join(', ')}`);
      choice(s, 'transform', me.id);
      return;
    }
    case 'breakSiege':
    case 'joinAlliance':
    case 'shentingDuel':
    case 'inheritedZither': {
      me.turnUsed.push(key);
      const c = removeCard(me, cards[0].id);
      log(s, `${who(me)} ใช้สกิล ${sname} (${cardLabel(c)})`);
      const as: Record<string, CardKind> = { breakSiege: 'raid', joinAlliance: 'alliance', shentingDuel: 'duel', inheritedZither: 'sabotage' };
      useTactic(s, me, as[key], target, null);
      s.discard.push(c);
      return;
    }
    case 'yinping': {
      const horse = !!(me.equip.horsePlus || me.equip.horseMinus);
      if (!horse && usable(me).filter((c) => c.suit === 'club').length < 2) throw new GameError('ต้องมีม้าที่สวมอยู่ หรือการ์ด ♣ 2 ใบ');
      choice(s, 'yinping', me.id);
      return;
    }
    case 'sevenSteps': {
      me.turnUsed.push('sevenSteps');
      discardFrom(s, me, cards[0].id);
      adjustHeat(s, me, target!);
      choice(s, 'sevenStepsType', me.id, { tgt: target!.id });
      return;
    }
    case 'careForHeir': {
      me.turnUsed.push('careForHeir');
      for (const c of cards) giveCard(me, target!, c.id);
      friendlyHeat(s, me, target!);
      heal(s, me, 1);
      log(s, `👶 ${who(me)} ${sname}: มอบการ์ด 2 ใบให้ ${who(target!)} แล้วฟื้นพลังชีวิต 1 หน่วย (→ ${me.hp})`);
      return;
    }
    case 'relyGrace': {
      me.turnUsed.push('relyGrace');
      log(s, `🙏 ${who(me)} ${sname}: ขอการ์ดจาก ${who(target!)}`);
      choice(s, 'relyGraceGive', target!.id, { to: me.id });
      return;
    }
    case 'mianzhu': {
      if (me.hp < 2) throw new GameError('ต้องมีพลังชีวิตอย่างน้อย 2 หน่วย');
      me.gameUsed.push('mianzhu');
      const lost = me.hp - 1;
      log(s, `🔥 ${who(me)} ${sname}! เสียพลังชีวิต ${lost} หน่วย แล้วโจมตี ${who(target!)} (${lost} ดาเมจ)`);
      launchStrike(s, me, target!, [], { quota: false, note: sname, base: lost });
      // the price is paid first
      s.stack.push({ t: 'damage', src: null, tgt: me.id, n: lost, via: 'loss' });
      return;
    }
    case 'coffin': {
      me.gameUsed.push('coffin');
      me.turnUsed.push('coffinOn');
      log(s, `⚰️ ${who(me)} ${sname}! เทิร์นนี้การโจมตีทุกครั้ง +1 ดาเมจ (ถ้าไม่ได้สังหารใคร จะเสียพลังชีวิต 1 หน่วย)`);
      fx(s, { kind: 'tactic', from: me.id, to: me.id, label: sname });
      return;
    }
    case 'eighteenSongs': {
      me.turnUsed.push('eighteenSongs');
      const c = discardFrom(s, me, cards[0].id);
      if (target!.id !== me.id) friendlyHeat(s, me, target!);
      if (c.suit === 'heart' && target!.hp < target!.maxHp) {
        heal(s, target!, 1);
        log(s, `🎵 ${who(me)} ${sname}: ทิ้ง ${cardLabel(c)} ${who(target!)} ฟื้นพลังชีวิต 1 หน่วย`);
      } else drawLog(s, target!, 1, `ฟังเพลงพิณของ ${who(me)} (${cardLabel(c)}):`);
      return;
    }
    case 'inventor': {
      let gear: Card | undefined;
      for (let i = s.discard.length - 1; i >= 0; i--) {
        if (CARD_DEFS[s.discard[i].def].slot) {
          gear = s.discard[i];
          break;
        }
      }
      if (!gear) throw new GameError('ไม่มีการ์ดอุปกรณ์ในกองทิ้ง');
      me.turnUsed.push('inventor');
      discardFrom(s, me, cards[0].id);
      s.discard.splice(s.discard.indexOf(gear), 1);
      me.hand.push(gear);
      log(s, `🔧 ${who(me)} ${sname}: ทิ้ง ${cardLabel(cards[0])} เก็บ ${cardLabel(gear)} จากกองทิ้ง`);
      return;
    }
    case 'twinPlans': {
      const red = isRed(cards[0]);
      if (isRed(cards[1]) !== red) throw new GameError('ต้องเป็นการ์ดสีเดียวกัน 2 ใบ');
      if (!red && !targetsFor(tableFor(s), me.id, 'sabotage').length) throw new GameError('ไม่มีเป้าหมายให้เผาเสบียง');
      me.turnUsed.push('twinPlans');
      for (const c of cards) discardFrom(s, me, c.id);
      log(s, `🎭 ${who(me)} ${sname}: ทิ้ง ${cards.map(cardLabel).join(', ')}`);
      if (red) useTactic(s, me, 'supply', undefined, null);
      else choice(s, 'kuaiPlan', me.id);
      return;
    }
    case 'chainPlan': {
      me.turnUsed.push('chainPlan');
      discardFrom(s, me, cards[0].id);
      choice(s, 'chainSecond', me.id, { a: target!.id });
      return;
    }
    case 'lureZither': {
      me.turnUsed.push('lureZither');
      discardFrom(s, me, cards[0].id);
      choice(s, 'tigerWolfB', me.id, { a: target!.id, lure: true });
      return;
    }
    case 'innerMinister': {
      me.turnUsed.push('innerMinister');
      discardFrom(s, me, cards[0].id);
      if (target!.id !== me.id) friendlyHeat(s, me, target!);
      drawLog(s, target!, 2, `ขุนนางฝ่ายใน (จาก ${who(me)}):`);
      choice(s, 'forceDiscard', target!.id, { count: 1, why: 'ขุนนางฝ่ายใน' });
      return;
    }
    case 'ratCase': {
      me.turnUsed.push('ratCase');
      adjustHeat(s, me, target!);
      log(s, `🐀 ${who(me)} ${sname}: ดูการ์ดในมือของ ${who(target!)}`);
      choice(s, 'ratCaseTake', me.id, { tgt: target!.id });
      return;
    }
    case 'incite': {
      me.turnUsed.push('incite');
      giveCard(me, target!, cards[0].id);
      log(s, `🗡 ${who(me)} ${sname}: มอบการ์ดโจมตีให้ ${who(target!)} — ต้องโจมตีใครสักคนทันที`);
      choice(s, 'inciteStrike', target!.id, { jx: me.id, card: cards[0].id });
      return;
    }
    case 'wanchengNight': {
      me.gameUsed.push('wanchengNight');
      target!.noPlayNext = true;
      adjustHeat(s, me, target!);
      log(s, `🌙 ${who(me)} ${sname}: เทิร์นถัดไปของ ${who(target!)} ข้ามช่วงเล่นการ์ด`);
      return;
    }
    case 'remonstrate': {
      me.turnUsed.push('remonstrate');
      draw(s, me, 1);
      draw(s, target!, 1);
      log(s, `📜 ${who(me)} ${sname}: ${who(me)} กับ ${who(target!)} จั่วคนละ 1 ใบ แล้วดูการ์ดในมือของกันและกัน`);
      // the top one is shown first: Tian Feng sees, then the other player
      s.stack.push({ t: 'choice', key: 'seeHand', who: target!.id, data: { of: me.id } });
      choice(s, 'seeHand', me.id, { of: target!.id });
      return;
    }
    case 'holyWater': {
      me.turnUsed.push('holyWater');
      discardFrom(s, me, cards[0].id);
      heal(s, target!, 1);
      if (target!.id !== me.id) friendlyHeat(s, me, target!);
      log(s, `💧 ${who(me)} ${sname}: ${who(target!)} ฟื้นพลังชีวิต 1 หน่วย (→ ${target!.hp})`);
      return;
    }
    case 'exposeWuchao': {
      if (!s.players.some((x) => x.alive && x.id !== me.id && x.id !== target!.id)) throw new GameError('ไม่มีผู้เล่นให้มอบการ์ด');
      me.turnUsed.push('exposeWuchao');
      log(s, `🔦 ${who(me)} ${sname}: ดูการ์ดในมือของ ${who(target!)}`);
      choice(s, 'exposePick', me.id, { a: target!.id });
      return;
    }
    case 'teachStudent': {
      me.turnUsed.push('teachStudent');
      giveCard(me, target!, cards[0].id);
      friendlyHeat(s, me, target!);
      draw(s, me, 1);
      draw(s, target!, 1);
      log(s, `📚 ${who(me)} ${sname}: มอบการ์ดให้ ${who(target!)} แล้วจั่วคนละ 1 ใบ`);
      return;
    }
    case 'burnCamps': {
      me.gameUsed.push('burnCamps');
      log(s, `🔥 ${who(me)} เผาค่ายเจ็ดร้อยลี้!`);
      const n = s.players.length;
      const victims: Player[] = [];
      for (let i = 1; i < n; i++) {
        const p = s.players[(me.seat + i) % n];
        if (p.alive && equipCards(p).length > 0) victims.push(p);
      }
      for (const v of victims.reverse()) {
        adjustHeat(s, me, v);
        choice(s, 'burnPick', v.id);
      }
      return;
    }
  }
  throw new GameError('ใช้สกิลนี้ตอนนี้ไม่ได้');
}

/** Useful for UIs: the public facts of every seat in rule form. */
export { tableFor as seatsOf };

/** The question for a need, with "card 1 of 2" when more than one answer is needed. */
function needReason(task: Extract<Task, { t: 'need' }>, left: number) {
  const total = task.total ?? left;
  if (total <= 1) return task.reason;
  const n = total - left + 1;
  return `${task.reason} — ใบที่ ${n}/${total}${n > 1 ? ` (ใช้ไปแล้ว ${n - 1} ใบ ต้องใช้อีก ${left} ใบ ไม่งั้นยังโดน)` : ''}`;
}

/** What a weapon does when its wielder's strike deals damage. */
function weaponOnHit(s: GameState, src: Player, tgt: Player) {
  const w = src.equip.weapon;
  if (!w) return;
  const name = CARD_DEFS[w.def].name;
  const dropRandom = (why: string) => {
    if (!tgt.hand.length) return;
    const c = tgt.hand.splice(randInt(s, tgt.hand.length), 1)[0];
    s.discard.push(c);
    fx(s, { kind: 'gear', to: tgt.id, gear: w.def, label: `${name}: ทิ้ง ${CARD_DEFS[c.def].name}`, good: false });
    log(s, `${why} ${who(tgt)} ทิ้ง ${cardLabel(c)}`);
    lostHandCard(s, tgt);
  };
  switch (w.def) {
    case 'ironSword':
      dropRandom(`🗡️ ${name} ปลดอาวุธ:`);
      return;
    case 'longSpear': {
      for (const slot of ['horsePlus', 'horseMinus'] as const) {
        const h = tgt.equip[slot];
        if (!h) continue;
        delete tgt.equip[slot];
        s.discard.push(h);
        fx(s, { kind: 'gear', to: tgt.id, gear: 'longSpear', label: `แทงตกม้า: ${CARD_DEFS[h.def].name} หลุด`, good: false });
        log(s, `🐎 ${name} แทงตกม้า: ${who(tgt)} ทิ้ง ${CARD_DEFS[h.def].name}`);
      }
      return;
    }
    case 'greatBow':
      if (distance(tableFor(s), src.id, tgt.id) >= 3) dropRandom(`🔥 ${name} ศรเพลิง:`);
      return;
  }
}

/** Stamp the game clock: call with the current time after creating a game and after each action. */
export function stampClock(s: GameState, now: number): GameState {
  s.startedAt ??= now;
  if (s.phase === 'over') s.endedAt ??= now;
  return s;
}
