import { buildDeck, CARD_DEFS, SWORDS, cardLabel, isDelayedKind, isRed, isTacticKind, kindOf, matchFilter, SUIT_SYMBOL } from './cards';
import { bind, chainOf, ironLinks, release } from './links';
import { noteDeed } from './suspicion';
import { GENERALS, GOD_TOKENS, MAX_STARS, hasSkill, isFemale, kingdomOf, skillDef, type SkillKey } from './generals';
import { randInt, shuffle } from './rng';
import { activeSkills, answersPrompt, cannotPlayReason, distance, weaponOf, handLimit, inKun, inPeng, inRange, skillSpec, skillTargets, strikeLimit, targetsFor, validTargets, redBlackLeft } from './rules';
import type {
  EquipSlot,
  Element, Fx, Action, Card, CardKind, Suit, EffectInfo, GameState, JudgeKind, Player, Prompt, Role, SeatInfo, Task, Timers, Winner } from './types';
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

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;
/** From this many players on, the table chooses between one spy and two (the second takes a rebel's place). */
export const TWO_SPIES_FROM = 6;

/** The role cards for a table: one ruler, 1 loyal (2 with eight players), 1 or 2 spies, and rebels for the rest. */
export function roleSet(players: number, spies = 1): Role[] {
  const loyal = players >= 8 ? 2 : 1;
  const spy = players >= TWO_SPIES_FROM && spies === 2 ? 2 : 1;
  const of = (r: Role, n: number): Role[] => Array(n).fill(r);
  return ['ruler', ...of('loyal', loyal), ...of('rebel', players - 1 - loyal - spy), ...of('spy', spy)];
}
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
  /** 1 (default) or 2 spies; two only count from six players on. */
  spies?: number;
  /** Roles handed out by the host, by player id: nobody draws a role card, and whoever is not named gets one of the rest. */
  roles?: Record<string, Role>;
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
    deeds: {},
  };
  if (opts.timers) s.timers = cleanTimers(opts.timers);
  s.deck = shuffle(s, buildDeck());
  if (opts.spies === 2 && seats.length >= TWO_SPIES_FROM) s.spies = 2;
  const roles = shuffle(s, roleSet(seats.length, s.spies));
  s.pool = shuffle(s, Object.keys(GENERALS));
  // Seats are dealt at random, not in joining order, so where someone sits says nothing about their role.
  seats = shuffle(s, [...seats]);

  if (opts.drawRoles) {
    // Everyone sits at a random seat with no role yet; the cards lie face down and each player takes one.
    s.players = seats.map((info, seat) => newPlayer(info, seat, 'rebel'));
    s.phase = 'role';
    s.roleDeck = roles;
    // humans draw first, in a random order of their own
    s.drawOrder = [...shuffle(s, s.players.filter((p) => !p.isBot)), ...s.players.filter((p) => p.isBot)].map((p) => p.id);
    s.pickGenerals = opts.pickGenerals !== false;
    log(s, `การ์ดบทบาท ${roles.length} ใบคว่ำอยู่บนโต๊ะ — ทุกคนจับชะตาของตัวเอง`);
    offerRole(s);
    return s;
  }

  const want = opts.roles ?? opts.sandbox?.roles;
  if (want) {
    // roles asked for are given first; the others are dealt from what is left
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
  if (opts.roles) {
    s.rolesGiven = true;
    log(s, 'เจ้าของห้องกำหนดบทบาทไว้แล้ว');
  }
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
  for (const p of s.players) {
    if (hasSkill(p, 'sevenCaptures')) p.tokens = 1; // เบ้งเฮ็ก starts with one release token
    if (hasSkill(p, 'shapeshift')) dealForms(s, p, 3); // จอเจ๋า
    const gt = GOD_TOKENS[p.general];
    if (gt?.start) p.tokens = gt.start; // เตียวเสี้ยนเทพ starts with 3 tails
    if (hasSkill(p, 'kunPeng')) p.godForm = 'kun';
    if (hasSkill(p, 'sevenStars')) gainStars(s, p, MAX_STARS, 'โคมเจ็ดดาว');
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
  const all = [...s.deck, ...s.discard, ...s.players.flatMap((p) => [...p.hand, ...p.plans, ...p.delayed, ...(p.letters ?? []), ...(p.stars ?? []), ...Object.values(p.equip)])];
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
const skillName = (p: Player, key: SkillKey) =>
  (GENERALS[p.general]?.skills.find((x) => x.key === key) ?? (p.borrowed?.key === key ? skillDef(p.borrowed.general, key) : undefined))?.name ?? key;

/** Skills จอเจ๋า may borrow from a form: plain skills only (no ⭐, 👑 or ⚖️). */
export function borrowable(general: string) {
  return (GENERALS[general]?.skills ?? []).filter((x) => x.type === 'main' && x.icon !== '⚖️');
}

/** The "general deck" จอเจ๋า draws forms from: generals not on the table, not held as a form and not spent. */
export function generalDeck(s: GameState): string[] {
  const taken = new Set([...s.players.map((x) => x.general), ...s.players.flatMap((x) => [...(x.forms ?? []), ...(x.spentForms ?? [])])]);
  return Object.keys(GENERALS).filter((g) => !taken.has(g) && !GENERALS[g].god && borrowable(g).length > 0);
}

/** จอเจ๋า draws forms from the general deck, shuffled first (up to 4). */
function dealForms(s: GameState, p: Player, n: number) {
  p.forms ??= [];
  const pool = shuffle(s, generalDeck(s));
  let got = 0;
  while (got < n && p.forms.length < 4 && pool.length) {
    p.forms.push(pool.pop()!);
    got++;
  }
  if (got) {
    log(s, `🎭 ${who(p)} ได้ร่างแปลง ${got} ใบ (มี ${p.forms.length} ใบ)`);
    fx(s, { kind: 'forms', to: p.id, label: String(got) });
  }
}

/** Move up to n cards from the deck (reshuffled when it runs out) into this pile; how many came. */
function drawTo(s: GameState, pile: Card[], n: number): number {
  let got = 0;
  for (; got < n; got++) {
    if (s.deck.length === 0) {
      if (s.discard.length === 0) break;
      s.deck = shuffle(s, s.discard);
      s.discard = [];
      log(s, 'สับกองทิ้งเป็นกองจั่วใหม่');
    }
    pile.push(s.deck.pop()!);
  }
  return got;
}

/** จูกัดเหลียงเทพ puts cards from the deck among his stars, up to the limit. */
function gainStars(s: GameState, p: Player, n: number, why: string) {
  p.stars ??= [];
  const got = drawTo(s, p.stars, Math.min(n, MAX_STARS - p.stars.length));
  if (!got) return;
  log(s, `🌟 ${who(p)} ${why}: เก็บดวงดาว ${got} ใบ (มี ${p.stars.length}/${MAX_STARS})`);
  fx(s, { kind: 'gear', to: p.id, label: `🌟 +${got} ดวงดาว`, good: true });
}

/** ฟ้าคุ้มมังกรหลับ: the stars go, and each chosen player is safe until his next turn starts. */
function shieldWithStars(s: GameState, me: Player, ids: string[], stars: Card[]) {
  const thrown = [...stars];
  me.stars = me.stars!.filter((c) => !thrown.some((x) => x.id === c.id));
  s.discard.push(...thrown);
  for (const id of ids) {
    getPlayer(s, id).starShield = me.id;
    fx(s, { kind: 'guard', to: id, from: id === me.id ? undefined : me.id, label: '🌟 ฟ้าคุ้มมังกรหลับ' });
  }
  log(s, `🌟 ${who(me)} ฟ้าคุ้มมังกรหลับ: ทิ้งดวงดาว ${thrown.map(cardLabel).join(', ')} (เหลือ ${me.stars.length}) คุ้มครอง ${ids.map((id) => who(getPlayer(s, id))).join(', ')} จนถึงเทิร์นหน้าของ ${who(me)} ยกเว้นสายฟ้า`);
}

/** Damage จูกัดเหลียงเทพ's stars can stop: anything but lightning (a loss of life is not damage). */
const starsStop = (t: Extract<Task, { t: 'damage' }>) => t.via !== 'loss' && t.el !== 'thunder';

function draw(s: GameState, p: Player, n: number) {
  const got = drawTo(s, p.hand, n);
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

/** อ้วนสุด as ruler: nobody else can take or knock off his gear. */
const vaulted = (p: Player) => hasSkill(p, 'imperialVault');

/** Gear other players can take or knock off. */
function strippable(p: Player): Card[] {
  return vaulted(p) ? [] : equipCards(p);
}

/** Hand + the gear others can reach (what sabotage / raid can hit). */
function exposed(p: Player): Card[] {
  return [...p.hand, ...strippable(p)];
}

const hasHorse = (p: Player) => !!(p.equip.horsePlus || p.equip.horseMinus);

/** Equipment slots others can reach, as choice options. */
function gearOptions(t: Player, verb = 'ถอด'): { id: string; label: string }[] {
  if (vaulted(t)) return [];
  return (Object.keys(t.equip) as (keyof typeof t.equip)[]).map((slot) => ({ id: `eq:${slot}`, label: `${verb}${CARD_DEFS[t.equip[slot]!.def].name}` }));
}

/** What can be stripped from a player: each piece of equipment, or a random card from the hand. */
function stripOptions(t: Player): { id: string; label: string }[] {
  const opts = gearOptions(t);
  if (t.hand.length) opts.push({ id: 'hand', label: `ทิ้งการ์ดสุ่มในมือ 1 ใบ (มี ${t.hand.length} ใบ)` });
  return opts;
}

/** by: who made it happen (a skill or tactic of theirs). */
function stripApply(s: GameState, t: Player, opt: string | null, icon: string, prefix: string, by: Player | null = null) {
  if (opt === 'hand' && t.hand.length) {
    const c = t.hand.splice(randInt(s, t.hand.length), 1)[0];
    s.discard.push(c);
    log(s, `${icon} ${prefix}${who(t)} ทิ้ง ${cardLabel(c)} (สุ่มจากมือ)`);
    afterLoss(s, t, by, { cards: [c] });
  } else if (opt?.startsWith('eq:')) {
    const slot = opt.slice(3) as keyof typeof t.equip;
    const c = t.equip[slot];
    if (!c) throw new GameError('ไม่มีอุปกรณ์นี้');
    if (by && by.id !== t.id && vaulted(t)) throw new GameError('อุปกรณ์ของจักรพรรดิอ้วนสุดถูกถอดไม่ได้');
    delete t.equip[slot];
    s.discard.push(c);
    log(s, `${icon} ${prefix}${who(t)} ถูกถอด ${cardLabel(c)}`);
    afterLoss(s, t, by, { cards: [c] });
  } else throw new GameError('ตัวเลือกไม่ถูกต้อง');
}

/** The card floats to the middle of the screen and is destroyed: face up for its owner, a card back for the rest. */
function destroyFx(s: GameState, by: Player, owner: Player, card: Card, label: string, o: { burn?: boolean; open?: boolean } = {}) {
  fx(s, { kind: 'destroy', from: by.id, to: owner.id, label, card: { ...card }, ...o });
}

/** เผาเสบียง / ปล้นค่าย: src's pick of tgt's cards is thrown away, or goes to src's hand. */
function takePrey(s: GameState, src: Player, tgt: Player, kind: 'sabotage' | 'raid', cardId: number) {
  const fromHand = tgt.hand.some((c) => c.id === cardId);
  const c = removeCard(tgt, cardId);
  if (kind === 'sabotage') {
    s.discard.push(c);
    destroyFx(s, src, tgt, c, 'เผาเสบียง', { burn: true, open: !fromHand });
    log(s, `🔥 ${who(src)} เผาเสบียง: ${who(tgt)} ${fromHand ? 'ทิ้ง' : 'ถูกถอด'} ${cardLabel(c)}`);
    afterLoss(s, tgt, src, { hand: fromHand, cards: [c] });
    return;
  }
  src.hand.push(c);
  // a hand carries the card (face down) from the target back to the raider
  fx(s, { kind: 'steal', from: tgt.id, to: src.id, label: 'ปล้น' });
  log(s, `${who(src)} ได้การ์ด${fromHand ? 'จากมือ' : ` ${cardLabel(c)}`} ของ ${who(tgt)}`);
  afterLoss(s, tgt, src, { take: true, hand: fromHand, cards: [c] });
  if (hasSkill(src, 'celebrate') && kindOf(c) === 'strike' && targetsFor(tableFor(s), src.id, 'strike').length > 0) {
    choice(s, 'celebrate', src.id, { card: c.id });
  }
}

/** A face-down ทัพลับ turns back into the card it really is once it leaves บู๊ขิวเขียม. */
function unmask(c: Card): Card {
  if (c.orig) {
    c.def = c.orig;
    delete c.orig;
  }
  return c;
}

/** Take a card out of wherever this player holds it (hand, plans or equipment). */
function removeCard(p: Player, cardId: number): Card {
  let i = p.hand.findIndex((c) => c.id === cardId);
  if (i >= 0) return p.hand.splice(i, 1)[0];
  i = p.plans.findIndex((c) => c.id === cardId);
  if (i >= 0) return unmask(p.plans.splice(i, 1)[0]);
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
  const suit = usable(p).find((x) => x.id === cardId)?.suit;
  const c = removeCard(p, cardId);
  s.discard.push(c);
  if (suit) noteSuit(s, p, c);
  return c;
}

/** A card was used or discarded: จิวเฟย counts the suits of her turn, ลกเจ๊ก's ปฏิทินดารา pays out. */
function noteSuit(s: GameState, p: Player, c: Card) {
  if (s.players[s.current]?.id === p.id && s.phase === 'play' && !(p.suitsUsed ?? []).includes(c.suit)) p.suitsUsed = [...(p.suitsUsed ?? []), c.suit];
  for (const l of holders(s, 'starCalendar')) {
    if (l.id === p.id || !l.calendar || l.calendar.suit !== c.suit || l.calendar.n >= 3) continue;
    l.calendar.n++;
    drawLog(s, l, 1, `ปฏิทินดารา (${who(p)} ใช้/ทิ้ง ${SUIT_SYMBOL[c.suit]}):`);
  }
}

/** จิวเฟย's จังหวะพิณ: a card used in her turn of another suit than the last one draws a card (2 a turn). */
function noteUse(s: GameState, p: Player, c: Card) {
  if (s.players[s.current]?.id !== p.id) return;
  if (hasSkill(p, 'zitherRhythm') && p.lastSuit && p.lastSuit !== c.suit && p.turnUsed.filter((x) => x === 'zither').length < 2) {
    p.turnUsed.push('zither');
    drawLog(s, p, 1, 'จังหวะพิณ:');
  }
  p.lastSuit = c.suit;
}

/** A card has been used, played or in answer to something, in anyone's turn. */
function cardUsed(s: GameState, p: Player, c: Card) {
  zitherFire(s, p, c);
  redBlack(s, p, c);
}

/** จิวยี่เทพ's เพลงพิณเพลิง: a feather for a red card, in anyone's turn, at most 3 in one turn. */
function zitherFire(s: GameState, p: Player, c: Card) {
  if (!p.alive || !hasSkill(p, 'zitherFire') || !isRed(c) || p.turnUsed.filter((x) => x === 'zitherFire').length >= 3) return;
  p.turnUsed.push('zitherFire');
  gainTok(s, p, 1, 'เพลงพิณเพลิง');
}

/** เตียวหยุน's แดงทลาย ดำฟื้น: any card he uses, in anyone's turn; red once a round, black twice.
 *  Red is asked before the card takes effect; saying no, or black at full life, does not count. */
function redBlack(s: GameState, p: Player, c: Card) {
  if (!p.alive || !hasSkill(p, 'redBlack')) return;
  if (isRed(c)) {
    if (redBlackLeft(p, 'red') > 0) choice(s, 'spearStrip', p.id);
  } else if (p.hp < p.maxHp && redBlackLeft(p, 'black') > 0) {
    p.roundUsed.push('redBlack:black');
    heal(s, p, 1);
    log(s, `⭐ ${who(p)} แดงทลาย ดำฟื้น: ใช้การ์ดสีดำ ฟื้นพลังชีวิต 1 หน่วย (→ ${p.hp})`);
  }
}

/** The heal of a used elixir on someone who isn't dying (a card, or เตียวหยุน's ♥). */
function drinkElixir(s: GameState, me: Player, to: Player, how: string) {
  heal(s, to, 1);
  log(s, to === me ? `🍑 ${who(me)} ใช้${how} ฟื้นพลังชีวิต (→ ${me.hp})` : `🍑 ${who(me)} ใช้${how}รักษา ${who(to)} ฟื้นพลังชีวิต (→ ${to.hp})`);
  if (to !== me && (hasSkill(me, 'enemyFriend') || hasSkill(to, 'enemyFriend'))) {
    draw(s, me, 1);
    draw(s, to, 1);
    log(s, `🤝 มิตรในศัตรู: ${who(me)} กับ ${who(to)} จั่วคนละ 1 ใบ`);
  }
}

function giveCard(from: Player, to: Player, cardId: number): Card {
  const c = removeCard(from, cardId);
  to.hand.push(c);
  return c;
}

/** Removes a random card from the hand or the gear others can reach. */
function removeRandomExposed(s: GameState, p: Player): { card: Card; fromHand: boolean } | null {
  const pool = exposed(p);
  if (pool.length === 0) return null;
  const card = pool[randInt(s, pool.length)];
  const fromHand = p.hand.includes(card);
  removeCard(p, card.id);
  return { card, fromHand };
}

/**
 * Cards left p because of someone's skill or tactic.
 * by: who did it (null or p = p's own doing). take: by took them (rather than making p discard).
 * hand: at least one came out of p's hand. cards: which cards (horses matter to ม้าเท้ง).
 */
function afterLoss(s: GameState, p: Player, by: Player | null, o: { take?: boolean; hand?: boolean; cards?: Card[] } = {}) {
  if (!p.alive) return;
  const other = !!by && by.id !== p.id;
  // ไช่เหวินจี's สิบสองปีในแดนเถื่อน
  if (other && hasSkill(p, 'twelveYears') && !used(p.turnUsed, 'twelveYears')) {
    p.turnUsed.push('twelveYears');
    drawLog(s, p, 1, 'สิบสองปีในแดนเถื่อน:');
  }
  // จูกัดเจี๋ยม's ไม่ยอมเป็นข้าใคร: whoever took from his hand gives a card back
  if (other && o.take && o.hand && by!.alive && hasSkill(p, 'neverServe') && usable(by!).length) {
    choice(s, 'giveTo', by!.id, { to: p.id, why: `ไม่ยอมเป็นข้าใคร (${who(p)})` });
  }
  // ม้าเท้ง's ทุ่งหญ้าซีเหลียง: a horse lost to a skill or a tactic
  if (hasSkill(p, 'xiliangPasture') && o.cards?.some((c) => kindOf(c) === 'horsePlus' || kindOf(c) === 'horseMinus')) {
    if (p.hp < p.maxHp) {
      heal(s, p, 1);
      log(s, `🐎 ${who(p)} ทุ่งหญ้าซีเหลียง: ฟื้นพลังชีวิต 1 หน่วย (→ ${p.hp})`);
    }
    drawLog(s, p, 1, 'ทุ่งหญ้าซีเหลียง:');
  }
}

/** Cancel a tactic aimed at tgt that is still waiting on the stack (and its nullify window). */
function cancelEffectOn(s: GameState, tgt: Player, kind: CardKind, srcId: string): boolean {
  let idx = -1;
  for (let i = s.stack.length - 1; i >= 0; i--) {
    const t = s.stack[i];
    if (t.t === 'effect' && !t.cancelled && t.eff.tgt === tgt.id && t.eff.kind === kind && t.eff.src === srcId) {
      idx = i;
      break;
    }
  }
  if (idx < 0) return false;
  const eff = s.stack[idx];
  if (eff.t === 'effect') eff.cancelled = true;
  const w = s.stack[idx + 1];
  if (w?.t === 'window' && w.eff.kind === kind && w.eff.tgt === tgt.id) s.stack.splice(idx + 1, 1);
  return true;
}

/** The topmost task of this type. */
function topTask<T extends Task['t']>(s: GameState, t: T): Extract<Task, { t: T }> | undefined {
  for (let i = s.stack.length - 1; i >= 0; i--) if (s.stack[i].t === t) return s.stack[i] as Extract<Task, { t: T }>;
  return undefined;
}

/** Put a card into a player's equipment (a new one replaces the old one of its kind). */
function equipTo(s: GameState, to: Player, card: Card, by?: Player) {
  const def = CARD_DEFS[card.def];
  let slot = def.slot!;
  // เตียวคับ wears two different swords: weapon and weapon2
  if (slot === 'weapon' && hasSkill(to, 'twinSwords')) {
    if (to.equip.weapon2?.def === card.def) slot = 'weapon2';
    else if (to.equip.weapon && to.equip.weapon.def !== card.def && !to.equip.weapon2) slot = 'weapon2';
  }
  const slots: EquipSlot[] = slot === 'horsePlus' || slot === 'horseMinus' ? ['horsePlus', 'horseMinus'] : [slot];
  const replaced: string[] = [];
  for (const sl of slots) {
    const old = to.equip[sl];
    if (!old) continue;
    s.discard.push(old);
    delete to.equip[sl];
    replaced.push(CARD_DEFS[old.def].name);
  }
  to.equip[slot] = card;
  fx(s, { kind: 'gear', to: to.id, gear: card.def, label: `สวม ${def.name}`, good: true });
  log(s, `${by && by.id !== to.id ? `${who(by)} สวม ${def.name} ให้ ${who(to)}` : `${who(to)} สวมใส่ ${def.name}`}${replaced.length ? ` (แทน ${replaced.join(', ')} ที่ถูกทิ้งไป)` : ''}`);
  if (hasSkill(to, 'mechanist')) drawLog(s, to, 1, 'ทหารกล:');
}

/** Can this card go onto this player (เตียวคับ wears swords only)? */
function canWear(p: Player, card: Card): boolean {
  if (kindOf(card) === 'weapon' && hasSkill(p, 'twinSwords')) return SWORDS.includes(card.def);
  return true;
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

// ---------------------------------------------------------------- god tokens

const tok = (p: Player) => p.tokens ?? 0;

/** A god gains tokens, up to its limit. */
function gainTok(s: GameState, p: Player, n: number, why: string) {
  const info = GOD_TOKENS[p.general];
  if (!info || n <= 0 || !p.alive) return;
  const before = tok(p);
  p.tokens = Math.min(info.max, before + n);
  if (p.tokens > before) {
    log(s, `${info.icon} ${who(p)} ${why}: ได้${info.name} ${p.tokens - before} อัน (มี ${p.tokens}/${info.max})`);
    fx(s, { kind: 'gear', to: p.id, label: `${info.icon} +${p.tokens - before} ${info.name}`, good: true });
  }
}

function spendTok(s: GameState, p: Player, n: number, why: string) {
  const info = GOD_TOKENS[p.general];
  p.tokens = Math.max(0, tok(p) - n);
  log(s, `${info?.icon ?? '🎖️'} ${who(p)} ${why}: ใช้${info?.name ?? 'โทเคน'} ${n} อัน (เหลือ ${p.tokens})`);
}

/** กวนอูเทพ, who may lend his qi to เล่าปี่เทพ (ใจเดียวกับพี่ใหญ่). */
function qiLender(s: GameState, lb: Player): Player | undefined {
  if (!hasSkill(lb, 'jadeSwords')) return undefined;
  return s.players.find((g) => g.alive && g.id !== lb.id && hasSkill(g, 'oneHeart') && tok(g) > 0);
}

/** Swords เล่าปี่เทพ can spend, counting the qi he may borrow. */
function jadeAvail(s: GameState, lb: Player): number {
  return tok(lb) + tok(qiLender(s, lb) ?? ({} as Player));
}

type JadeAct = { key: string; tgt?: string };

/** เล่าปี่เทพ pays swords for วงกระบี่มังกรหยก; a shortfall needs กวนอูเทพ to agree. */
function jadePay(s: GameState, lb: Player, n: number, act: JadeAct) {
  if (tok(lb) >= n) {
    spendTok(s, lb, n, 'วงกระบี่มังกรหยก');
    doJade(s, lb, act);
    return;
  }
  const g = qiLender(s, lb);
  if (!g || tok(lb) + tok(g) < n) throw new GameError('กระบี่มังกรหยกไม่พอ');
  choice(s, 'lendQi', g.id, { lb: lb.id, n, act });
}

const JADE_NAME: Record<string, string> = {
  jade1: 'มังกรหยกพิทักษ์',
  jade2: 'วงกระบี่สังหาร',
  jade3: 'ราชโองการเรียกเครื่องบรรณาการ',
  jade4: 'ประทานพรมังกรหยก',
  jade5: 'ราชโองการปลดอาวุธ',
  jade6: 'พายุกระบี่มังกรหยก',
};

function doJade(s: GameState, lb: Player, act: JadeAct) {
  const t = act.tgt ? s.players.find((x) => x.id === act.tgt) : undefined;
  const name = JADE_NAME[act.key] ?? 'วงกระบี่มังกรหยก';
  fx(s, { kind: 'tactic', from: lb.id, to: (t ?? lb).id, label: name });
  switch (act.key) {
    case 'jade1': {
      const d = t && liveDamage(s, t.id);
      if (!d) return;
      d.n--;
      log(s, `🗡️ ${who(lb)} ${name}: ดาเมจที่ ${who(t!)} จะได้รับ −1`);
      if (d.n <= 0) d.cancelled = true;
      return;
    }
    case 'jade2':
      if (t?.alive && lb.alive) launchStrike(s, lb, t, [], { quota: false, note: name });
      return;
    case 'jade3':
      if (t?.alive) {
        log(s, `👑 ${who(lb)} ${name}: ${who(t)} ต้องทิ้งการ์ดในมือ 1 ใบ`);
        choice(s, 'forceDiscard', t.id, { count: 1, why: name, zone: 'hand', by: lb.id });
      }
      return;
    case 'jade4':
      if (t?.alive) {
        heal(s, t, 1);
        drawLog(s, t, 2, `${name} (จาก ${who(lb)}): ฟื้นพลังชีวิต 1 หน่วย และ`);
        if (t.id !== lb.id) noteDeed(s, lb.id, t.id, 'help');
      }
      return;
    case 'jadeSave':
      if (t?.alive && t.hp <= 0) {
        t.hp += 1;
        fx(s, { kind: 'heal', from: lb.id, to: t.id, label: '+1' });
        drawLog(s, t, 2, `${JADE_NAME.jade4} (จาก ${who(lb)}): พลังชีวิต +1 และ`);
        if (t.id !== lb.id) noteDeed(s, lb.id, t.id, 'help');
      }
      return;
    case 'jade5':
      if (t?.alive) {
        log(s, `👑 ${who(lb)} ใช้${name} กับ ${who(t)}`);
        if (t.id !== lb.id) noteDeed(s, lb.id, t.id, 'attack');
        pushEffect(s, { kind: 'godStrip', src: lb.id, tgt: t.id }, `${name} ของ ${who(lb)} ต่อ ${who(t)}`);
      }
      return;
    case 'jade6': {
      log(s, `🗡️ ${who(lb)} ${name}: โจมตีผู้เล่นคนอื่นทุกคน!`);
      const n = s.players.length;
      const hit: Player[] = [];
      for (let i = 1; i < n; i++) {
        const x = s.players[(lb.seat + i) % n];
        if (x.alive) hit.push(x);
      }
      for (const x of [...hit].reverse()) s.stack.push({ t: 'later', src: lb.id, tgt: x.id, note: name });
      s.stack.push({ t: 'aoeAsk', kind: 'strikes', src: lb.id, targets: hit.map((x) => x.id), answers: {}, note: name, two: twoGuards(s, lb) });
      return;
    }
  }
}

/** ⛓️ โซ่ตรวน holds nobody alone. */
function chainFellOff(s: GameState, last: Player) {
  log(s, `⛓️ ${who(last)} ไม่เหลือใครติดโซ่ด้วย โซ่ตรวนหลุด`);
  fx(s, { kind: 'gear', to: last.id, label: '⛓️ โซ่หลุด', good: true });
}

/** Two players already on one chain are let go by the card; any other two are bound. */
const sameChain = (s: GameState, a: string, b: string) => chainOf(s, a).includes(b);

/** Fire / lightning damage spreads along chains: ⛓️ โซ่ตรวน (fire or lightning) and 🔥⛓️ โซ่เพลิง (fire only). */
function spreadChains(s: GameState, hurt: Player, el: Element | undefined, src: string | null) {
  if (!el) return;
  const hit = new Set<string>();
  const chainGroup = (key: 'chained' | 'fireChain', label: string) => {
    if (!hurt[key]) return;
    // iron chains: only the one he is on; the fire chain is a single one
    const mates = key === 'chained' ? chainOf(s, hurt.id) : null;
    const group = s.players.filter((x) => (mates ? mates.includes(x.id) : x[key]));
    if (mates) s.links = ironLinks(s).filter(([a]) => !mates.includes(a));
    for (const x of group) x[key] = false;
    const others = group.filter((x) => x.alive && x.id !== hurt.id);
    log(s, `${label}: ${el === 'fire' ? 'ไฟ' : 'ไฟฟ้า'}ลามจาก ${who(hurt)}${others.length ? ` ไปหา ${others.map(who).join(', ')}` : ''} แล้วโซ่${mates ? 'เส้นนี้' : ''}หลุดทั้งหมด`);
    for (const x of others) hit.add(x.id);
  };
  chainGroup('chained', '⛓️ โซ่ตรวน');
  if (el === 'fire') chainGroup('fireChain', '🔥⛓️ โซ่เพลิง');
  const order = fromCurrent(s).filter((x) => hit.has(x.id));
  for (const x of [...order].reverse()) s.stack.push({ t: 'damage', src, tgt: x.id, n: 1, via: 'skill', el });
}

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
  return playController(s) ?? s.players[s.current].id;
}

/** นางเจ๋าสี's สะกดใจ: who plays the current player's play phase for them, if anyone. */
export function playController(s: GameState): string | null {
  const cur = s.players[s.current];
  if (!cur?.controlledBy || s.prompt || s.stack.length || s.phase !== 'play') return null;
  const c = s.players.find((x) => x.id === cur.controlledBy);
  return c?.alive ? c.id : null;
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
        if (x.starShield === p.id) x.starShield = undefined; // the round จูกัดเหลียงเทพ kept them safe for is over
      }
      p.roundUsed = [];
      p.strikesUsed = 0;
      p.bonusStrikes = (p.rageNext ? 1 : 0) + (p.bonusNext ?? 0);
      if (p.rageNext) log(s, `🔥 ${who(p)} เจ็บแล้วเดือด: เทิร์นนี้โจมตีได้เพิ่ม 1 ครั้ง`);
      if (p.bonusNext) log(s, `📜 ${who(p)} ราชโองการจากเฉิงตู: เทิร์นนี้โจมตีได้เพิ่ม ${p.bonusNext} ครั้ง`);
      p.bonusNext = 0;
      p.bonusDmg = 0;
      p.freeReach = false;
      p.rageNext = false;
      // things that last "until your next turn"
      p.sick = false;
      p.calendar = undefined;
      p.horseCap = false;
      p.suitsUsed = [];
      p.lastSuit = undefined;
      p.activeSword = undefined;
      if (hasSkill(p, 'twinPillars')) p.duo = undefined;
      if (p.feign) p.feign = p.feign.armed ? undefined : { ...p.feign, armed: true };
      for (const x of s.players) {
        if (x.escorted === p.id) x.escorted = undefined;
        if (x.sealed?.by === p.id) x.sealed = undefined;
      }
      p.struck = false;
      p.skipPlay = false;
      p.noStrikeFemale = false;
      p.poisoned = false;
      p.poisonUsed = false;
      log(s, `— เทิร์นที่ ${s.turn}: ${who(p)} (${gname(p)})`);
      // จอเจ๋า changes form before anything else, so a skill that works at the start of a turn works in this one
      if (hasSkill(p, 'shapeshift') && p.forms?.length) choice(s, 'shapeshift', p.id);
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
      if (hasSkill(p, 'fatherLegacy') && p.hp <= 2 && leaderActive(s, p)) drawLog(s, p, 2, 'สืบทอดบิดา');
      if (hasSkill(p, 'gatherQi')) gainTok(s, p, 1, 'สั่งสมปราณ (เริ่มเทิร์น)');
      if (inPeng(p)) choice(s, 'kunReturn', p.id);
      if (hasSkill(p, 'jadeSeal') && leaderActive(s, p)) s.stack.push({ t: 'judge', who: p.id, kind: 'jadeSeal', card: null, asked: false });
      // pushed in reverse: these come up bottom to top
      if (hasSkill(p, 'happyHere')) choice(s, 'happyHere', p.id);
      if (hasSkill(p, 'twinPillars')) choice(s, 'twinPillars', p.id);
      if (hasSkill(p, 'twinGenerals')) choice(s, 'twinGenerals', p.id);
      for (const l of [...(p.letters ?? [])].reverse()) choice(s, 'letterGuess', p.id, { card: l.id });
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
      if (hasSkill(p, 'readEnemy')) choice(s, 'arrange', p.id, { n: alivePlayers(s).length, why: 'อ่านใจข้าศึก', bottom: true, placed: [] });
      if (hasSkill(p, 'dragonPhoenix') && !zhugeLiangAlive(s)) choice(s, 'arrange', p.id, { n: 2, why: 'มังกรหลับหงส์ดรุณ', bottom: false, placed: [] });
      return;
    }
    case 4: {
      // Judgment phase: resolve delayed tactics, newest first, each once a turn.
      const next = p.delayed.map((c) => !task.judged?.includes(c.id)).lastIndexOf(true);
      if (next >= 0) {
        task.stage = 4; // come back here until none are left
        const [card] = p.delayed.splice(next, 1);
        (task.judged ??= []).push(card.id);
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
        if (hasSkill(p, 'feignIllness') && n > 0) choice(s, 'feignIllness', p.id, { n });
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
      } else if (p.controlledBy) {
        const c = s.players.find((x) => x.id === p.controlledBy);
        if (c?.alive) log(s, `💫 ${who(c)} สะกดใจ: เป็นคนเล่นช่วงเล่นการ์ดแทน ${who(p)}`);
        else p.controlledBy = undefined;
      }
      // otherwise the play phase begins: the current player acts with an empty stack
    }
  }
}

/** How many cards a draw phase brings. */
function drawCount(s: GameState, p: Player): number {
  let n = 2;
  // ซุนเซ็ก as ruler: every Wu general's first draw phase brings one more
  if (!used(p.gameUsed, 'firstDraw')) {
    p.gameUsed.push('firstDraw');
    if (kingdomOf(p) === 'wu' && s.players.some((x) => x.alive && hasSkill(x, 'jiangdongFoundation'))) n++;
  }
  if (hasSkill(p, 'genius')) n++;
  if (hasSkill(p, 'oldButStrong') && p.hp <= 2) n++;
  if (hasSkill(p, 'hotHead') && p.hp <= 2) n--; // แฮหัวเอี๋ยน
  // บังทอง and จูกัดเหลียง: both draw one more while the other is on the table
  if (hasSkill(p, 'dragonPhoenix') && zhugeLiangAlive(s)) n++;
  if (p.general === 'zhugeliang' && s.players.some((x) => x.alive && hasSkill(x, 'dragonPhoenix'))) n++;
  if (hasSkill(p, 'youngKing') && s.players.every((x) => !x.alive || x.hp >= p.hp)) n++;
  return n;
}

const zhugeLiangAlive = (s: GameState) => s.players.some((x) => x.alive && x.general === 'zhugeliang');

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
      p.controlledBy = undefined; // นางเจ๋าสี's สะกดใจ is over
      if (hasSkill(p, 'bidePatience')) gainTok(s, p, p.struck ? 1 : 2, p.struck ? 'อดทนรอวัน' : 'อดทนรอวัน (ไม่ได้โจมตี)');
      if (inPeng(p)) {
        p.tokens = Math.max(0, tok(p) - 1);
        log(s, `🌊 ${who(p)} ร่างเผิง: เสียพายุ 1 อัน (เหลือ ${p.tokens})`);
        if (!p.tokens) {
          p.godForm = 'kun';
          log(s, `🐋 ${who(p)} พายุหมด กลับเป็นร่างคุน`);
          fx(s, { kind: 'gear', to: p.id, label: '🐋 กลับเป็นร่างคุน', clip: 'sunquangod-to-kun' });
        }
      }
      return;
    case 1:
      if (hasSkill(p, 'longPlan') && p.plans.length < 2 && p.hand.length > 0) choice(s, 'longPlan', p.id);
      return;
    case 2: {
      // ขงหยง's แขกเต็มบ้านเหล้าเต็มจอก: give (up to 2 of) the excess away instead
      const excess = p.hand.length - handLimit(p, s.players);
      if (excess > 0 && hasSkill(p, 'fullHouse') && s.players.some((x) => x.alive && x.id !== p.id)) choice(s, 'fullHouseTo', p.id, { n: Math.min(2, excess) });
      return;
    }
    case 3: {
      const excess = p.hand.length - handLimit(p, s.players);
      if (excess > 0) choice(s, 'discard', p.id, { count: excess });
      return;
    }
    case 4:
      // จิวเฟย's บทเพลงครบสี่ดอก
      if (hasSkill(p, 'fourSuits') && (p.suitsUsed ?? []).length >= 4) {
        heal(s, p, 1);
        drawLog(s, p, 2, 'บทเพลงครบสี่ดอก (ใช้/ทิ้งครบ ♠♥♣♦): ฟื้นพลังชีวิต 1 หน่วย และ');
      }
      return;
    case 5:
      if (hasSkill(p, 'starShield') && p.stars?.length) choice(s, 'starShield', p.id, { picked: [] });
      return;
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

function kill(s: GameState, p: Player, killerId: string | null) {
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
  const dropped = [...p.hand, ...p.plans.map(unmask), ...equipCards(p), ...p.delayed, ...(p.letters ?? []), ...(p.stars ?? [])];
  s.discard.push(...dropped);
  p.hand = [];
  p.plans = [];
  p.equip = {};
  p.delayed = [];
  p.letters = [];
  p.stars = [];
  p.starShield = undefined;
  for (const x of s.players) if (x.starShield === p.id) x.starShield = undefined; // no next turn of his to end it
  const alone = release(s, [p.id]);
  p.fireChain = false;
  for (const x of s.players) if (x.controlledBy === p.id) x.controlledBy = undefined;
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
  // ⛓️ โซ่ตรวน needs two: once a death leaves one player on it, it falls off (🔥⛓️ โซ่เพลิง stays)
  for (const x of alone) chainFellOff(s, x);
  const killer = killerId ? s.players.find((x) => x.id === killerId) : undefined;
  if (killer) killer.turnUsed.push('killed');
  // บังเต๊ก's แบกโลงศพออกรบ
  for (const y of holders(s, 'carryCoffin')) {
    heal(s, y, 1);
    drawLog(s, y, 1, `แบกโลงศพออกรบ (${who(p)} สิ้นชีพ): ฟื้นพลังชีวิต 1 หน่วย และ`);
  }
  // เบ้งเฮ็ก earns a release token for each kill
  if (killer?.alive && killer.id !== p.id && hasSkill(killer, 'sevenCaptures') && (killer.tokens ?? 0) < 4) {
    killer.tokens = (killer.tokens ?? 0) + 1;
    log(s, `⚖️ ${who(killer)} เจ็ดจับเจ็ดปล่อย: ได้โทเคนปล่อยตัว 1 อัน (มี ${killer.tokens})`);
  }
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
  // โจโฉเทพ's รวบรวมคนเก่งใต้หล้า
  for (const c of holders(s, 'gatherHeroes')) {
    gainTok(s, c, 2, `รวบรวมคนเก่งใต้หล้า (${who(p)} สิ้นชีพ)`);
    if (tok(c) >= 4 && pickable.length) choice(s, 'heroesPick', c.id, { cards: pickable.map((x) => x.id) });
  }
  // เตียวเสี้ยนเทพ's เสน่ห์ล่มเมือง
  if (!isFemale(p)) for (const d of holders(s, 'charmCity')) gainTok(s, d, 1, `เสน่ห์ล่มเมือง (ขุนพลชาย ${who(p)} สิ้นชีพ)`);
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
    case 'later': {
      pop(s);
      const a = s.players.find((x) => x.id === task.src);
      const b = s.players.find((x) => x.id === task.tgt);
      if (a?.alive && b?.alive) launchStrike(s, a, b, task.cards ?? [], { quota: false, note: task.note, el: task.el, pre: task.pre });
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
      if (AT_ONCE.has(task.key) || GATHERED.has(task.key)) return stepTogether(s, task);
      const prompt = choicePrompt(s, task, p);
      if (!prompt) return pop(s);
      s.prompt = prompt;
      return;
    }
  }
}

// ---------------------------------------------------------------- questions to several players at once

type ChoiceTask = Extract<Task, { t: 'choice' }>;
type DyingTask = Extract<Task, { t: 'dying' }>;

/** Skills that answer the same event: everyone who has one is asked at once, and whoever acts first goes first. */
const AT_ONCE = new Set([
  // a strike on its way
  'beautyRuin', 'qiGuard', 'parry', 'rescueGuard',
  // a strike just stopped
  'rageCounter',
  // damage about to land
  'horseShield', 'feignSurrender', 'throneProp', 'rescueLord', 'shoulder', 'jade1', 'betrayWorld', 'nineLives',
  // after damage
  'counter', 'wolfLook', 'unity', 'feign',
  // someone dying
  'flee', 'peachOath', 'teacherGive', 'yieldOrDie', 'jadeSave', 'guardLord',
]);
/** Things several players each have to do: all choose at once, and the choices are carried out in order when everyone has. */
const GATHERED = new Set(['burnPick', 'lecturePick', 'forceDiscard', 'gatherTalent', 'heroesPick']);

function newAsk(s: GameState) {
  s.askN = (s.askN ?? 0) + 1;
  return s.askN;
}

interface OpenAsk {
  who: string;
  prompt: Prompt;
  /** The choice behind it (none: an elixir for someone dying). */
  task?: ChoiceTask;
}

/** Everything that can be asked right now: one question per player, from the run of questions on top of the stack. */
function openAsks(s: GameState): OpenAsk[] {
  const out: OpenAsk[] = [];
  const busy = new Set<string>();
  const top = s.stack[s.stack.length - 1];
  const keys = top?.t === 'choice' && GATHERED.has(top.key) ? GATHERED : AT_ONCE;
  const settling = top?.t === 'choice' && !!top.pre;
  let i = s.stack.length - 1;
  for (; i >= 0; i--) {
    const t = s.stack[i];
    if (t.t !== 'choice' || !keys.has(t.key)) break;
    if (t.retry && settling) continue; // chooses again once the answers already in have been carried out
    if (busy.has(t.who)) continue; // one question at a time each
    if (!t.pre) {
      const prompt = choicePrompt(s, t, getPlayer(s, t.who));
      if (!prompt) {
        s.stack.splice(i, 1); // no longer matters
        continue;
      }
      out.push({ who: t.who, prompt, task: t });
    }
    busy.add(t.who);
  }
  const below = s.stack[i];
  if (keys === AT_ONCE && below?.t === 'dying') for (const a of elixirAsks(s, below)) if (!busy.has(a.who)) out.push(a);
  return out;
}

/** Who may still give someone dying an elixir (nobody until the skills that come before have been dealt with). */
function elixirAsks(s: GameState, task: DyingTask): OpenAsk[] {
  const p = getPlayer(s, task.who);
  if (task.stage < 5 || !p.alive || p.hp > 0) return [];
  task.waiting = (task.waiting ?? fromCurrent(s).map((x) => x.id)).filter((id) => getPlayer(s, id).alive);
  task.ask ??= newAsk(s);
  return task.waiting.map((id) => ({
    who: id,
    prompt: {
      player: id,
      kind: 'elixir',
      about: p.id,
      reason:
        id === p.id
          ? `คุณกำลังจะตาย (พลังชีวิต ${p.hp} หน่วย)! ใช้ยาวิเศษหรือยาพิษช่วยตัวเองไหม?`
          : `${who(p)} กำลังจะตาย (พลังชีวิต ${p.hp} หน่วย) ใช้ยาวิเศษช่วยไหม?`,
      ask: task.ask,
    },
  }));
}

function askTogether(s: GameState, asks: OpenAsk[]) {
  for (const a of asks) if (a.task) a.prompt.ask = a.task.ask ??= newAsk(s);
  s.prompt = {
    ...asks[0].prompt,
    player: asks[0].who,
    group: asks.map((a) => a.who),
    asks: Object.fromEntries(asks.map((a) => [a.who, a.prompt])),
  };
}

function stepTogether(s: GameState, task: ChoiceTask) {
  const asks = openAsks(s);
  if (asks.length === 1 && asks[0].task === task && !task.ask) {
    s.prompt = asks[0].prompt; // nobody else to ask: an ordinary question
    return;
  }
  if (asks.length) return askTogether(s, asks);
  if (s.stack[s.stack.length - 1] !== task || !task.pre) return;
  // everyone has answered: carry the answers out one by one
  const pre = task.pre;
  const me = getPlayer(s, task.who);
  task.pre = undefined;
  const prompt = choicePrompt(s, task, me);
  if (!prompt) return pop(s);
  s.prompt = prompt;
  try {
    if (pre.id !== undefined) chooseOption(s, me, pre.id);
    else respond(s, me, pre.cardIds ?? []);
  } catch (e) {
    if (!(e instanceof GameError)) throw e;
    // someone before took that card: this player chooses again, after the others who have already chosen
    s.prompt = null;
    task.ask = newAsk(s);
    task.retry = true;
    pop(s);
    let i = s.stack.length;
    for (let t = s.stack[i - 1]; i > 0 && t?.t === 'choice' && GATHERED.has(t.key) && t.pre && t.who !== me.id; t = s.stack[i - 1]) i--;
    s.stack.splice(i, 0, task);
  }
}

/** Where the question a group member is answering sits on the stack. */
function askIndex(s: GameState, id: string): number {
  for (let i = s.stack.length - 1; i >= 0; i--) {
    const t = s.stack[i];
    if (t.t !== 'choice') return i;
    if (t.who === id && !t.pre) return i;
  }
  return -1;
}

/** The game as one member of a group question sees it: their own question on top. */
export function askedState(s: GameState, id: string): GameState {
  const own = s.prompt?.asks?.[id];
  if (!own) return s;
  const i = askIndex(s, id);
  return { ...s, prompt: own, stack: [...s.stack.slice(0, i), ...s.stack.slice(i + 1), s.stack[i]] };
}

/** One member of a group answers their own question. */
function answerTogether(s: GameState, me: Player, action: Extract<Action, { type: 'respond' | 'choose' }>) {
  const own = s.prompt!.asks![me.id];
  const i = askIndex(s, me.id);
  const task = s.stack[i];
  if (task?.t === 'choice' && GATHERED.has(task.key)) {
    if (action.type === 'choose') {
      if (own.kind !== 'choose' || !own.options?.some((o) => o.id === action.id)) throw new GameError('ตัวเลือกไม่ถูกต้อง');
      task.pre = { id: action.id };
    } else {
      if (own.kind === 'choose') throw new GameError('ต้องเลือกตัวเลือก');
      checkCards(s, me, own, action.cardIds);
      task.pre = { cardIds: action.cardIds };
    }
    s.prompt = null;
    return;
  }
  const answer = () => (action.type === 'choose' ? chooseOption(s, me, action.id) : respond(s, me, action.cardIds));
  s.prompt = own;
  if (task?.t === 'choice') {
    s.stack.splice(i, 1);
    s.stack.push(task);
    answer();
    return;
  }
  // the elixir (or guard) question lies under the skills others are still thinking about
  const above = s.stack.splice(i + 1);
  answer();
  s.stack.splice(s.stack.indexOf(task) + 1, 0, ...above);
}

// ---------------------------------------------------------------- strikes & needs

/** Put a strike on the stack. */
function launchStrike(
  s: GameState,
  src: Player,
  tgt: Player,
  cards: Card[],
  opts: { quota: boolean; note?: string; base?: number; heartOnly?: boolean; el?: Element; pre?: number[][] },
) {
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
  if (hasSkill(src, 'hotHead') && src.hp <= 2) plus('ใจร้อนเกินแม่ทัพ');
  if (src.duo === 'yan' && hasSkill(src, 'twinGenerals') && !used(src.turnUsed, 'yanFirst')) {
    src.turnUsed.push('yanFirst');
    plus('งันเหลียง');
  }
  if (hasSkill(src, 'fatherVengeance') && kingdomOf(tgt) === 'wei' && !used(src.turnUsed, 'fatherVengeance')) {
    src.turnUsed.push('fatherVengeance');
    plus('แค้นบิดา');
  }
  // ซุนกวนเทพ's 🦅 peng: the first strike of each turn hits harder
  if (inPeng(src) && !used(src.turnUsed, 'pengFirst')) {
    src.turnUsed.push('pengFirst');
    plus('กรงเล็บสายฟ้า');
  }
  if (hasSkill(src, 'dingjunArrow') && !used(src.turnUsed, 'dingjunArrow')) {
    src.turnUsed.push('dingjunArrow');
    if (distance(tableFor(s), src.id, tgt.id) >= 2) plus('ศรเขาเตงกุนสัน');
  }
  const base = opts.base ?? 1;
  const far = distance(tableFor(s), src.id, tgt.id) >= 2;
  // fire / lightning attacks (a single card used as it is)
  const el: Element | undefined = opts.el ?? (cards.length === 1 ? CARD_DEFS[cards[0].def].element : undefined);
  // เตียวสิ้ว's ฆ่าองครักษ์ก่อน: armor does nothing against his strikes
  // โจมตีไฟฟ้า ignores armor
  const noArmor = (hasSkill(src, 'killGuardFirst') && !!tgt.equip.armor) || (el === 'thunder' && !!tgt.equip.armor);
  // เตียวเหียน: the first strike of the turn also makes the target discard on a hit
  let tag: string | undefined;
  if (src.duo === 'hong' && hasSkill(src, 'twinPillars') && !used(src.turnUsed, 'hongFirst')) {
    src.turnUsed.push('hongFirst');
    tag = 'hong';
  }
  // เกียงอุย's แสร้งสวามิภักดิ์: the first strike of his next turn on that player can't be guarded
  let feigned = false;
  if (src.feign?.armed && src.feign.on === tgt.id && s.players[s.current]?.id === src.id) {
    src.feign = undefined;
    feigned = true;
  }
  noteDeed(s, src.id, tgt.id, 'attack');
  const rebelBone = boneActive(s, src);
  const hulao = twoGuards(s, src);
  const twoName = rebelBone && !hasSkill(src, 'hulao') ? 'กระดูกกบฏ' : rageHalberd(src) ? 'ทวนกรีดนภา' : 'ศึกด่านหูเหลา';
  const elName = el === 'fire' ? ' 🔥 ไฟ' : el === 'thunder' ? ' ⚡ ไฟฟ้า' : '';
  fx(s, { kind: 'strike', from: src.id, to: tgt.id, gear: weaponOf(src)?.def, el });
  log(
    s,
    `⚔ ${who(src)} โจมตี${elName} ${who(tgt)}${opts.note ? ` (${opts.note})` : ''}${hulao ? ` — ${twoName}: ต้องตั้งรับ 2 ใบ` : ''}${poison ? ' 🧪 ยาพิษ +1 ดาเมจ' : ''}${extra ? ` 💢 ${extras.join(', ')} +${extra} ดาเมจ` : ''}`,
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
    noArmor: noArmor || undefined,
    heartOnly: opts.heartOnly || undefined,
    unguardable: feigned || undefined,
    pre: opts.pre,
    tag,
    el,
  });
  if (feigned) log(s, `🎭 ${who(src)} แสร้งสวามิภักดิ์: การโจมตีนี้ ${who(tgt)} ตั้งรับไม่ได้`);
  if (tgt.hp === 1 && hasSkill(tgt, 'cultivation') && tgt.id !== src.id) drawLog(s, tgt, 1, 'ตบะแก่กล้า:');
  if (hasSkill(tgt, 'charmCity') && !isFemale(src) && tgt.id !== src.id) gainTok(s, tgt, 1, `เสน่ห์ล่มเมือง (${who(src)} โจมตี)`);
  // กวนอูเทพ's ง้าวมังกรเขียวผ่าฟ้า: 3 qi make this strike unguardable
  if (hasSkill(src, 'qiGlaive') && tok(src) >= 3 && !feigned && tgt.id !== src.id) choice(s, 'qiUnguard', src.id, { tgt: tgt.id });
  // pushed after the need, so these come first
  if (hasSkill(tgt, 'chencang') && far) {
    if (usable(src).length) choice(s, 'chencangPay', src.id, { tgt: tgt.id });
    else {
      const need = s.stack[s.stack.length - 1];
      if (need.t === 'need') need.cancelled = true;
      log(s, `🏯 ป้อมตันฉาง: ${who(src)} ไม่มีการ์ดจ่าย การโจมตีไม่มีผล`);
    }
  }
  // นางเจ๋าสี's ภัยแห่งความงาม: a man pays a card, or the strike does nothing
  if (hasSkill(tgt, 'beautyBane') && !isFemale(src) && src.id !== tgt.id) {
    if (usable(src).length) choice(s, 'forceDiscard', src.id, { count: 1, why: 'ภัยแห่งความงาม', zone: 'usable' });
    else {
      const need = s.stack[s.stack.length - 1];
      if (need.t === 'need') need.cancelled = true;
      log(s, `🌸 ภัยแห่งความงาม: ${who(src)} ไม่มีการ์ดจ่าย การโจมตีไม่มีผล`);
    }
  }
  if (opts.quota && hasSkill(src, 'trident') && !used(src.turnUsed, 'trident') && usable(src).length) choice(s, 'trident', src.id, { tgt: tgt.id });
  // เตียวคับ with two swords picks whose effect this strike uses
  if (src.equip.weapon && src.equip.weapon2) choice(s, 'pickSword', src.id, { tgt: tgt.id });
  else weaponOnLaunch(s, src, tgt);
}

/** อุยเอี๋ยน's กระดูกกบฏ: on while he has the lowest HP. */
function boneActive(s: GameState, src: Player) {
  return hasSkill(src, 'rebelBone') && s.players.every((x) => !x.alive || x.id === src.id || x.hp > src.hp);
}

/** ลิโป้เทพ's ทวนกรีดนภา: two guards to stop him while he holds 2 rage or more. */
const rageHalberd = (p: Player) => hasSkill(p, 'skyHalberd') && tok(p) >= 2;

/** Do this player's strikes take two guards? */
function twoGuards(s: GameState, src: Player) {
  return hasSkill(src, 'hulao') || boneActive(s, src) || rageHalberd(src);
}

/** Weapons that act as the strike goes out (pushed after the need, so they happen first). */
function weaponOnLaunch(s: GameState, src: Player, tgt: Player) {
  const w = weaponOf(src)?.def;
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
  const w = weaponOf(src);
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
    log(s, `🩸 การโจมตีนี้ตั้งรับไม่ได้ — ตั้งรับและเกราะช่วยไม่ได้`);
    return failNeed(s, task);
  }
  // skills that step in against a strike, offered once before anyone answers it
  if (isStrike && task.need === 'guard' && !task.offered) {
    task.offered = true;
    const table = tableFor(s);
    // เสียวเกี้ยว's ความงามล่มเมือง: the strike moves to someone in the attacker's range
    if (hasSkill(p, 'beautyRuin') && !used(p.roundUsed, 'beautyRuin') && usable(p).length && alivePlayers(s).some((x) => x.id !== p.id && x.id !== src.id && inRange(table, src, x.id))) {
      choice(s, 'beautyRuin', p.id, { src: src.id });
    }
    // กวนอูเทพ: 2 qi stand in for a guard
    if (hasSkill(p, 'qiGlaive') && tok(p) >= 2 && !task.heartOnly) choice(s, 'qiGuard', p.id, { src: src.id });
    // เตียวคับ's ดาบคู่ครบมือ: drop a sword to parry, then strike back
    if (hasSkill(p, 'swordPair') && p.equip.weapon && p.equip.weapon2 && src.id !== p.id) choice(s, 'parry', p.id, { src: src.id });
    // โจหยิน's ช่วยงูกิม: guard for someone next to him
    const cr = holders(s, 'rescueNiuJin').find(
      (x) => x.id !== p.id && x.id !== src.id && !used(x.roundUsed, 'rescueNiuJin') && distance(table, x.id, p.id) <= 1 && usable(x).some((c) => answersPrompt(x, 'guard', c, undefined, undefined, task.heartOnly)),
    );
    if (cr) choice(s, 'rescueGuard', cr.id, { tgt: p.id });
    if (s.stack[s.stack.length - 1] !== task) return;
  }
  if (task.need === 'guard' && !task.armorChecked) {
    task.armorChecked = true;
    // เกราะหนังแรด stops strikes only: arrows from a volley go straight past it
    const armor = task.aoe ? undefined : p.equip.armor;
    if (armor?.def === 'rhinoArmor' && task.heartOnly) {
      log(s, `🗡️ ซ่อนกระบี่: เกราะของ ${who(p)} ไม่มีผล ต้องใช้การ์ดตั้งรับ ♥ เท่านั้น`);
    } else if (armor?.def === 'rhinoArmor') {
      if (task.noArmor) {
        log(s, `${who(src)} ฆ่าองครักษ์ก่อน: เกราะของ ${who(p)} ไม่มีผล`);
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
  // Sun Quan as ruler may ask other Wu generals to guard for him.
  if (isStrike && task.need === 'guard' && hasSkill(p, 'navalGuard')) {
    task.helpers = (task.helpers ?? fromCurrent(s).filter((x) => x.id !== p.id && kingdomOf(x) === 'wu').map((x) => x.id)).filter((id) => getPlayer(s, id).alive);
    if (task.helpers.length) {
      task.helpAsk ??= newAsk(s);
      s.prompt = { player: task.helpers[0], kind: 'guard', about: p.id, group: [...task.helpers], ask: task.helpAsk, reason: `ทัพเรือคุ้มกัน: ${who(p)} ขอให้คุณใช้ตั้งรับแทน` };
      return;
    }
  }
  // Always ask, card or not: skipping the question would tell everyone this player has no answer.
  const prompt = needPrompt(s, task, p, src);
  s.prompt = prompt;
  if (task.pre?.length) {
    // already answered when everyone was asked at once
    const pre = [task.pre.shift()!].flat();
    try {
      respond(s, p, pre);
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
      task.pre = undefined;
      s.prompt = prompt; // that card is gone by now: ask again
    }
  }
}

/** The question "guard or strike, or be hit". */
function needPrompt(s: GameState, task: Extract<Task, { t: 'need' }>, p: Player, src: Player): Prompt {
  const isStrike = task.via === 'strike';
  const alt = task.need === 'guard' && !task.heartOnly ? thickSkinAlt(p) : undefined;
  const prompt: Prompt = { player: p.id, kind: task.need, reason: needReason(task, task.left ?? 1), alt };
  if (task.heartOnly) {
    prompt.heartOnly = true;
    prompt.reason += ' (ซ่อนกระบี่: ต้องใช้การ์ดตั้งรับ ♥ เท่านั้น)';
  } else if (isStrike && task.need === 'guard' && hasSkill(p, 'willowBridge') && !used(p.roundUsed, 'willowBridge') && kingdomOf(src) !== 'wu') {
    prompt.guardAlso = 'red';
    prompt.reason += ' (สะพานต้นหลิว: ใช้การ์ดสีแดงแทนได้)';
  } else if (task.need === 'guard' && hasSkill(p, 'riverDance') && s.players[s.current]?.id !== p.id) {
    prompt.guardAlso = 'club';
    prompt.reason += ' (ระบำริมน้ำ: ใช้การ์ด ♣ แทนได้)';
  }
  return prompt;
}

function failNeed(s: GameState, task: Extract<Task, { t: 'need' }>) {
  pop(s);
  s.stack.push({ t: 'damage', src: task.src, tgt: task.who, n: task.dmg, via: task.via, noArmor: task.noArmor, tag: task.tag, el: task.el, cards: task.cards?.length ? task.cards : task.card ? [task.card] : undefined });
}

/** The attack was fended off by guard cards or armor. */
function blockSucceeded(s: GameState, task: Extract<Task, { t: 'need' }>) {
  const p = getPlayer(s, task.who);
  const src = getPlayer(s, task.src);
  if (task.need === 'guard' && p.alive && hasSkill(p, 'breakthrough')) drawLog(s, p, 1, 'ทะลวงทัพ (ตั้งรับสำเร็จ)');
  if (task.via === 'strike' && src.alive && src.id !== p.id && hasSkill(src, 'gatherQi')) gainTok(s, src, 1, 'สั่งสมปราณ (การโจมตีถูกตั้งรับ)');
  if (task.need === 'guard' && p.alive && inKun(p)) gainTok(s, p, 1, 'ร่างคุน (ตั้งรับได้)');
  if (task.via === 'strike' && src.alive && src.id !== p.id && inKun(src)) gainTok(s, src, 1, 'ร่างคุน (การโจมตีถูกตั้งรับ)');
  // แฮหัวเอี๋ยน's สวนกลับ
  if (task.via === 'strike' && src.alive && p.alive && src.id !== p.id && hasSkill(p, 'counterStrike') && usable(p).some((c) => matchFilter(c, 'strike'))) {
    choice(s, 'counter', p.id, { tgt: src.id, key: 'counterStrike' });
  }
  // ลิโป้เทพ's ทวนกรีดนภา: strike straight back, once a round at each player
  if (task.via === 'strike' && task.need === 'guard' && src.alive && p.alive && src.id !== p.id && hasSkill(p, 'skyHalberd') && tok(p) >= 1 && !used(p.roundUsed, `rageCounter:${src.id}`)) choice(s, 'rageCounter', p.id, { tgt: src.id });
  // เกียงอุย's ทัพเหนือ: a guarded strike while armed earns a token
  if (task.via === 'strike' && src.alive && hasSkill(src, 'northernAdvance') && weaponOf(src) && (src.tokens ?? 0) < 3) {
    src.tokens = (src.tokens ?? 0) + 1;
    log(s, `⭐ ${who(src)} บุกเหนือไม่ลดละ: ได้โทเคนทัพเหนือ (มี ${src.tokens}/3)`);
  }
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
  if (task.via === 'strike' && src.alive && p.alive && weaponOf(src)?.def === 'thunderSword') {
    s.stack.push({ t: 'judge', who: src.id, kind: 'thunderSword', card: null, asked: false, about: p.id });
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
  if (starsStop(task) && tgt.starShield) {
    pop(s);
    log(s, `🌟 ${who(tgt)} ฟ้าคุ้มมังกรหลับ: ไม่ได้รับความเสียหายในรอบนี้`);
    fx(s, { kind: 'guard', to: tgt.id, label: '🌟 ฟ้าคุ้มมังกรหลับ' });
    return;
  }
  if (!task.asked) {
    task.asked = true;
    const by = task.src ? getPlayer(s, task.src) : null;
    // pushed in reverse: asked bottom to top, each checks the damage is still theirs to answer
    if (task.via !== 'loss') {
      // ม้าเท้ง's ม้ารับดาบแทน
      if (hasSkill(tgt, 'horseShield') && hasHorse(tgt) && task.n >= 2) choice(s, 'horseShield', tgt.id, { tgt: tgt.id });
      // เกียงอุย's แสร้งสวามิภักดิ์
      if (task.via === 'strike' && by?.alive && by.id !== tgt.id && hasSkill(tgt, 'feignSurrender') && !used(tgt.roundUsed, 'feignSurrender') && usable(tgt).length) {
        choice(s, 'feignSurrender', tgt.id, { tgt: tgt.id, src: by.id });
      }
      // เล่าเสี้ยน's ขุนนางค้ำบัลลังก์: a Shu general may volunteer
      if (hasSkill(tgt, 'throneProp') && leaderActive(s, tgt) && !used(tgt.roundUsed, 'throneProp')) {
        for (const x of [...fromCurrent(s)].reverse()) if (x.id !== tgt.id && kingdomOf(x) === 'shu') choice(s, 'throneProp', x.id, { tgt: tgt.id });
      }
      // จิวท่าย's ฝ่าวงล้อมช่วยนาย
      const zt = holders(s, 'rescueLord').find((x) => x.id !== tgt.id && !used(x.roundUsed, 'rescueLord') && distance(tableFor(s), x.id, tgt.id) <= 1);
      if (zt) choice(s, 'rescueLord', zt.id, { tgt: tgt.id });
    }
    if (task.via !== 'loss' && kingdomOf(tgt) === 'shu') {
      const lb = holders(s, 'shoulder').find((x) => x.id !== tgt.id && leaderActive(s, x) && !used(x.roundUsed, 'shoulder'));
      if (lb) choice(s, 'shoulder', lb.id, { tgt: tgt.id, n: task.n });
    }
    if (task.via !== 'loss') {
      // เล่าปี่เทพ's มังกรหยกพิทักษ์ (1 sword: −1 damage to anyone)
      for (const lb of holders(s, 'jadeSwords')) if (jadeAvail(s, lb) >= 1) choice(s, 'jade1', lb.id, { tgt: tgt.id, n: task.n });
      // โจโฉเทพ's ยอมให้ข้าทรยศคนทั้งโลก
      if (hasSkill(tgt, 'betrayWorld') && tok(tgt) >= 3 && alivePlayers(s).some((x) => x.id !== tgt.id && inRange(tableFor(s), tgt, x.id))) choice(s, 'betrayWorld', tgt.id, { tgt: tgt.id });
      // เตียวเสี้ยนเทพ's เก้าหางเก้าชีวิต
      if (hasSkill(tgt, 'nineLives') && tok(tgt) >= 3) choice(s, 'nineLives', tgt.id, { tgt: tgt.id });
    }
    return;
  }
  if (task.cancelled) {
    pop(s);
    return;
  }
  const real = getPlayer(s, task.tgt); // Liu Bei may have stepped in
  pop(s);
  const by = task.src ? s.players.find((x) => x.id === task.src) : undefined;
  if (task.via !== 'loss' && by && by.id !== real.id && kingdomOf(by) === 'shu' && hasSkill(real, 'warmWine')) {
    task.n++;
    log(s, `⚖️ ${who(real)} เหล้ายังอุ่น: ดาเมจจากขุนพลจ๊ก +1`);
  }
  // โจมตีไฟ burns a rattan shield: +1
  if (task.el === 'fire' && real.equip.armor?.def === 'rattan' && !task.noArmor && !(by && ignoresArmor(by))) {
    task.n++;
    log(s, `🔥 โล่หวายของ ${who(real)} ติดไฟ: ดาเมจไฟ +1`);
    fx(s, { kind: 'gear', to: real.id, gear: 'rattan', label: 'โล่หวายติดไฟ! +1', good: false });
  }
  if (task.via === 'tactic' && hasSkill(real, 'holdCity') && equipCards(real).length >= 2) {
    task.n--;
    log(s, `🏯 ${who(real)} ไม่ทิ้งเมือง: ดาเมจจากกลยุทธ์ −1`);
    if (task.n <= 0) return;
  }
  if (real.escorted && task.via !== 'loss') {
    const cd = s.players.find((x) => x.id === real.escorted);
    real.escorted = undefined;
    task.n--;
    log(s, `🛡️ จัดทัพคุ้มกัน${cd ? `ของ ${who(cd)}` : ''}: ดาเมจที่ ${who(real)} ได้รับ −1`);
    if (task.n <= 0) return;
  }
  if (task.n > 1 && hasSkill(real, 'hundredWounds') && real.hp <= 2) {
    log(s, `⭐ ${who(real)} แผลนับร้อย: ดาเมจเหลือ 1`);
    task.n = 1;
  }
  if (task.n > 1 && inKun(real) && task.via !== 'loss') {
    task.n--;
    log(s, `🐋 ${who(real)} ร่างคุน: ดาเมจ −1 (เหลือ ${task.n})`);
  }
  if (task.n > 1 && real.horseCap) {
    log(s, `🐎 ${who(real)} ม้ารับดาบแทน: ดาเมจเหลือ 1`);
    task.n = 1;
  }
  if (task.via === 'strike' && task.n > 1 && real.equip.armor?.def === 'ironShield') {
    const by = task.src ? getPlayer(s, task.src) : null;
    if (task.noArmor) {
      log(s, `ฆ่าองครักษ์ก่อน: โล่เหล็กของ ${who(real)} ไม่มีผล`);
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
  fx(s, { kind: 'damage', from: task.src ?? undefined, to: real.id, label: `-${task.n}`, el: task.el });
  const src = task.src ? getPlayer(s, task.src) : null;
  log(s, `💥 ${who(real)} เสียพลังชีวิต ${task.n} หน่วย${task.el === 'fire' ? ' (ไฟ)' : task.el === 'thunder' ? ' (ไฟฟ้า)' : ''}${src ? ` จาก ${who(src)}` : ''} (เหลือ ${real.hp})`);
  // fire / lightning spreads along chains once this damage is over
  spreadChains(s, real, task.el, task.src);
  s.stack.push({ t: 'afterDamage', src: task.src, tgt: real.id, n: task.n, via: task.via, stage: 0, duel: task.duel, tag: task.tag, el: task.el, cards: task.cards });
  if (real.hp <= 0) s.stack.push({ t: 'dying', who: real.id, src: task.src, stage: 0 });
}

function stepAfterDamage(s: GameState, task: Extract<Task, { t: 'afterDamage' }>) {
  const tgt = getPlayer(s, task.tgt);
  const src = task.src ? getPlayer(s, task.src) : null;
  const fromOther = !!src && src.id !== tgt.id;
  if (task.stage === 3) {
    // what the wounded and the onlookers may do about it (stages 3 to 6) is asked in one go
    const base = s.stack.length;
    const asks = [3, 4, 5, 6].map((stage) => {
      afterDamageStage(s, { ...task, stage }, tgt, src, fromOther);
      return s.stack.splice(base);
    });
    for (const q of asks.reverse()) s.stack.push(...q);
    task.stage = 7;
    return;
  }
  afterDamageStage(s, task, tgt, src, fromOther);
}

function afterDamageStage(s: GameState, task: Extract<Task, { t: 'afterDamage' }>, tgt: Player, src: Player | null, fromOther: boolean) {
  switch (task.stage++) {
    case 0: // things that happen to the one who got hurt
      if (!tgt.alive) return;
      if (hasSkill(tgt, 'hero')) drawLog(s, tgt, task.n, 'วีรบุรุษยุคทมิฬ');
      if (hasSkill(tgt, 'seeThrough') && task.via === 'tactic') drawLog(s, tgt, 1, 'รู้ทันกลศึก');
      if (hasSkill(tgt, 'rage')) tgt.rageNext = true;
      if (hasSkill(tgt, 'recommend')) choice(s, 'recommend', tgt.id);
      if (hasSkill(tgt, 'rebirth')) dealForms(s, tgt, 1); // จอเจ๋า's เกิดใหม่
      // ขุนพลเทพ
      if (hasSkill(tgt, 'darkReign')) {
        gainTok(s, tgt, task.n, 'ทมิฬครองแผ่นดิน');
        if (tok(tgt) >= 3 && task.cards?.length) {
          const got = task.cards.map((id) => s.discard.findIndex((c) => c.id === id)).filter((i) => i >= 0).sort((a, b) => b - a).map((i) => s.discard.splice(i, 1)[0]);
          if (got.length) {
            tgt.hand.push(...got);
            log(s, `⚜️ ${who(tgt)} ทมิฬครองแผ่นดิน: เก็บ ${got.map(cardLabel).join(', ')} เข้ามือ`);
          }
        }
      }
      if (hasSkill(tgt, 'fallenStar') && task.via !== 'loss' && task.n > 1) gainStars(s, tgt, 1, 'ดาวตกเติมโคม');
      if (hasSkill(tgt, 'jadeThrone')) gainTok(s, tgt, 1, 'บัลลังก์มังกรหยก');
      if (inKun(tgt)) gainTok(s, tgt, 1, 'ร่างคุน (ได้รับความเสียหาย)');
      if (hasSkill(tgt, 'warriorPride') && task.via !== 'loss') gainTok(s, tgt, 1, 'ศักดิ์ศรีอันดับหนึ่ง (ได้รับดาเมจ)');
      // บู๊ขิวเขียม's ทัพลับ grows whenever the ruler is hurt
      if (tgt.role === 'ruler') {
        for (const g of holders(s, 'secretArmy')) {
          if (g.plans.filter((c) => c.orig).length >= 3) continue;
          const top = topCard(s);
          if (!top) break;
          s.deck.pop();
          g.plans.push({ ...top, orig: top.def, def: 'secretArmy' });
          log(s, `🔵 ${who(g)} ทัพลับ: วางการ์ดคว่ำไว้ 1 ใบ (มี ${g.plans.filter((c) => c.orig).length}/3)`);
        }
      }
      return;
    case 1: // the one who dealt it
      if (src && task.via !== 'loss' && kingdomOf(src) === 'shu') {
        const bro = ['guanyu', 'zhangfei', 'guanyugod'].includes(src.general);
        for (const lb of holders(s, 'swornBrothers')) gainTok(s, lb, bro ? 2 : 1, `สามพี่น้องร่วมสาบาน (${who(src)} ทำดาเมจ)`);
      }
      if (src && fromOther && src.alive && task.via !== 'loss') {
        if (hasSkill(src, 'gatherQi')) gainTok(s, src, 1, 'สั่งสมปราณ (ทำดาเมจ)');
        if (hasSkill(src, 'warriorPride')) gainTok(s, src, 1, 'ศักดิ์ศรีอันดับหนึ่ง (ทำดาเมจ)');
      }
      if (src && fromOther && src.alive && hasSkill(src, 'meiwu') && task.via !== 'loss' && src.gold < MAX_GOLD) {
        src.gold++;
        log(s, `🪙 ${who(src)} คลังเหมยอู๋: ได้ทองคำ 1 (มี ${src.gold})`);
      }
      if (src && fromOther && src.alive && task.via !== 'loss') {
        if (hasSkill(src, 'warmWine') && src.turnUsed.filter((x) => x === 'warmWine').length < 2) {
          src.turnUsed.push('warmWine');
          drawLog(s, src, 1, 'เหล้ายังอุ่น');
        }
        if (hasSkill(src, 'shortBlade') && !src.equip.weapon && !src.equip.weapon2) drawLog(s, src, 1, 'ดาบสั้นฝ่าหิมะ');
      }
      if (src && fromOther && src.alive && task.duel && hasSkill(src, 'filialHero')) drawLog(s, src, 2, 'วีรชนกตัญญู (ชนะท้าประลอง)');
      if (task.via === 'tactic') {
        for (const w of holders(s, 'warnedIgnored')) {
          if (w.id === tgt.id || used(w.turnUsed, 'warnedIgnored')) continue;
          w.turnUsed.push('warnedIgnored');
          drawLog(s, w, 1, 'เตือนแล้วไม่ฟัง');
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
        if (inPeng(src)) drawLog(s, src, 1, 'ร่างเผิง (โจมตีโดน):');
        if (tgt.alive && hasSkill(src, 'greatAxe') && (tgt.equip.weapon || tgt.equip.armor) && !vaulted(tgt)) choice(s, 'greatAxe', src.id, { tgt: tgt.id });
        // ลิบอง's ยึดเมืองไม่ทันตั้งตัว
        if (tgt.alive && hasSkill(src, 'surpriseCapture') && !used(src.turnUsed, 'surpriseCapture') && strippable(tgt).length) {
          src.turnUsed.push('surpriseCapture');
          choice(s, 'surpriseCapture', src.id, { tgt: tgt.id });
        }
        // เตียวเหียน: the target of his first strike discards a card too
        if (tgt.alive && task.tag === 'hong' && usable(tgt).length) choice(s, 'forceDiscard', tgt.id, { count: 1, why: 'เตียวเหียน (สองเสาหลักแห่งง่อ)', zone: 'usable', by: src.id });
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
      // สุมาอี้เทพ's หมาป่าเหลียวหลัง
      if (tgt.alive && src?.alive && fromOther && task.via !== 'loss' && hasSkill(tgt, 'wolfLook') && tok(tgt) >= 3 && exposed(src).length) {
        choice(s, 'wolfLook', tgt.id, { src: src.id });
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
  if (!p.alive || p.hp > 0) {
    pop(s);
    if (p.alive && task.stage > 0 && hasSkill(p, 'nearDeath')) drawLog(s, p, 1, 'เฉียดตายไม่หวั่น (รอดจากความตาย):');
    return;
  }
  if (task.noSave) {
    // เบ้งเฮ็ก without a token: nothing else can bring him back
    pop(s);
    kill(s, p, task.src);
    return;
  }
  switch (task.stage) {
    case 0:
      task.stage++;
      log(s, `⚠ ${who(p)} ใกล้ตาย!`);
      if (hasSkill(p, 'nearDeath')) {
        const had = p.hand.length;
        drawLog(s, p, 1, 'เฉียดตายไม่หวั่น:');
        const got = p.hand[had];
        if (got && isRed(got)) {
          p.hp++;
          fx(s, { kind: 'heal', to: p.id, label: '+1' });
          log(s, `🔵 ${who(p)} จั่วได้ ${cardLabel(got)} สีแดง ฟื้นพลังชีวิต 1 หน่วย (→ ${p.hp})`);
        }
      }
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
      } else if (hasSkill(p, 'phoenixRebirth') && !used(p.gameUsed, 'phoenixRebirth') && tok(p) >= 1) {
        choice(s, 'phoenixRebirth', p.id);
      } else if (hasSkill(p, 'tyrantUndying') && tok(p) >= 6) {
        choice(s, 'tyrantUndying', p.id, { src: task.src });
      } else if (hasSkill(p, 'sevenCaptures')) {
        if ((p.tokens ?? 0) > 0) {
          p.tokens = (p.tokens ?? 0) - 1;
          p.hp = 1;
          fx(s, { kind: 'heal', to: p.id, label: '1' });
          log(s, `⚖️ ${who(p)} เจ็ดจับเจ็ดปล่อย: ทิ้งโทเคนปล่อยตัว (เหลือ ${p.tokens}) พลังชีวิตกลับมาเป็น 1 หน่วย`);
        } else {
          task.noSave = true;
          log(s, `⚖️ ${who(p)} เจ็ดจับเจ็ดปล่อย: ไม่มีโทเคนเหลือ — ช่วยชีวิตด้วยวิธีอื่นไม่ได้`);
        }
      }
      return;
    case 1:
    case 2:
      task.stage = 3;
      if (kingdomOf(p) === 'shu') {
        const lb = holders(s, 'peachOath').find((x) => !used(x.roundUsed, 'peachOath') && usable(x).length >= 2);
        if (lb) choice(s, 'peachOath', lb.id, { who: p.id });
      }
      if (hasSkill(p, 'flee') && !used(p.gameUsed, 'flee') && equipCards(p).length > 0) choice(s, 'flee', p.id);
      return;
    case 3: {
      task.stage++;
      const by = task.src ? getPlayer(s, task.src) : null;
      if (by?.alive && by.id !== p.id && hasSkill(p, 'headless') && usable(p).some((c) => matchFilter(c, 'strike'))) {
        choice(s, 'counter', p.id, { tgt: by.id, key: 'headless' });
      }
      // อิ๋วกิ๊ด's วิญญาณหลอกหลอน: the killer judges; ♠ costs them 2 HP
      if (by?.alive && by.id !== p.id && hasSkill(p, 'haunt')) {
        log(s, `👻 ${who(p)} วิญญาณหลอกหลอน: ${who(by)} ต้องเปิดตัดสิน`);
        s.stack.push({ t: 'judge', who: by.id, kind: 'haunt', card: null, asked: false });
      }
      return;
    }
    case 4: {
      task.stage++;
      // asked together with everyone's elixirs, each only while p is still dying
      for (const l of holders(s, 'teacherCare')) {
        if (l.id === p.id) continue;
        drawLog(s, l, 1, `ครูไม่ทิ้งศิษย์ (${who(p)} กำลังจะตาย):`);
        choice(s, 'teacherGive', l.id, { who: p.id });
      }
      for (const k of holders(s, 'yieldOrDie')) if (k.id !== p.id && !used(k.roundUsed, 'yieldOrDie')) choice(s, 'yieldOrDie', k.id, { who: p.id });
      // เล่าปี่เทพ's ประทานพรมังกรหยก in place of an elixir
      for (const lb of holders(s, 'jadeSwords')) if (jadeAvail(s, lb) >= 4) choice(s, 'jadeSave', lb.id, { who: p.id });
      if (kingdomOf(p) === 'wei') {
        for (const d of holders(s, 'guardLord')) if (d.id !== p.id && !used(d.gameUsed, 'guardLord')) choice(s, 'guardLord', d.id, { who: p.id });
      }
      return;
    }
  }
  const asks = elixirAsks(s, task);
  if (asks.length) return askTogether(s, asks);
  pop(s);
  kill(s, p, task.src);
}

function stepDuel(s: GameState, task: Extract<Task, { t: 'duel' }>) {
  const a = getPlayer(s, task.src);
  const b = getPlayer(s, task.tgt);
  if (!a.alive || !b.alive) return pop(s);
  // Always asked (passing loses): skipping would reveal an empty hand of strikes.
  const p = getPlayer(s, task.turnOf);
  s.prompt = { player: p.id, kind: 'strike', reason: task.rage ? `ทวนกรีดนภา: ${p.id === a.id ? `สู้กับ ${who(b)}` : `${who(a)} ท้าสู้`} — ออกการ์ดโจมตี ไม่งั้นรับความเสียหาย 1 หน่วย` : `ท้าประลอง: ทิ้งการ์ดโจมตี ไม่งั้นเสียพลังชีวิต 1 หน่วย` };
  // ลิโป้เทพ may pay with rage instead
  if (task.rage && p.id === a.id && tok(p) >= 1) s.prompt.pay = { label: `💢 ใช้โทสะ 1 อัน (มี ${tok(p)})` };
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
    case 'thunderSword':
      return c.suit === 'spade';
    case 'jadeSeal':
      return c.suit === 'diamond';
    case 'haunt':
      return c.suit !== 'spade';
    case 'southStorm':
      return isRed(c);
  }
}

const JUDGE_NAME: Record<JudgeKind, string> = {
  armor: 'เกราะหนังแรด',
  charm: 'เสน่ห์ยวนใจ',
  lightning: 'ฟ้าผ่า',
  confine: 'กักบริเวณ',
  taiping: 'ไท่ผิงเต้า',
  thunderSword: 'ดาบสายฟ้า',
  jadeSeal: 'ตราหยกแผ่นดิน',
  haunt: 'วิญญาณหลอกหลอน',
  southStorm: 'พายุใหญ่ทะเลใต้',
};

/** What the suit or colour decides, for whoever may change the result. */
const JUDGE_RULE: Record<JudgeKind, string> = {
  armor: 'แดง = กันการโจมตีได้',
  charm: '♥ = ยกเลิกการโจมตี',
  lightning: '♠ = ฟ้าผ่า',
  confine: '♥ = พ้นกักบริเวณ',
  taiping: '♠ = สายฟ้าผ่า',
  thunderSword: '♠ = สายฟ้าผ่า',
  jadeSeal: '♦ = จั่ว 2 ใบ',
  haunt: '♠ = เสียพลังชีวิต 2',
  southStorm: 'ดำ = เสียพลังชีวิต 1 · แดง = ทิ้งการ์ด',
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
  // สุมาอี้เทพ's ลิขิตชะตาฟ้า: 2 stars, choose the result from the top 3
  if (!task.fated) {
    task.fated = true;
    const sy = holders(s, 'fateStars').find((x) => tok(x) >= 2);
    if (sy) {
      choice(s, 'fateStars', sy.id, { who: p.id });
      return;
    }
  }
  // จูกัดเหลียงเทพ's ดาราพลิกชะตาฟ้า: a star of his in place of any result, read by its suit and colour
  if (!task.omen) {
    task.omen = true;
    const zg = holders(s, 'starOmen').find((x) => x.stars?.length);
    if (zg) {
      choice(s, 'starOmen', zg.id, { who: p.id });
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
  switch (task.kind) {
    case 'armor':
      if (good && below?.t === 'need') {
        log(s, `→ เกราะหนังแรดกันการโจมตีได้! (สีแดง)`);
        fx(s, { kind: 'guard', to: p.id, gear: 'rhinoArmor', label: 'เกราะหนังแรดกันการโจมตีได้!' });
        below.blocked = true;
      } else if (below?.t === 'need') {
        // the armor was tried and failed: say so before the guard question comes up
        log(s, `→ เกราะหนังแรดกันการโจมตีไม่ได้ (สีดำ) ต้องใช้การ์ดตั้งรับ`);
        fx(s, { kind: 'gear', to: p.id, gear: 'rhinoArmor', label: 'กันไม่ได้ — ต้องใช้การ์ดตั้งรับ', good: false });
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
        // จูกัดเหลียงเทพ's ดาวตกเติมโคม: a star whenever the lightning card strikes a general, himself included
        for (const x of holders(s, 'fallenStar')) gainStars(s, x, 1, `ดาวตกเติมโคม (ฟ้าผ่า ${who(p)})`);
        s.stack.push({ t: 'damage', src: null, tgt: p.id, n: 2, via: 'tactic', el: 'thunder', cards: [card.id] });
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
        s.stack.push({ t: 'damage', src: p.id, tgt: t.id, n: 1, via: 'tactic', el: 'thunder' });
      } else log(s, `ไท่ผิงเต้า: ไม่ใช่ ♠ — ${who(t)} รอดไป`);
      return;
    }
    case 'thunderSword': {
      const t = task.about ? s.players.find((x) => x.id === task.about) : undefined;
      if (!t?.alive) return;
      if (good) {
        log(s, `⚡ ดาบสายฟ้า: ฟ้าผ่า ${who(t)}!`);
        s.stack.push({ t: 'damage', src: p.id, tgt: t.id, n: 1, via: 'strike', el: 'thunder' });
      } else log(s, `ดาบสายฟ้า: ไม่ใช่ ♠ — ไม่เกิดผล`);
      return;
    }
    case 'jadeSeal':
      if (good && p.alive) drawLog(s, p, 2, 'ตราหยกแผ่นดิน (ได้ ♦)');
      else log(s, `ตราหยกแผ่นดิน: ไม่ใช่ ♦`);
      return;
    case 'haunt':
      if (!good && p.alive) {
        log(s, `👻 วิญญาณหลอกหลอน: ได้ ♠ — ${who(p)} เสียพลังชีวิต 2 หน่วย`);
        s.stack.push({ t: 'damage', src: null, tgt: p.id, n: 2, via: 'loss' });
      } else log(s, `วิญญาณหลอกหลอน: ไม่ใช่ ♠ — ${who(p)} รอดไป`);
      return;
    case 'southStorm':
      if (!p.alive) return;
      if (good) {
        log(s, `🌊 พายุใหญ่ทะเลใต้: ${who(p)} ได้สีแดง ต้องทิ้งการ์ด 1 ใบ`);
        if (exposed(p).length) {
          // below the judgments still to come, so everyone who must discard chooses at the same time
          let i = s.stack.length;
          for (let t = s.stack[i - 1]; i > 0 && t?.t === 'judge' && t.kind === 'southStorm'; t = s.stack[i - 1]) i--;
          s.stack.splice(i, 0, { t: 'choice', key: 'forceDiscard', who: p.id, data: { count: 1, why: 'พายุใหญ่ทะเลใต้', zone: 'usable', by: task.by } });
        }
      } else {
        log(s, `⚡ พายุใหญ่ทะเลใต้: ${who(p)} ได้สีดำ ถูกสายฟ้าผ่า!`);
        s.stack.push({ t: 'damage', src: task.by ?? null, tgt: p.id, n: 1, via: 'loss', el: 'thunder' });
      }
      return;
  }
}

function passLightning(s: GameState, from: Player, card: Card) {
  const n = s.players.length;
  for (let i = 1; i < n; i++) {
    const next = s.players[(from.seat + i) % n];
    if (!next.alive) continue;
    if (next.delayed.some((c) => kindOf(c) === 'lightning')) continue;
    next.delayed.unshift(card);
    log(s, `⚡ ฟ้าผ่าเคลื่อนไปหา ${who(next)}`);
    fx(s, { kind: 'move', from: from.id, to: next.id, label: 'ฟ้าผ่า', tactic: 'lightning' });
    return;
  }
  // everyone else has one already: it stays, and comes down again on this player's next turn
  if (!from.alive) return void s.discard.push(card);
  from.delayed.unshift(card);
  log(s, `⚡ ไม่มีใครรับฟ้าผ่าต่อได้ ฟ้าผ่ายังอยู่หน้า ${who(from)} รอตัดสินใหม่เทิร์นถัดไป`);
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
    task.ask = newAsk(s);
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
    task.ask = newAsk(s);
  }
  task.waiting = task.waiting.filter((id) => getPlayer(s, id).alive);
  const src = getPlayer(s, task.src);
  if (task.waiting.length) {
    const need = task.kind === 'barbarian' ? 'strike' : 'guard';
    const strikes = task.kind === 'strikes';
    const total = task.two ? 2 : 1;
    const what = task.kind === 'volley' || task.kind === 'barbarian' ? `${CARD_DEFS[task.kind].name} ของ ${who(src)}!` : strikes ? `${who(src)} โจมตีคุณ! (${task.note})` : `${task.note} ของ ${who(src)}!`;
    const reason = `${what} ${strikes ? 'ใช้' : 'ทิ้ง'}${CARD_DEFS[need].name} ไม่งั้นเสียพลังชีวิต 1 หน่วย`;
    askTogether(
      s,
      task.waiting.map((id) => {
        const done = task.answers[id] ?? [];
        const p = getPlayer(s, id);
        const prompt = needPrompt(s, { t: 'need', who: id, need, src: src.id, dmg: 1, via: strikes ? 'strike' : 'tactic', armorChecked: true, total, left: total - done.length, reason }, p, src);
        return { who: id, prompt: { ...prompt, ask: task.again?.[id] ?? task.ask, taken: done.length ? done.flat() : undefined } };
      }),
    );
    return;
  }
  pop(s);
  // hand each answer to that player's own hit, which then plays out in turn order
  for (const t of s.stack) {
    if (t.t === 'effect' && t.eff.kind === task.kind && t.eff.src === task.src && t.eff.tgt) t.pre ??= task.answers[t.eff.tgt];
    else if (task.kind === 'sweep' && t.t === 'need' && t.src === task.src) t.pre ??= task.answers[t.who];
    else if (task.kind === 'strikes' && t.t === 'later' && t.src === task.src && t.note === task.note) t.pre ??= task.answers[t.tgt];
  }
}

/** Push an effect with a nullify window above it. */
function pushEffect(s: GameState, eff: EffectInfo, label: string, card?: Card) {
  s.stack.push({ t: 'effect', eff, card });
  s.stack.push({ t: 'window', eff, label, idx: 0, cancelled: false, skip: eff.src });
}

/** Using a tactic (from a card or a skill). Pushes everything it does. */
/** suit: the suit of the card used as the tactic (ลกเจ๊ก's ตอบวาทะ answers in the same suit). */
function useTactic(s: GameState, me: Player, kind: CardKind, target: Player | undefined, card: Card | null, suit?: Suit) {
  suit ??= card?.suit;
  const name = CARD_DEFS[kind]?.name ?? kind;
  fx(s, { kind: 'tactic', from: me.id, to: (target ?? me).id, label: name, tactic: kind });
  if (kind === 'lightning') {
    // nullify only now, while it is being laid down; at judgment it can't be stopped
    pushEffect(s, { kind, src: me.id, tgt: me.id, place: true }, `${name} ของ ${who(me)}`, card!);
  } else if (kind === 'confine') {
    noteDeed(s, me.id, target!.id, 'attack');
    pushEffect(s, { kind, src: me.id, tgt: target!.id, place: true }, `${name} ของ ${who(me)} ต่อ ${who(target!)}`, card!);
    onTargeted(s, me, target!, kind, suit);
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
      case 'chains':
        // pick who to chain (or recast it)
        choice(s, 'chainsPick', me.id, { card: card?.id });
        break;
      default:
        log(s, `${who(me)} ใช้${name} กับ ${who(target!)}`);
        if (kind === 'alliance') noteDeed(s, me.id, target!.id, 'help');
        else noteDeed(s, me.id, target!.id, 'attack');
        pushEffect(s, { kind, src: me.id, tgt: target!.id, cardId: card?.id }, `${name} ของ ${who(me)} ต่อ ${who(target!)}`);
        onTargeted(s, me, target!, kind, suit);
    }
  }
  afterTacticUsed(s, me, kind);
}

/** Someone else's tactic names this player as its target. */
function onTargeted(s: GameState, src: Player, tgt: Player, kind: CardKind, suit?: Suit) {
  if (tgt.id === src.id || !tgt.alive) return;
  if (hasSkill(tgt, 'charmCity') && !isFemale(src)) gainTok(s, tgt, 1, `เสน่ห์ล่มเมือง (${who(src)} ใช้กลยุทธ์)`);
  if (tgt.hp === 1 && hasSkill(tgt, 'cultivation')) drawLog(s, tgt, 1, 'ตบะแก่กล้า:');
  if (hasSkill(tgt, 'survive') && !used(tgt.roundUsed, 'survive') && usable(tgt).length) choice(s, 'survive', tgt.id, { kind, src: src.id });
  // ลกเจ๊ก's ตอบวาทะ: a card of the same suit cancels it
  if (suit && hasSkill(tgt, 'retort') && !used(tgt.roundUsed, 'retort') && usable(tgt).some((c) => c.suit === suit)) choice(s, 'retort', tgt.id, { kind, src: src.id, suit });
  // อองกี๋'s รู้ทันกลศึก: guess the colour of the top card
  if (hasSkill(tgt, 'plotGuess') && !used(tgt.roundUsed, 'plotGuess')) choice(s, 'plotGuess', tgt.id, { kind, src: src.id });
  // the price some generals make others pay first (asked before anything else)
  const pay = (why: string) => {
    if (usable(src).length) choice(s, 'forceDiscard', src.id, { count: 1, why, zone: 'usable' });
    else {
      cancelEffectOn(s, tgt, kind, src.id);
      log(s, `${why}: ${who(src)} ไม่มีการ์ดจ่าย ${CARD_DEFS[kind].name}ไม่มีผล`);
    }
  };
  if (hasSkill(tgt, 'beautyBane') && !isFemale(src)) pay('🌸 ภัยแห่งความงาม');
  if (hasSkill(tgt, 'yijingFort') && tgt.hp <= 2 && (kind === 'raid' || kind === 'sabotage' || kind === 'duel')) pay('⭐ ป้อมอี้จิง');
}

/** Guo Jia draws; Dong Zhuo pays. Runs before the effects resolve. */
function afterTacticUsed(s: GameState, me: Player, kind: CardKind) {
  me.turnUsed.push('tactic');
  if (hasSkill(me, 'strategist') && !used(me.turnUsed, 'strategist')) {
    me.turnUsed.push('strategist');
    drawLog(s, me, 1, 'เสนาธิการ');
  }
  // ลิโป้เทพ pays for tactics that work at once (ยับยั้ง too), before anyone answers them
  if (hasSkill(me, 'noTricks') && !isDelayedKind(kind)) choice(s, 'tricksPay', me.id);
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
    return;
  }
  if (task.cancelled) {
    if (eff.kind === 'lightning') passLightning(s, src, task.card!);
    else if (eff.kind === 'confine') s.discard.push(task.card!);
    const at = [tgt, eff.kind === 'chains' && eff.tgt2 ? getPlayer(s, eff.tgt2) : undefined].filter((x): x is Player => !!x && x.id !== src.id);
    log(s, `🚫 ${CARD_DEFS[eff.kind]?.name ?? ''}${at.length ? ` ต่อ ${at.map(who).join(', ')}` : ''} ถูกยับยั้ง`);
    return;
  }
  switch (eff.kind) {
    case 'chains': {
      const pair = [eff.tgt, eff.tgt2].map((id) => s.players.find((x) => x.id === id));
      const [a, b] = pair;
      // it takes two: with one of them gone or out of reach nothing happens
      if (!a?.alive || !b?.alive || a.fireChain || b.fireChain) {
        const fire = pair.find((x) => x?.alive && x.fireChain);
        log(s, fire ? `⛓️ ${who(fire)} ติดโซ่เพลิงอยู่ โซ่ตรวนไม่มีผล` : '⛓️ โซ่ตรวนไม่มีผล');
        return;
      }
      if (sameChain(s, a.id, b.id)) {
        const alone = release(s, [a.id, b.id]);
        log(s, `⛓️ ${who(a)} และ ${who(b)} ปลดโซ่ตรวน`);
        for (const x of [a, b]) fx(s, { kind: 'gear', to: x.id, label: '⛓️ ปลดโซ่', good: true });
        for (const x of alone) chainFellOff(s, x);
        return;
      }
      bind(s, a.id, b.id);
      const all = chainOf(s, a.id);
      log(s, `⛓️ ${who(a)} ถูกผูกโซ่ตรวนกับ ${who(b)}${all.length > 2 ? ` (โซ่เส้นเดียวกัน: ${all.map((id) => who(getPlayer(s, id))).join(', ')})` : ''}`);
      for (const x of [a, b]) fx(s, { kind: 'gear', to: x.id, label: '⛓️ ติดโซ่ตรวน', good: false });
      return;
    }
    case 'fireRaid': {
      if (!tgt?.alive || !tgt.hand.length) {
        log(s, `🔥 ลอบเผาค่าย: ${tgt ? who(tgt) : ''} ไม่มีการ์ดในมือ ไม่มีผล`);
        return;
      }
      const shown = tgt.hand[randInt(s, tgt.hand.length)];
      log(s, `🔥 ลอบเผาค่าย: ${who(tgt)} เปิด ${cardLabel(shown)} (การ์ด${isRed(shown) ? 'สีแดง' : 'สีดำ'})`);
      fx(s, { kind: 'judge', to: tgt.id, label: 'ลอบเผาค่าย', card: shown, good: true });
      if (src.alive && usable(src).some((c) => isRed(c) === isRed(shown))) choice(s, 'fireRaidPay', src.id, { tgt: tgt.id, red: isRed(shown), card: eff.cardId });
      else log(s, `${who(src)} ไม่มีการ์ดสีเดียวกัน — ไฟไม่ติด`);
      return;
    }
    case 'godStrip':
      if (tgt?.alive && gearOptions(tgt).length) choice(s, 'godStripPick', src.id, { tgt: tgt.id });
      return;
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
      // เขาฮิว's ถูกจับได้: he picks the card he loses, then draws one
      if (hasSkill(tgt, 'caught') && exposed(tgt).length) {
        choice(s, 'caughtPick', tgt.id, { src: src.id, kind: eff.kind });
        return;
      }
      // the user picks: one of the hand cards face down, or a piece of equipment
      const pool = exposed(tgt);
      if (pool.length === 1) takePrey(s, src, tgt, eff.kind, pool[0].id);
      // shuffled, so a card's place says nothing about when it was drawn
      else if (pool.length) choice(s, 'preyPick', src.id, { tgt: tgt.id, kind: eff.kind, order: shuffle(s, tgt.hand.map((c) => c.id)) });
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
        // ask everyone at the same time instead of one after another (rattan holders aren't hit)
        const targets = hit
          .filter((p) => !(p.equip.armor?.def === 'rattan' && !ignoresArmor(src)))
          .filter((p) => !(eff.kind === 'barbarian' && hasSkill(p, 'elephantTroop')))
          .map((p) => p.id);
        if (targets.length) s.stack.push({ t: 'aoeAsk', kind: eff.kind, src: src.id, targets, answers: {} });
        return;
      }
      if (!tgt.alive) return;
      if (eff.kind === 'barbarian' && hasSkill(tgt, 'elephantTroop')) {
        log(s, `${who(tgt)} ทัพช้างหมานอ๋อง: ไม่ได้รับผลจากทัพโจรป่า`);
        return;
      }
      if (tgt.equip.armor?.def === 'rattan') {
        if (!ignoresArmor(src)) {
          log(s, `${who(tgt)} มีโล่หวาย ไม่ได้รับผล`);
          fx(s, { kind: 'guard', to: tgt.id, gear: 'rattan', label: `โล่หวาย: ไม่โดน${CARD_DEFS[eff.kind].name}` });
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
      for (const p of alivePlayers(s)) heal(s, p, 1);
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

const COUNTER_NAME: Record<string, string> = {
  bloodline: 'เลือดเนื้อพ่อแม่',
  vanguard: 'ทัพหน้าวุย',
  headless: 'แม่ทัพหัวขาดไม่จำนน (+1 ดาเมจ)',
  ambush: 'ซุ่มตีอ้วนเซีย',
  counterStrike: 'สวนกลับ',
  heirRegent: 'ทายาทมหาอุปราช',
};
const SUIT_NAME: Record<Suit, string> = { spade: '♠ โพดำ', heart: '♥ โพแดง', club: '♣ ดอกจิก', diamond: '♦ ข้าวหลามตัด' };
const colorOpts = () => [
  { id: 'red', label: '♥♦ สีแดง' },
  { id: 'black', label: '♠♣ สีดำ' },
];

/** The strike (need) a skill is answering: still waiting, not yet fended off. */
function liveNeed(s: GameState, who?: string) {
  const n = topTask(s, 'need');
  if (!n || n.blocked || n.cancelled || (who && n.who !== who)) return undefined;
  return n;
}

/** The damage a skill is answering: still about to land on tgt. */
function liveDamage(s: GameState, tgt: string) {
  const d = topTask(s, 'damage');
  if (!d || d.cancelled || d.tgt !== tgt) return undefined;
  return d;
}

/** The cards จอเจ๋า's forms offer. */
function formOptions(p: Player) {
  return (p.forms ?? []).flatMap((g) => borrowable(g).map((x) => ({ id: `${g}:${x.key}`, label: `${GENERALS[g].name}: ${x.icon} ${x.name}` })));
}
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
        judging: true,
        reason: `ยืมลมตะวันออก: ${who(target)} เปิดตัดสิน${JUDGE_NAME[j.kind]}ได้ ${cardLabel(j.card)} (${judgeGood(j.kind, j.card) ? 'ผลดีต่อเขา' : 'ผลร้ายต่อเขา'}) — เปิดใหม่ไหม?`,
        options: yesNo('ทิ้งแล้วเปิดใหม่', 'ปล่อยไว้'),
      };
    }
    case 'shoulder': {
      const t = getPlayer(s, d.tgt);
      const dmg = liveDamage(s, t.id);
      if (!dmg || used(p.roundUsed, 'shoulder')) return null;
      return { ...base, kind: 'choose', reason: `รับแทนพี่น้อง: ${who(t)} จะเสียพลังชีวิต ${dmg.n} หน่วย — รับแทนแล้วจั่ว 2 ใบไหม?`, options: yesNo('รับแทน', 'ไม่รับ') };
    }
    case 'peachOath': {
      const t = getPlayer(s, d.who);
      if (t.hp > 0 || !t.alive) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 2, optional: true, reason: `คำสาบานสวนท้อ: ทิ้ง 2 ใบเพื่อให้ ${who(t)} กลับมามีพลังชีวิต 1 หน่วย?` };
    }
    case 'flee':
      if (p.hp > 0) return null;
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
    case 'preyPick': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive || !exposed(t).length) return null;
      return {
        ...base,
        kind: 'choose',
        backs: true,
        reason: `${d.kind === 'raid' ? 'ปล้นค่าย' : 'เผาเสบียง'}: เลือกการ์ดของ ${who(t)} ที่จะ${d.kind === 'raid' ? 'ปล้นมาเก็บไว้' : 'เผาทิ้ง'} 1 ใบ`,
        options: [
          ...gearOptions(t).map((o) => ({ ...o, card: t.equip[o.id.slice(3) as keyof typeof t.equip] })),
          ...d.order.map((_: number, i: number) => ({ id: `back:${i}`, label: `การ์ดในมือใบที่ ${i + 1}` })),
        ],
      };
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
    case 'forceDiscard': {
      const pool = d.zone === 'usable' ? usable(p) : d.zone === 'equipAll' ? [...usable(p), ...equipCards(p)] : p.hand;
      if (pool.length === 0) return null;
      const n = Math.min(d.count, pool.length);
      return { ...base, kind: 'cards', zone: d.zone ?? 'hand', filter: 'any', count: n, reason: `${d.why}: เลือกทิ้งการ์ด ${n} ใบ${d.zone === 'equipAll' ? ' (ในมือหรืออุปกรณ์)' : ''}` };
    }
    case 'tricksPay': {
      const opts = [{ id: 'hp', label: 'เสียพลังชีวิต 1 หน่วย' }];
      if (tok(p) >= 1) opts.unshift({ id: 'rage', label: `💢 เสียโทสะ 1 อัน (มี ${tok(p)})` });
      return { ...base, kind: 'choose', reason: 'ไม่ถนัดกลอุบาย: ใช้การ์ดกลยุทธ์ ต้องจ่ายเพิ่ม', options: opts };
    }
    case 'rageCounter': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive || !p.alive || tok(p) < 1) return null;
      return { ...base, kind: 'choose', reason: `ทวนกรีดนภา: คุณตั้งรับได้ ใช้โทสะ 1 อัน (มี ${tok(p)}) โจมตี ${who(t)} กลับทันทีไหม?`, options: [{ id: 'yes', label: '💢 โจมตีกลับ' }, { id: 'no', label: 'ไม่ใช้' }] };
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
    case 'greatAxe': {
      const t = getPlayer(s, d.tgt);
      const opts = stripOptions(t).filter((o) => o.id === 'eq:weapon' || o.id === 'eq:armor');
      if (!opts.length || !t.alive) return null;
      return { ...base, kind: 'choose', reason: `ขวานใหญ่: เลือกอุปกรณ์ที่ ${who(t)} ต้องทิ้ง`, options: opts };
    }
    case 'survive':
      if (!usable(p).length) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, optional: true, reason: `รู้จักเอาตัวรอด: ทิ้งการ์ด 1 ใบ เพื่อไม่ได้รับผลจาก${CARD_DEFS[d.kind as CardKind].name}ของ ${who(getPlayer(s, d.src))}?` };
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
    case 'happyHere': {
      const opts = [{ id: 'draw', label: 'ไม่โจมตีเทิร์นนี้: จั่ว 2 ใบ' }];
      if (p.hp < p.maxHp) opts.unshift({ id: 'heal', label: 'ไม่โจมตีเทิร์นนี้: ฟื้นพลังชีวิต 1 หน่วย' });
      return { ...base, kind: 'choose', reason: 'สุขที่นี่: ประกาศว่าเทิร์นนี้จะไม่ใช้การ์ดโจมตีไหม?', options: [...opts, { id: 'no', label: 'ไม่ประกาศ' }] };
    }
    case 'twinPillars':
      return {
        ...base,
        kind: 'choose',
        reason: 'สองเสาหลักแห่งง่อ: เทิร์นนี้ใครออกหน้า?',
        options: [
          { id: 'hong', label: 'เตียวเหียน (บุก): โจมตีครั้งแรกไม่สนระยะ โดนแล้วเป้าหมายทิ้ง 1 ใบ' },
          { id: 'zhao', label: 'เตียวเจียว (ป้องกัน): กลยุทธ์ที่เจาะจงคุณไม่มีผลจนถึงเทิร์นหน้า' },
        ],
      };
    case 'twinGenerals': {
      const opts = [
        { id: 'yan', label: 'งันเหลียง: โจมตีครั้งแรก +1 ดาเมจ' },
        { id: 'wen', label: 'บุนทิว: โจมตีได้เพิ่ม 1 ครั้ง' },
      ].filter((o) => o.id !== p.duo);
      return { ...base, kind: 'choose', reason: `สองขุนพลแห่งฮอปัก: เทิร์นนี้ใครออกรบ?${p.duo ? ' (ห้ามซ้ำกับเทิร์นก่อน)' : ''}`, options: opts };
    }
    case 'letterGuess': {
      if (!p.letters?.some((c) => c.id === d.card)) return null;
      return { ...base, kind: 'choose', reason: 'จดหมายลับ: ทายสีของการ์ดที่คว่ำอยู่หน้าคุณ (ถูก = เก็บเข้ามือ, ผิด = เสียพลังชีวิต 1 หน่วย)', options: colorOpts() };
    }
    case 'shapeshift': {
      const opts = formOptions(p);
      if (!opts.length) return null;
      // or first, once a turn, throw any of the forms away for as many fresh ones ("swap:0+2" = the first and the third)
      const f = p.forms ?? [];
      const most = used(p.turnUsed, 'shapeshift') ? 0 : generalDeck(s).length;
      const swaps = Array.from({ length: 2 ** f.length - 1 }, (_, m) => f.map((_g, k) => k).filter((k) => ((m + 1) >> k) & 1))
        .filter((ks) => ks.length <= most)
        .map((ks) => ({ id: `swap:${ks.join('+')}`, label: `ทิ้ง ${ks.map((k) => GENERALS[f[k]].name).join(', ')} แล้วสุ่มร่างใหม่ ${ks.length} ใบ` }));
      return { ...base, kind: 'choose', reason: `เวทแปลงกาย: เลือกสกิลจากร่างแปลงมาใช้ (ร่างที่เลือกจะถูกทิ้งไป)${p.borrowed ? ` แทน ${skillDef(p.borrowed.general, p.borrowed.key as SkillKey)?.name} ที่ใช้อยู่` : ''}`, options: [...opts, ...swaps, { id: 'no', label: p.borrowed ? 'ใช้สกิลเดิมต่อ' : 'ไม่ใช้' }] };
    }
    case 'arrange': {
      if (!d.ids) {
        if (d.n <= 1 && !d.bottom) return null;
        ensureDeck(s, d.n);
        d.ids = s.deck.slice(-d.n).reverse().map((c: Card) => c.id);
      }
      const rest = (d.ids as number[]).filter((id) => !(d.placed as number[]).includes(id)).map((id) => s.deck.find((c) => c.id === id)).filter(Boolean) as Card[];
      if (!rest.length) return null;
      s.reveal = { player: p.id, cards: rest };
      const k = (d.placed as number[]).length + 1;
      return {
        ...base,
        kind: 'cards',
        zone: 'reveal',
        filter: 'any',
        count: 1,
        optional: !!d.bottom,
        reason: `${d.why}: เลือกการ์ดใบที่ ${k} จากบนสุดของกอง${d.bottom ? ' (กดข้าม = ใบที่เหลือไปไว้ใต้กอง)' : ''}`,
      };
    }
    case 'feignIllness':
      return {
        ...base,
        kind: 'choose',
        reason: 'ช่วงจั่ว: จั่วปกติ หรือแสร้งป่วย',
        options: [
          { id: 'normal', label: `จั่วปกติ ${d.n} ใบ` },
          { id: 'sick', label: `แสร้งป่วย: จั่ว ${d.n - 1} ใบ คนที่ห่างเกิน 1 โจมตีคุณไม่ได้จนถึงเทิร์นหน้า` },
        ],
      };
    case 'fullHouseTo': {
      const opts = s.players.filter((x) => x.alive && x.id !== p.id).map((x) => ({ id: x.id, label: `มอบให้ ${who(x)}` }));
      return { ...base, kind: 'choose', reason: `แขกเต็มบ้านเหล้าเต็มจอก: มอบการ์ดที่เกินมือ ${d.n} ใบให้ผู้เล่นคนหนึ่งแทนการทิ้งไหม?`, options: [...opts, { id: 'no', label: 'ทิ้งตามปกติ' }] };
    }
    case 'fullHouseGive': {
      const to = getPlayer(s, d.to);
      if (!to.alive || !p.hand.length) return null;
      const n = Math.min(d.n, p.hand.length);
      return { ...base, kind: 'cards', zone: 'hand', filter: 'any', count: n, reason: `แขกเต็มบ้านเหล้าเต็มจอก: เลือกการ์ด ${n} ใบมอบให้ ${who(to)}` };
    }
    case 'pickSword':
      if (!p.equip.weapon || !p.equip.weapon2) return null;
      return {
        ...base,
        kind: 'choose',
        reason: `สองดาบ: การโจมตี ${who(getPlayer(s, d.tgt))} ครั้งนี้ใช้ผลของดาบเล่มไหน?`,
        options: [
          { id: 'weapon', label: CARD_DEFS[p.equip.weapon.def].name },
          { id: 'weapon2', label: CARD_DEFS[p.equip.weapon2.def].name },
        ],
      };
    case 'beautyRuin': {
      const need = liveNeed(s, p.id);
      const src = getPlayer(s, d.src);
      if (!need || !src.alive || !usable(p).length) return null;
      const table = tableFor(s);
      const opts = alivePlayers(s).filter((x) => x.id !== p.id && x.id !== src.id && inRange(table, src, x.id)).map((x) => ({ id: x.id, label: `ย้ายไปที่ ${who(x)}` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: `ความงามล่มเมือง: ทิ้งการ์ด 1 ใบ ย้ายการโจมตีของ ${who(src)} ไปที่คนอื่น?`, options: [...opts, { id: 'no', label: 'ไม่ใช้' }] };
    }
    case 'beautyRuinPay':
      if (!liveNeed(s, p.id) || !usable(p).length) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, reason: `ความงามล่มเมือง: เลือกการ์ด 1 ใบที่จะทิ้ง (ย้ายการโจมตีไปที่ ${who(getPlayer(s, d.to))})` };
    case 'parry': {
      if (!liveNeed(s, p.id) || !p.equip.weapon || !p.equip.weapon2) return null;
      const src = getPlayer(s, d.src);
      return {
        ...base,
        kind: 'choose',
        reason: `ดาบคู่ครบมือ: ทิ้งดาบ 1 เล่มเพื่อป้องกันการโจมตีของ ${who(src)} แล้วโจมตีสวนกลับ?`,
        options: [
          { id: 'weapon', label: `ทิ้ง${CARD_DEFS[p.equip.weapon.def].name}` },
          { id: 'weapon2', label: `ทิ้ง${CARD_DEFS[p.equip.weapon2.def].name}` },
          { id: 'no', label: 'ไม่ใช้' },
        ],
      };
    }
    case 'rescueGuard': {
      const need = liveNeed(s, d.tgt);
      if (!need) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'guard', count: 1, optional: true, reason: `ช่วยงูกิม: ใช้การ์ดตั้งรับของคุณแทน ${who(getPlayer(s, d.tgt))} แล้วจั่ว 1 ใบ?${need.heartOnly ? ' (ต้องเป็น ♥)' : ''}` };
    }
    case 'horseShield': {
      const dmg = liveDamage(s, p.id);
      if (!dmg || dmg.n < 2 || !hasHorse(p)) return null;
      return { ...base, kind: 'choose', reason: `ม้ารับดาบแทน: คุณจะเสียพลังชีวิต ${dmg.n} หน่วย — ทิ้งม้าเพื่อให้ดาเมจแต่ละครั้งไม่เกิน 1 จนถึงเทิร์นหน้า?`, options: yesNo('ทิ้งม้า') };
    }
    case 'feignSurrender': {
      const dmg = liveDamage(s, p.id);
      const src = getPlayer(s, d.src);
      if (!dmg || !src.alive || !usable(p).length) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, optional: true, reason: `แสร้งสวามิภักดิ์: มอบการ์ด 1 ใบให้ ${who(src)} เพื่อยกเลิกดาเมจ ${dmg.n} หน่วยนี้?` };
    }
    case 'throneProp': {
      const ls = getPlayer(s, d.tgt);
      const dmg = liveDamage(s, ls.id);
      if (!dmg || used(ls.roundUsed, 'throneProp')) return null;
      return { ...base, kind: 'choose', reason: `ขุนนางค้ำบัลลังก์: ${who(ls)} จะเสียพลังชีวิต ${dmg.n} หน่วย — รับแทนแล้วจั่ว 2 ใบไหม?`, options: yesNo('รับแทน', 'ไม่รับ') };
    }
    case 'rescueLord': {
      const t = getPlayer(s, d.tgt);
      const dmg = liveDamage(s, t.id);
      if (!dmg || used(p.roundUsed, 'rescueLord')) return null;
      return { ...base, kind: 'choose', reason: `ฝ่าวงล้อมช่วยนาย: ${who(t)} จะเสียพลังชีวิต ${dmg.n} หน่วย — รับแทนแล้วจั่ว 2 ใบไหม?`, options: yesNo('รับแทน', 'ไม่รับ') };
    }
    case 'surpriseCapture': {
      const t = getPlayer(s, d.tgt);
      const opts = gearOptions(t, 'เอา');
      if (!t.alive || !opts.length) return null;
      return { ...base, kind: 'choose', reason: `ยึดเมืองไม่ทันตั้งตัว: เลือกอุปกรณ์ของ ${who(t)} ที่จะเอามาเข้ามือ`, options: opts };
    }
    case 'teacherGive': {
      const t = getPlayer(s, d.who);
      if (!t.alive || t.hp > 0 || !p.hand.length) return null;
      return { ...base, kind: 'cards', zone: 'hand', filter: 'any', count: 1, optional: true, reason: `ครูไม่ทิ้งศิษย์: มอบการ์ดในมือ 1 ใบให้ ${who(t)} ที่กำลังจะตาย?` };
    }
    case 'yieldOrDie': {
      const t = getPlayer(s, d.who);
      if (!t.alive || t.hp > 0 || used(p.roundUsed, 'yieldOrDie')) return null;
      return { ...base, kind: 'choose', reason: `ยอมเสียดีกว่าตาย: เกลี้ยกล่อม ${who(t)} ให้มอบการ์ดในมือทั้งหมด (${t.hand.length} ใบ) ให้คุณ แล้วพลังชีวิตกลับมาเป็น 1 หน่วย?`, options: yesNo('เกลี้ยกล่อม') };
    }
    case 'guardLord': {
      const t = getPlayer(s, d.who);
      if (!t.alive || t.hp > 0 || used(p.gameUsed, 'guardLord') || p.hp < 1) return null;
      return { ...base, kind: 'choose', reason: `พิทักษ์นาย (ครั้งเดียวต่อเกม): เสียพลังชีวิต 1 หน่วย ให้ ${who(t)} กลับมามีพลังชีวิต 1 หน่วย?`, options: yesNo('พิทักษ์นาย') };
    }
    case 'retort': {
      if (!usable(p).some((c) => c.suit === d.suit)) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: d.suit, count: 1, optional: true, reason: `ตอบวาทะ: ทิ้งการ์ด ${SUIT_SYMBOL[d.suit as Suit]} 1 ใบ เพื่อยกเลิก${CARD_DEFS[d.kind as CardKind].name}ของ ${who(getPlayer(s, d.src))}?` };
    }
    case 'plotGuess':
      if (!topCard(s)) return null;
      return {
        ...base,
        kind: 'choose',
        reason: `รู้ทันกลศึก: ทายสีการ์ดบนสุดของกอง ถ้าถูก ${CARD_DEFS[d.kind as CardKind].name}ของ ${who(getPlayer(s, d.src))} ไม่มีผล`,
        options: [...colorOpts(), { id: 'no', label: 'ไม่ใช้' }],
      };
    case 'caughtPick': {
      if (!exposed(p).length) return null;
      return { ...base, kind: 'cards', zone: 'equipAll', filter: 'any', count: 1, reason: `ถูกจับได้: เลือกการ์ดที่จะเสียให้${CARD_DEFS[d.kind as CardKind].name}ของ ${who(getPlayer(s, d.src))} (แล้วจั่ว 1 ใบ)` };
    }
    case 'heirLook': {
      const of = getPlayer(s, d.of);
      if (!of.alive) return null;
      s.reveal = { player: p.id, cards: [...of.hand] };
      return { ...base, kind: 'cards', zone: 'reveal', filter: 'none', count: 1, optional: true, reason: `ทายาทมหาอุปราช: การ์ดในมือของ ${who(of)} (ดูได้อย่างเดียว) — กดข้ามเมื่อดูเสร็จ` };
    }
    case 'fluteHeal': {
      const opts = alivePlayers(s).filter((x) => x.hp < x.maxHp).map((x) => ({ id: x.id, label: `${x.id === p.id ? 'ตัวเอง' : who(x)} (${x.hp}/${x.maxHp})` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: 'ขลุ่ยสิบแปดท่อน: เปิดได้ ♥ — เลือกผู้เล่นที่จะฟื้นพลังชีวิต 1 หน่วย', options: opts };
    }
    case 'seizePick': {
      const t = getPlayer(s, d.tgt);
      const opts = gearOptions(t, 'เอา');
      if (!t.alive || !opts.length || !usable(p).some((c) => c.id === d.give)) return null;
      return { ...base, kind: 'choose', reason: `ยึดของมีค่า: เลือกอุปกรณ์ของ ${who(t)} ที่จะเอามา`, options: opts };
    }
    case 'vanguardPick': {
      const t = getPlayer(s, d.tgt);
      const opts = gearOptions(t, 'ทิ้ง');
      if (!t.alive || !opts.length) return null;
      return { ...base, kind: 'choose', reason: `ทัพหน้าเปิดทาง: เลือกอุปกรณ์ที่ ${who(t)} ต้องทิ้ง`, options: opts };
    }
    case 'twinSchemes': {
      const table = tableFor(s);
      const draws = alivePlayers(s).map((x) => ({ id: `draw:${x.id}`, label: `ไขว่เหลียง: ${x.id === p.id ? 'ตัวเอง' : who(x)} จั่ว 1 ใบ` }));
      const drops = alivePlayers(s)
        .filter((x) => x.id !== p.id && usable(x).length && distance(table, p.id, x.id) <= 2)
        .map((x) => ({ id: `drop:${x.id}`, label: `ไขว่โอ๊ด: ${who(x)} ทิ้ง 1 ใบ` }));
      return { ...base, kind: 'choose', reason: 'สองพี่น้องสองแผน: เลือกแผน', options: [...draws, ...drops] };
    }
    case 'inventorMode': {
      const opts = [];
      if (usable(p).length >= 2 && s.deck.some((c) => matchFilter(c, 'gear'))) opts.push({ id: 'a', label: '(ก) ทิ้ง 2 ใบ เลือกอาวุธ/เกราะจากกองจั่วเข้ามือ' });
      if (usable(p).length >= 1 && s.discard.some((c) => CARD_DEFS[c.def].slot)) opts.push({ id: 'b', label: '(ข) ทิ้ง 1 ใบ เลือกอุปกรณ์จากกองทิ้งสวมให้ใครก็ได้' });
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: 'ประดิษฐ์อาวุธ: เลือกแบบ', options: [...opts, { id: 'no', label: 'ยกเลิก' }] };
    }
    case 'inventorPay': {
      if (usable(p).length < d.count) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: d.count, reason: `ประดิษฐ์อาวุธ: เลือกการ์ด ${d.count} ใบที่จะทิ้ง` };
    }
    case 'inventorPick': {
      const list = d.mode === 'a' ? s.deck.filter((c) => matchFilter(c, 'gear')) : s.discard.filter((c) => CARD_DEFS[c.def].slot);
      if (!list.length) return null;
      return { ...base, kind: 'cards', zone: 'list', list, filter: 'any', count: 1, reason: d.mode === 'a' ? 'ประดิษฐ์อาวุธ: เลือกอาวุธหรือเกราะจากกองจั่ว' : 'ประดิษฐ์อาวุธ: เลือกอุปกรณ์จากกองทิ้ง' };
    }
    case 'inventorTo': {
      const card = s.discard.find((c) => c.id === d.card);
      if (!card) return null;
      const slot = CARD_DEFS[card.def].slot!;
      const opts = alivePlayers(s)
        .filter((x) => canWear(x, card) && !(x.id !== p.id && vaulted(x) && (x.equip[slot] || (slot.startsWith('horse') && hasHorse(x)))))
        .map((x) => ({ id: x.id, label: `สวมให้ ${x.id === p.id ? 'ตัวเอง' : who(x)}` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: `ประดิษฐ์อาวุธ: สวม${CARD_DEFS[card.def].name}ให้ใคร?`, options: opts };
    }
    case 'threePlans': {
      const opts = [
        { id: 'top', label: 'แผนบน: การโจมตีครั้งถัดไปในเทิร์นนี้ +1 ดาเมจ' },
        { id: 'mid', label: 'แผนกลาง: จั่ว 2 ใบ แล้วทิ้ง 1 ใบ' },
        { id: 'low', label: 'แผนล่าง: ฟื้นพลังชีวิต 1 หน่วย แต่เทิร์นนี้โจมตีไม่ได้' },
      ];
      return { ...base, kind: 'choose', reason: 'สามแผนยึดเสฉวน: เลือกแผน', options: opts };
    }
    case 'starCalendar':
      return { ...base, kind: 'choose', reason: 'ปฏิทินดารา: ทายดอกการ์ด (จนถึงเทิร์นหน้า ทุกครั้งที่คนอื่นใช้/ทิ้งดอกนี้ คุณจั่ว 1 ใบ สูงสุด 3 ใบ)', options: (Object.keys(SUIT_NAME) as Suit[]).map((x) => ({ id: x, label: SUIT_NAME[x] })) };
    case 'sealPick': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive || !t.hand.length) return null;
      s.reveal = { player: p.id, cards: [...t.hand] };
      return { ...base, kind: 'cards', zone: 'reveal', filter: 'any', count: 1, reason: `ผนึกแผนศัตรู: เลือกการ์ด 1 ใบของ ${who(t)} ที่เขาจะใช้ไม่ได้จนถึงเทิร์นหน้าของคุณ` };
    }
    case 'lecturePick':
      if (!s.table?.length) return null;
      return { ...base, kind: 'cards', zone: 'list', list: s.table, filter: 'any', count: 1, reason: 'บรรยายคัมภีร์: เลือกเก็บการ์ด 1 ใบ (เลือกพร้อมกัน ถ้าเลือกใบเดียวกัน คนที่นั่งก่อนได้ก่อน)' };
    case 'tableClear':
      if (s.table?.length) {
        s.discard.push(...s.table);
        log(s, `📚 การ์ดที่เหลือจากบรรยายคัมภีร์ลงกองทิ้ง`);
      }
      s.table = undefined;
      return null;
    // ---------------------------------------------------------------- ขุนพลเทพ
    case 'lendQi': {
      const lb = getPlayer(s, d.lb);
      if (!lb.alive || tok(lb) + tok(p) < d.n) return null;
      const need = d.n - tok(lb);
      return { ...base, kind: 'choose', reason: `ใจเดียวกับพี่ใหญ่: ${who(lb)} ขอใช้ปราณมังกรเขียวของคุณ ${need} อัน แทนกระบี่ (${JADE_NAME[d.act.key] ?? 'วงกระบี่มังกรหยก'})`, options: yesNo(`ยินยอม (ให้ ${need} อัน)`, 'ไม่ให้') };
    }
    case 'jadeMenu': {
      const avail = jadeAvail(s, p);
      const table = tableFor(s);
      const opts: { id: string; label: string }[] = [];
      const far = skillTargets(table, p.id, { target: 'strikeFar' } as never);
      if (avail >= 2 && far.length) opts.push({ id: 'jade2', label: '🗡️ 2 · วงกระบี่สังหาร: โจมตีไม่สนระยะ ไม่นับโควตา' });
      if (avail >= 3 && hasSkill(p, 'jadeThrone') && alivePlayers(s).some((x) => x.id !== p.id && x.hand.length)) opts.push({ id: 'jade3', label: '👑 3 · ราชโองการเรียกเครื่องบรรณาการ: ผู้เล่น 1 คนทิ้งการ์ดในมือ 1 ใบ' });
      if (avail >= 4 && alivePlayers(s).some((x) => x.hp < x.maxHp)) opts.push({ id: 'jade4', label: '🗡️ 4 · ประทานพรมังกรหยก: ฟื้นพลังชีวิต 1 หน่วย และจั่ว 2 ใบ' });
      if (avail >= 5 && hasSkill(p, 'jadeThrone') && skillTargets(table, p.id, { target: 'gearAny' } as never).length) opts.push({ id: 'jade5', label: '👑 5 · ราชโองการปลดอาวุธ: ถอดอุปกรณ์ 1 ชิ้น' });
      if (avail >= 6) opts.push({ id: 'jade6', label: '🗡️ 6 · พายุกระบี่มังกรหยก: โจมตีผู้เล่นคนอื่นทุกคน' });
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: `วงกระบี่มังกรหยก: มีกระบี่ ${tok(p)} อัน${avail > tok(p) ? ` (+ ปราณกวนอู ${avail - tok(p)})` : ''} — ใช้แบบไหน?`, options: [...opts, { id: 'no', label: 'ยกเลิก' }] };
    }
    case 'jadeTarget': {
      const table = tableFor(s);
      let ids: string[] = [];
      if (d.key === 'jade2') ids = skillTargets(table, p.id, { target: 'strikeFar' } as never);
      else if (d.key === 'jade3') ids = alivePlayers(s).filter((x) => x.id !== p.id && x.hand.length).map((x) => x.id);
      else if (d.key === 'jade4') ids = alivePlayers(s).filter((x) => x.hp < x.maxHp).map((x) => x.id);
      else if (d.key === 'jade5') ids = skillTargets(table, p.id, { target: 'gearAny' } as never);
      if (!ids.length) return null;
      const opts = ids.map((id) => getPlayer(s, id)).map((x) => ({ id: x.id, label: x.id === p.id ? `ตัวเอง (${who(x)})` : `${who(x)} (${gname(x)}) ❤️${x.hp}/${x.maxHp}` }));
      return { ...base, kind: 'choose', reason: `${JADE_NAME[d.key]}: เลือกผู้เล่น`, options: [...opts, { id: 'no', label: 'ยกเลิก' }] };
    }
    case 'jade1': {
      const t = getPlayer(s, d.tgt);
      const dmg = liveDamage(s, t.id);
      if (!dmg || jadeAvail(s, p) < 1) return null;
      return { ...base, kind: 'choose', reason: `มังกรหยกพิทักษ์: ${t.id === p.id ? 'คุณ' : who(t)} จะได้รับความเสียหาย ${dmg.n} หน่วย — ใช้กระบี่ 1 อัน ลดลง 1 หน่วย?`, options: yesNo('ใช้กระบี่ 1 อัน') };
    }
    case 'jadeSave': {
      const t = getPlayer(s, d.who);
      if (!t.alive || t.hp > 0 || jadeAvail(s, p) < 4) return null;
      return { ...base, kind: 'choose', reason: `ประทานพรมังกรหยก: ${t.id === p.id ? 'คุณ' : who(t)} กำลังจะตาย — ใช้กระบี่ 4 อัน ให้พลังชีวิต +1 และจั่ว 2 ใบ?`, options: yesNo('ใช้กระบี่ 4 อัน') };
    }
    case 'qiUnguard': {
      const need = topTask(s, 'need');
      if (!need || need.who !== d.tgt || need.unguardable || tok(p) < 3) return null;
      return { ...base, kind: 'choose', reason: `ง้าวมังกรเขียวผ่าฟ้า: ใช้ปราณ 3 อัน ให้การโจมตีนี้ตั้งรับไม่ได้? (มี ${tok(p)} อัน)`, options: yesNo('ใช้ปราณ 3 อัน') };
    }
    case 'qiGuard': {
      if (!liveNeed(s, p.id) || tok(p) < 2) return null;
      return { ...base, kind: 'choose', reason: `ง้าวมังกรเขียวผ่าฟ้า: ใช้ปราณ 2 อัน แทนการ์ดตั้งรับ? (มี ${tok(p)} อัน)`, options: yesNo('ใช้ปราณ 2 อัน') };
    }
    case 'betrayWorld': {
      const dmg = liveDamage(s, p.id);
      if (!dmg || tok(p) < 3) return null;
      const table = tableFor(s);
      const opts = alivePlayers(s).filter((x) => x.id !== p.id && inRange(table, p, x.id)).map((x) => ({ id: x.id, label: `${who(x)} (${gname(x)})` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: `ยอมให้ข้าทรยศคนทั้งโลก: คุณจะได้รับความเสียหาย ${dmg.n} หน่วย — ใช้ตรา 3 อัน โยนไปให้ใคร?`, options: [...opts, { id: 'no', label: 'ไม่ใช้' }] };
    }
    case 'nineLives': {
      const dmg = liveDamage(s, p.id);
      if (!dmg || tok(p) < 3) return null;
      return { ...base, kind: 'choose', reason: `เก้าหางเก้าชีวิต: คุณจะได้รับความเสียหาย ${dmg.n} หน่วย — ใช้หาง 3 อัน ยกเลิก? (มี ${tok(p)} อัน)`, options: yesNo('ใช้หาง 3 อัน') };
    }
    case 'wolfLook': {
      const t = getPlayer(s, d.src);
      if (!t.alive || tok(p) < 3) return null;
      const opts = gearOptions(t, 'เอา');
      if (t.hand.length) opts.push({ id: 'hand', label: `เอาการ์ดสุ่มในมือ 1 ใบ (มี ${t.hand.length} ใบ)` });
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: `หมาป่าเหลียวหลัง: ใช้ดารา 3 อัน เอาการ์ด 1 ใบจาก ${who(t)}?`, options: [...opts, { id: 'no', label: 'ไม่ใช้' }] };
    }
    case 'heroesPick': {
      const list = (d.cards as number[]).map((id) => s.discard.find((c) => c.id === id)).filter(Boolean) as Card[];
      if (!list.length) return null;
      const n = Math.min(2, list.length);
      return { ...base, kind: 'cards', zone: 'list', list, filter: 'any', count: n, optional: true, reason: `รวบรวมคนเก่งใต้หล้า: เลือกการ์ด ${n} ใบจากผู้ที่เพิ่งตาย` };
    }
    case 'starShield': {
      const picked = d.picked as string[];
      const left = fromCurrent(s).filter((x) => x.alive && !picked.includes(x.id)); // himself first
      if (!p.alive || !left.length || picked.length >= (p.stars?.length ?? 0)) return null;
      return {
        ...base,
        kind: 'choose',
        reason: `ฟ้าคุ้มมังกรหลับ: คุ้มครองใคร? ใช้ดวงดาวคนละ 1 ใบ (มี ${p.stars!.length} ใบ${picked.length ? ` · เลือกแล้ว: ${picked.map((id) => (id === p.id ? 'ตัวเอง' : who(getPlayer(s, id)))).join(', ')}` : ''})`,
        options: [...left.map((x) => ({ id: x.id, label: x.id === p.id ? '🌟 ตัวเอง' : `🌟 ${who(x)}` })), { id: 'no', label: picked.length ? `พอแล้ว (ทิ้งดาว ${picked.length} ใบ)` : 'ไม่ใช้' }],
      };
    }
    case 'starShieldPay':
      return { ...base, kind: 'cards', zone: 'stars', filter: 'any', count: d.picked.length, reason: `ฟ้าคุ้มมังกรหลับ: เลือกดวงดาวที่จะทิ้ง ${d.picked.length} ใบ` };
    case 'starOmen': {
      const j = s.stack[s.stack.length - 2];
      if (j?.t !== 'judge' || !j.card || !p.stars?.length) return null;
      const t = getPlayer(s, j.who);
      return {
        ...base,
        kind: 'cards',
        zone: 'stars',
        filter: 'any',
        count: 1,
        optional: true,
        judging: true,
        reason: `ดาราพลิกชะตาฟ้า: ${t.id === p.id ? 'คุณ' : who(t)} เปิดตัดสิน${JUDGE_NAME[j.kind]}${j.about ? `ใส่${j.about === p.id ? 'คุณ' : ` ${who(getPlayer(s, j.about))}`}` : ''} ได้ ${cardLabel(j.card).split(' ').pop()} (${JUDGE_RULE[j.kind]}) — ใช้ดาว 1 ใบแทนไหม?`,
      };
    }
    case 'fateStars': {
      const j = s.stack[s.stack.length - 2];
      if (j?.t !== 'judge' || !j.card || tok(p) < 2) return null;
      ensureDeck(s, 3);
      const list = s.deck.slice(-3).reverse();
      if (!list.length) return null;
      const t = getPlayer(s, j.who);
      return {
        ...base,
        kind: 'cards',
        zone: 'list',
        list,
        filter: 'any',
        count: 1,
        optional: true,
        judging: true,
        reason: `ลิขิตชะตาฟ้า: ${who(t)} เปิดตัดสิน${JUDGE_NAME[j.kind]}ได้ ${cardLabel(j.card)} (${judgeGood(j.kind, j.card) ? 'ผลดีต่อเขา' : 'ผลร้ายต่อเขา'}) — ใช้ดารา 2 อัน เลือกการ์ด 1 ใบจาก 3 ใบบนสุดมาเป็นผลแทน?`,
      };
    }
    case 'kunReturn':
      if (!inPeng(p)) return null;
      return { ...base, kind: 'choose', reason: `คุนเผิง: กลับเป็นร่างคุน (ฟรี) ไหม? ตอนนี้มีพายุ ${tok(p)} อัน`, options: yesNo('🐋 กลับเป็นร่างคุน', '🦅 อยู่ร่างเผิงต่อ') };
    case 'chainsPick': {
      // someone in จิวยี่เทพ's fire chain can't be put in iron chains
      const opts = alivePlayers(s).filter((x) => !x.fireChain).map((x) => ({ id: x.id, label: `${x.chained ? '⛓️ ' : ''}${x.id === p.id ? 'ตัวเอง' : who(x)}` }));
      // it always takes two
      return { ...base, kind: 'choose', reason: 'โซ่ตรวน: เลือกคนแรกที่จะผูก ต้องผูก 2 คน (หรือร้อยใหม่: จั่ว 1 ใบ)', options: [...(opts.length > 1 ? opts : []), { id: 'recast', label: '🔁 ร้อยใหม่ (จั่ว 1 ใบ)' }] };
    }
    case 'chainsPick2': {
      const name = (id: string) => (id === p.id ? 'ตัวเอง' : who(getPlayer(s, id)));
      const opts = alivePlayers(s).filter((x) => x.id !== d.t1 && !x.fireChain).map((x) => ({ id: x.id, label: sameChain(s, d.t1, x.id) ? `ปลดโซ่ทั้งคู่: ${name(x.id)}` : `ผูกกับ ${name(x.id)}` }));
      const mates = chainOf(s, d.t1).filter((id) => id !== d.t1);
      return {
        ...base,
        kind: 'choose',
        reason: `โซ่ตรวน: เลือกคนที่สองให้ ${name(d.t1)}${mates.length ? ` (ติดโซ่อยู่กับ ${mates.map(name).join(', ')})` : ''}`,
        options: [...opts, { id: 'back', label: '↩ เลือกคนแรกใหม่' }, { id: 'recast', label: '🔁 ร้อยใหม่ (จั่ว 1 ใบ)' }],
      };
    }
    case 'fireRaidPay': {
      const t = getPlayer(s, d.tgt);
      if (!t.alive) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: d.red ? 'red' : 'black', count: 1, optional: true, reason: `ลอบเผาค่าย: ทิ้งการ์ด${d.red ? 'สีแดง' : 'สีดำ'} 1 ใบ เพื่อให้ ${who(t)} ได้รับความเสียหายไฟ 1 หน่วย?` };
    }
    case 'godStripPick': {
      const t = getPlayer(s, d.tgt);
      const opts = gearOptions(t);
      if (!t.alive || !opts.length) return null;
      return { ...base, kind: 'choose', reason: `ราชโองการปลดอาวุธ: ถอดอุปกรณ์ชิ้นไหนของ ${who(t)}?`, options: opts };
    }
    case 'baitGive': {
      const to = getPlayer(s, d.to);
      if (!to.alive || !usable(p).length) return null;
      return { ...base, kind: 'cards', zone: 'usable', filter: 'any', count: 1, reason: `ยุแยงสองพยัคฆ์: คุณชนะ — เลือกการ์ด 1 ใบมอบให้ ${who(to)}` };
    }
    case 'spearStrip': {
      const opts = s.players.filter((x) => x.alive && x.id !== p.id && x.hand.length).map((x) => ({ id: x.id, label: `${who(x)} (${x.hand.length} ใบ)` }));
      if (!opts.length || redBlackLeft(p, 'red') < 1) return null;
      return { ...base, kind: 'choose', reason: 'แดงทลาย: ทิ้งการ์ดในมือของใคร 1 ใบ? (รอบละครั้ง)', options: [...opts, { id: 'no', label: 'ไม่ใช้' }] };
    }
    case 'spearPick':
      return {
        ...base,
        kind: 'choose',
        backs: true,
        reason: `แดงทลาย: เลือกการ์ดของ ${who(getPlayer(s, d.tgt))} ที่จะทิ้ง 1 ใบ`,
        options: d.order.map((_: number, i: number) => ({ id: `back:${i}`, label: `ใบที่ ${i + 1}` })),
      };
    case 'phoenixRebirth': {
      if (p.hp > 0 || tok(p) < 1) return null;
      return { ...base, kind: 'choose', reason: `หงส์คืนชีพจากเถ้า: ทิ้งขนหงส์ทั้งหมด ${tok(p)} อัน กลับมามีพลังชีวิต ${Math.min(tok(p), p.maxHp)} หน่วย? (ครั้งเดียวต่อเกม)`, options: [{ id: 'yes', label: '🔥 คืนชีพ' }, { id: 'no', label: 'ไม่ใช้' }] };
    }
    case 'tyrantUndying': {
      if (p.hp > 0 || tok(p) < 6) return null;
      return { ...base, kind: 'choose', reason: 'ทรราชไม่มีวันตาย: ทิ้งตรา 6 อัน กลับมามีพลังชีวิต 1 หน่วย ทำดาเมจคนที่ทำให้คุณใกล้ตาย 1 หน่วย แล้วจั่ว 2 ใบ?', options: yesNo('ทิ้งตรา 6 อัน') };
    }
    case 'twoTigersB': {
      const a = getPlayer(s, d.a);
      const opts = alivePlayers(s).filter((x) => x.id !== p.id && x.id !== a.id && !isFemale(x)).map((x) => ({ id: x.id, label: `${who(x)} (${gname(x)})` }));
      if (!opts.length) return null;
      return { ...base, kind: 'choose', reason: `ยุแยงสองพยัคฆ์: เลือกขุนพลชายอีกคนที่จะสู้กับ ${who(a)}`, options: opts };
    }
    case 'twoTigersFirst': {
      const a = getPlayer(s, d.a);
      const b = getPlayer(s, d.b);
      return { ...base, kind: 'choose', reason: 'ยุแยงสองพยัคฆ์: ใครต้องออกการ์ดโจมตีก่อน?', options: [{ id: a.id, label: `${who(a)} ออกก่อน` }, { id: b.id, label: `${who(b)} ออกก่อน` }] };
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
        noteDeed(s, me.id, t.id, 'help');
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
        const dmg = liveDamage(s, d.tgt);
        if (dmg) {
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
    case 'preyPick': {
      const t = getPlayer(s, d.tgt);
      const id = opt!.startsWith('back:') ? d.order[Number(opt!.slice(5))] : t.equip[opt!.slice(3) as keyof typeof t.equip]!.id;
      takePrey(s, me, t, d.kind, id);
      return;
    }
    case 'counter':
      if (cards.length) {
        const c = discardFrom(s, me, cards[0].id);
        if (d.key === 'vanguard') me.roundUsed.push('vanguard');
        if (d.key === 'ambush') me.turnUsed.push('ambush');
        launchStrike(s, me, getPlayer(s, d.tgt), [c], { quota: false, note: COUNTER_NAME[d.key], base: d.key === 'headless' ? 2 : undefined });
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
        afterLoss(s, t, me, { take: true, hand: true, cards });
      } else log(s, `🕵️ ${who(me)} สายลับในวัง: ไม่พบการ์ด ♥`);
      return;
    }
    case 'burnPick':
      discardFrom(s, me, cards[0].id);
      log(s, `🔥 ${who(me)} ทิ้ง ${cardLabel(cards[0])}`);
      return;
    case 'forceDiscard':
      for (const c of cards) discardFrom(s, me, c.id);
      log(s, `${who(me)} ทิ้ง ${cards.map(cardLabel).join(', ')} (${d.why})`);
      if (d.by) afterLoss(s, me, getPlayer(s, d.by), { hand: true, cards });
      return;
    case 'tricksPay':
      if (opt === 'rage' && tok(me) >= 1) spendTok(s, me, 1, 'ไม่ถนัดกลอุบาย');
      else {
        log(s, `💢 ${who(me)} ไม่ถนัดกลอุบาย: เสียพลังชีวิต 1 หน่วย`);
        s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
      }
      return;
    case 'rageCounter':
      if (opt !== 'yes') return;
      me.roundUsed.push(`rageCounter:${d.tgt}`);
      spendTok(s, me, 1, 'ทวนกรีดนภา (สวนกลับ)');
      s.stack.push({ t: 'later', src: me.id, tgt: d.tgt, note: 'ทวนกรีดนภา (สวนกลับ)' });
      return;
    case 'recommend': {
      const t = getPlayer(s, opt!);
      noteDeed(s, me.id, t.id, 'help');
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
      afterLoss(s, me, xy, { take: true, hand: got.fromHand, cards: [got.card] });
      return;
    }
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
      afterLoss(s, t, me, { take: true, hand: true, cards });
      return;
    }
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
      noteDeed(s, from.id, me.id, 'help');
      log(s, `🍐 ${who(me)} เลือกการ์ด 1 ใบจาก ${who(from)}`);
      if (from.alive) drawLog(s, from, 1, 'แบ่งสาลี่: จั่วเพิ่ม');
      return;
    }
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
    case 'ratCaseTake': {
      const t = getPlayer(s, d.tgt);
      s.reveal = null;
      if (cards.length) {
        discardFrom(s, t, cards[0].id);
        log(s, `🐀 ${who(me)} สืบคดีขี้หนู: ${who(t)} ต้องทิ้ง ${cardLabel(cards[0])}`);
        afterLoss(s, t, me, { hand: true, cards });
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
    case 'happyHere':
      if (opt === 'heal' || opt === 'draw') {
        me.turnUsed.push('noStrike');
        if (opt === 'heal') {
          heal(s, me, 1);
          log(s, `🟢 ${who(me)} สุขที่นี่: เทิร์นนี้ไม่โจมตี ฟื้นพลังชีวิต 1 หน่วย (→ ${me.hp})`);
        } else drawLog(s, me, 2, 'สุขที่นี่ (เทิร์นนี้ไม่โจมตี):');
      }
      return;
    case 'twinPillars':
      me.duo = opt!;
      if (opt === 'hong') me.freeReach = true;
      log(s, opt === 'hong' ? `🔵 ${who(me)} สองเสาหลัก: เตียวเหียนออกบุก — โจมตีครั้งแรกไม่สนระยะ` : `🔵 ${who(me)} สองเสาหลัก: เตียวเจียวตั้งรับ — กลยุทธ์ที่เจาะจงเขาไม่มีผลจนถึงเทิร์นหน้า`);
      return;
    case 'twinGenerals':
      me.duo = opt!;
      if (opt === 'wen') me.bonusStrikes++;
      log(s, opt === 'yan' ? `🔵 ${who(me)} งันเหลียงออกรบ: โจมตีครั้งแรก +1 ดาเมจ` : `🔵 ${who(me)} บุนทิวออกรบ: โจมตีได้เพิ่ม 1 ครั้ง`);
      return;
    case 'letterGuess': {
      const i = (me.letters ?? []).findIndex((c) => c.id === d.card);
      if (i < 0) return;
      const [c] = me.letters!.splice(i, 1);
      const right = (opt === 'red') === isRed(c);
      log(s, `✉️ ${who(me)} ทายสีจดหมายลับว่า${opt === 'red' ? 'แดง' : 'ดำ'} — เป็น ${cardLabel(c)}${right ? ' ทายถูก! เก็บเข้ามือ' : ' ทายผิด เสียพลังชีวิต 1 หน่วย'}`);
      if (right) {
        me.hand.push(c);
        fx(s, { kind: 'draw', to: me.id, label: '1' });
      } else {
        s.discard.push(c);
        s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
      }
      return;
    }
    case 'shapeshift':
      if (opt?.startsWith('swap:')) {
        const out = opt.slice(5).split('+').map((k) => me.forms?.[Number(k)]);
        if (used(me.turnUsed, 'shapeshift') || out.some((g) => !g)) throw new GameError('ตัวเลือกไม่ถูกต้อง');
        me.turnUsed.push('shapeshift');
        me.forms = me.forms!.filter((g) => !out.includes(g));
        (me.spentForms ??= []).push(...(out as string[]));
        fx(s, { kind: 'formsBurn', to: me.id, label: String(out.length) });
        log(s, `🎭 ${who(me)} เวทแปลงกาย: ทิ้งร่างแปลง ${out.length} ใบ (คว่ำไว้) เพื่อสุ่มร่างใหม่ ${out.length} ใบ`);
        // then he may pick again from what he holds now
        if (hasSkill(me, 'shapeshift')) choice(s, 'shapeshift', me.id);
        dealForms(s, me, out.length);
        return;
      }
      if (opt && opt !== 'no') {
        const [general, key] = opt.split(':');
        if (!me.forms?.includes(general) || !borrowable(general).some((x) => x.key === key)) throw new GameError('ตัวเลือกไม่ถูกต้อง');
        me.borrowed = { general, key }; // until another takes its place
        me.duo = undefined;
        // the form is spent: it is thrown away for good
        me.forms = me.forms.filter((g) => g !== general);
        (me.spentForms ??= []).push(general);
        fx(s, { kind: 'formSpent', to: me.id, label: general });
        log(s, `🎭 ${who(me)} เวทแปลงกาย: แปลงเป็น${GENERALS[general].name} ใช้สกิล ${skillDef(general, key as SkillKey)?.name} แล้วทิ้งร่างแปลงนั้นไป (เหลือ ${me.forms.length} ใบ)`);
      }
      return;
    case 'arrange': {
      s.reveal = null;
      const ids = d.ids as number[];
      const placed = [...(d.placed as number[])];
      if (cards.length) placed.push(cards[0].id);
      let rest = ids.filter((id) => !placed.includes(id));
      if (cards.length && rest.length && !(rest.length === 1 && !d.bottom)) {
        choice(s, 'arrange', me.id, { ...d, placed });
        return;
      }
      if (!d.bottom) {
        placed.push(...rest);
        rest = [];
      }
      const take = (id: number) => {
        const i = s.deck.findIndex((c) => c.id === id);
        return i >= 0 ? s.deck.splice(i, 1)[0] : undefined;
      };
      const top = placed.map(take).filter(Boolean) as Card[];
      const under = rest.map(take).filter(Boolean) as Card[];
      for (const c of [...top].reverse()) s.deck.push(c);
      s.deck.unshift(...under);
      log(s, `🔭 ${who(me)} ${d.why}: ดูการ์ด ${ids.length} ใบ วางบนกอง ${top.length} ใบ${under.length ? ` ใต้กอง ${under.length} ใบ` : ''}`);
      return;
    }
    case 'feignIllness':
      if (opt === 'sick') {
        me.sick = true;
        log(s, `🟢 ${who(me)} แสร้งป่วย: จั่วน้อยลง 1 ใบ คนที่ห่างเกิน 1 โจมตีไม่ได้จนถึงเทิร์นหน้า`);
        drawPhase(s, me, d.n - 1);
      } else drawPhase(s, me, d.n);
      return;
    case 'fullHouseTo':
      if (opt && opt !== 'no') choice(s, 'fullHouseGive', me.id, { to: opt, n: d.n });
      return;
    case 'fullHouseGive': {
      const to = getPlayer(s, d.to);
      for (const c of cards) giveCard(me, to, c.id);
      noteDeed(s, me.id, to.id, 'help');
      fx(s, { kind: 'steal', from: me.id, to: to.id, label: 'แขกเต็มบ้าน' });
      log(s, `🍶 ${who(me)} แขกเต็มบ้านเหล้าเต็มจอก: มอบการ์ด ${cards.length} ใบให้ ${who(to)}`);
      return;
    }
    case 'pickSword': {
      me.activeSword = opt === 'weapon2' ? 'weapon2' : 'weapon';
      const w = weaponOf(me)!;
      log(s, `⚔️ ${who(me)} ใช้ผลของ${CARD_DEFS[w.def].name}`);
      const t = getPlayer(s, d.tgt);
      if (t.alive) weaponOnLaunch(s, me, t);
      return;
    }
    case 'beautyRuin':
      if (opt && opt !== 'no') choice(s, 'beautyRuinPay', me.id, { to: opt, src: d.src });
      return;
    case 'beautyRuinPay': {
      const need = liveNeed(s, me.id);
      if (!need) return;
      discardFrom(s, me, cards[0].id);
      me.roundUsed.push('beautyRuin');
      const to = getPlayer(s, d.to);
      const src = getPlayer(s, d.src);
      need.who = to.id;
      need.armorChecked = false;
      need.charmChecked = false;
      need.trapAsked = false;
      need.scarfAsked = false;
      need.helpers = undefined;
      need.helpAsk = undefined;
      need.reason = `${who(src)} โจมตีคุณ! (ความงามล่มเมืองของ ${who(me)} ย้ายมาที่คุณ) ใช้ตั้งรับไหม?`;
      fx(s, { kind: 'move', from: me.id, to: to.id, label: 'ความงามล่มเมือง' });
      log(s, `🌸 ${who(me)} ความงามล่มเมือง: ทิ้ง ${cardLabel(cards[0])} การโจมตีของ ${who(src)} ย้ายไปที่ ${who(to)}`);
      return;
    }
    case 'parry': {
      if (opt !== 'weapon' && opt !== 'weapon2') return;
      const need = liveNeed(s, me.id);
      const sword = me.equip[opt];
      if (!need || !sword) return;
      discardFrom(s, me, sword.id);
      need.blocked = true;
      need.left = 0;
      fx(s, { kind: 'guard', to: me.id, gear: sword.def, label: 'ดาบคู่ครบมือ' });
      log(s, `⚔️ ${who(me)} ดาบคู่ครบมือ: ทิ้ง${CARD_DEFS[sword.def].name} ป้องกันการโจมตี แล้วโจมตีสวนกลับ`);
      s.stack.splice(s.stack.indexOf(need), 0, { t: 'later', src: me.id, tgt: d.src, note: 'ดาบคู่ครบมือ (สวนกลับ)' });
      return;
    }
    case 'rescueGuard': {
      const need = liveNeed(s, d.tgt);
      if (!cards.length || !need) return;
      if (need.heartOnly && cards[0].suit !== 'heart') throw new GameError('ต้องเป็นการ์ดตั้งรับ ♥');
      discardFrom(s, me, cards[0].id);
      me.roundUsed.push('rescueNiuJin');
      fx(s, { kind: 'guard', to: d.tgt, from: me.id });
      log(s, `🔴 ${who(me)} ช่วยงูกิม: ใช้${CARD_DEFS[cards[0].def].name}แทน ${who(getPlayer(s, d.tgt))}`);
      need.left = (need.left ?? 1) - 1;
      if (need.left <= 0) need.blocked = true;
      drawLog(s, me, 1, 'ช่วยงูกิม:');
      return;
    }
    case 'horseShield':
      if (opt === 'yes') {
        const h = (me.equip.horsePlus ?? me.equip.horseMinus)!;
        discardFrom(s, me, h.id);
        me.horseCap = true;
        log(s, `🐎 ${who(me)} ม้ารับดาบแทน: ทิ้ง${CARD_DEFS[h.def].name} ดาเมจแต่ละครั้งไม่เกิน 1 จนถึงเทิร์นหน้า`);
        afterLoss(s, me, me, { cards: [h] });
      }
      return;
    case 'feignSurrender': {
      const dmg = liveDamage(s, me.id);
      if (!cards.length || !dmg) return;
      const src = getPlayer(s, d.src);
      giveCard(me, src, cards[0].id);
      me.roundUsed.push('feignSurrender');
      dmg.cancelled = true;
      me.feign = { on: src.id, armed: false };
      fx(s, { kind: 'steal', from: me.id, to: src.id, label: 'แสร้งสวามิภักดิ์' });
      log(s, `🎭 ${who(me)} แสร้งสวามิภักดิ์: มอบการ์ด 1 ใบให้ ${who(src)} ไม่ได้รับดาเมจ (เทิร์นหน้าโจมตีเขาครั้งแรกตั้งรับไม่ได้)`);
      return;
    }
    case 'throneProp': {
      const ls = getPlayer(s, d.tgt);
      const dmg = liveDamage(s, ls.id);
      if (opt !== 'yes' || !dmg) return;
      ls.roundUsed.push('throneProp');
      dmg.tgt = me.id;
      noteDeed(s, me.id, ls.id, 'help');
      log(s, `⭐ ${who(me)} ขุนนางค้ำบัลลังก์: รับดาเมจแทน ${who(ls)}`);
      drawLog(s, me, 2, 'ขุนนางค้ำบัลลังก์:');
      return;
    }
    case 'rescueLord': {
      const t = getPlayer(s, d.tgt);
      const dmg = liveDamage(s, t.id);
      if (opt !== 'yes' || !dmg) return;
      me.roundUsed.push('rescueLord');
      dmg.tgt = me.id;
      noteDeed(s, me.id, t.id, 'help');
      log(s, `🔴 ${who(me)} ฝ่าวงล้อมช่วยนาย: รับดาเมจแทน ${who(t)}`);
      drawLog(s, me, 2, 'ฝ่าวงล้อมช่วยนาย:');
      return;
    }
    case 'surpriseCapture':
    case 'seizePick': {
      const t = getPlayer(s, d.tgt);
      const slot = opt!.slice(3) as EquipSlot;
      const c = t.equip[slot];
      if (!c) throw new GameError('ไม่มีอุปกรณ์นี้');
      delete t.equip[slot];
      me.hand.push(c);
      fx(s, { kind: 'steal', from: t.id, to: me.id, label: task.key === 'seizePick' ? 'ยึดของมีค่า' : 'ยึดเมือง' });
      if (task.key === 'seizePick') {
        giveCard(me, t, d.give);
        log(s, `🟢 ${who(me)} ยึดของมีค่า: เอา ${cardLabel(c)} ของ ${who(t)} แล้วมอบการ์ด 1 ใบให้แทน`);
      } else log(s, `⭐ ${who(me)} ยึดเมืองไม่ทันตั้งตัว: เอา ${cardLabel(c)} ของ ${who(t)} เข้ามือ`);
      afterLoss(s, t, me, { take: true, cards: [c] });
      return;
    }
    case 'teacherGive': {
      if (!cards.length) return;
      const t = getPlayer(s, d.who);
      giveCard(me, t, cards[0].id);
      noteDeed(s, me.id, t.id, 'help');
      log(s, `📚 ${who(me)} ครูไม่ทิ้งศิษย์: มอบการ์ด 1 ใบให้ ${who(t)}`);
      return;
    }
    case 'yieldOrDie': {
      const t = getPlayer(s, d.who);
      if (opt !== 'yes' || t.hp > 0) return;
      me.roundUsed.push('yieldOrDie');
      const n = t.hand.length;
      me.hand.push(...t.hand.splice(0));
      t.hp = 1;
      fx(s, { kind: 'heal', to: t.id, label: '1' });
      if (n) fx(s, { kind: 'steal', from: t.id, to: me.id, label: 'ยอมเสียดีกว่าตาย' });
      log(s, `🔴 ${who(me)} ยอมเสียดีกว่าตาย: ${who(t)} มอบการ์ด ${n} ใบให้ แล้วพลังชีวิตกลับมาเป็น 1 หน่วย`);
      return;
    }
    case 'guardLord': {
      const t = getPlayer(s, d.who);
      if (opt !== 'yes' || t.hp > 0) return;
      me.gameUsed.push('guardLord');
      t.hp = 1;
      fx(s, { kind: 'heal', from: me.id, to: t.id, label: '1' });
      noteDeed(s, me.id, t.id, 'help');
      log(s, `⭐ ${who(me)} พิทักษ์นาย: เสียพลังชีวิต 1 หน่วย ให้ ${who(t)} กลับมามีพลังชีวิต 1 หน่วย`);
      s.stack.push({ t: 'damage', src: null, tgt: me.id, n: 1, via: 'loss' });
      return;
    }
    case 'retort':
      if (cards.length) {
        discardFrom(s, me, cards[0].id);
        me.roundUsed.push('retort');
        cancelEffectOn(s, me, d.kind, d.src);
        log(s, `🔴 ${who(me)} ตอบวาทะ: ทิ้ง ${cardLabel(cards[0])} ยกเลิก${CARD_DEFS[d.kind as CardKind].name}`);
      }
      return;
    case 'plotGuess': {
      if (opt !== 'red' && opt !== 'black') return;
      me.roundUsed.push('plotGuess');
      const c = revealTop(s);
      if (!c) return;
      const right = (opt === 'red') === isRed(c);
      fx(s, { kind: 'judge', to: me.id, label: 'รู้ทันกลศึก', card: c, good: right });
      log(s, `🔴 ${who(me)} รู้ทันกลศึก: ทาย${opt === 'red' ? 'แดง' : 'ดำ'} เปิดได้ ${cardLabel(c)}${right ? ` — ทายถูก! ${CARD_DEFS[d.kind as CardKind].name}ไม่มีผล` : ' — ทายผิด'}`);
      if (right) cancelEffectOn(s, me, d.kind, d.src);
      return;
    }
    case 'caughtPick': {
      const src = getPlayer(s, d.src);
      const worn = equipCards(me).some((x) => x.id === cards[0].id);
      const c = removeCard(me, cards[0].id);
      if (d.kind === 'raid' && src.alive) {
        src.hand.push(c);
        fx(s, { kind: 'steal', from: me.id, to: src.id, label: 'ปล้น' });
        log(s, `🔴 ${who(me)} ถูกจับได้: เลือกเสีย${me.hand.includes(c) ? 'การ์ด' : ` ${cardLabel(c)}`} ให้ ${who(src)}`);
      } else {
        s.discard.push(c);
        if (d.kind === 'sabotage') destroyFx(s, src, me, c, 'เผาเสบียง', { burn: true, open: worn });
        log(s, `🔴 ${who(me)} ถูกจับได้: เลือกทิ้ง ${cardLabel(c)}`);
      }
      drawLog(s, me, 1, 'ถูกจับได้:');
      return;
    }
    case 'heirLook': {
      s.reveal = null;
      const t = getPlayer(s, d.of);
      const guard = t.hand.some((c) => kindOf(c) === 'guard');
      log(s, `🟢 ${who(me)} ทายาทมหาอุปราช: ${who(t)} ${guard ? 'มีการ์ดตั้งรับ' : 'ไม่มีการ์ดตั้งรับ!'}`);
      if (!guard && t.alive && usable(me).some((c) => matchFilter(c, 'strike'))) choice(s, 'counter', me.id, { tgt: t.id, key: 'heirRegent' });
      return;
    }
    case 'fluteHeal': {
      const t = getPlayer(s, opt!);
      heal(s, t, 1);
      if (t.id !== me.id) noteDeed(s, me.id, t.id, 'help');
      log(s, `🎵 ${who(me)} ขลุ่ยสิบแปดท่อน: ${who(t)} ฟื้นพลังชีวิต 1 หน่วย (→ ${t.hp})`);
      return;
    }
    case 'vanguardPick':
      stripApply(s, getPlayer(s, d.tgt), opt, '🟢', `${who(me)} ทัพหน้าเปิดทาง: `, me);
      return;
    case 'twinSchemes': {
      const [kind, id] = opt!.split(':');
      const t = getPlayer(s, id);
      if (kind === 'draw') {
        if (t.id !== me.id) noteDeed(s, me.id, t.id, 'help');
        drawLog(s, t, 1, `สองพี่น้องสองแผน (ไขว่เหลียง จาก ${who(me)}):`);
      } else {
        noteDeed(s, me.id, t.id, 'attack');
        log(s, `🟢 ${who(me)} สองพี่น้องสองแผน (ไขว่โอ๊ด): ${who(t)} ต้องทิ้งการ์ด 1 ใบ`);
        choice(s, 'forceDiscard', t.id, { count: 1, why: 'ไขว่โอ๊ด', zone: 'usable', by: me.id });
      }
      return;
    }
    case 'inventorMode':
      if (opt === 'a' || opt === 'b') {
        me.turnUsed.push('inventor');
        choice(s, 'inventorPay', me.id, { mode: opt, count: opt === 'a' ? 2 : 1 });
      }
      return;
    case 'inventorPay':
      for (const c of cards) discardFrom(s, me, c.id);
      log(s, `🔧 ${who(me)} ประดิษฐ์อาวุธ: ทิ้ง ${cards.map(cardLabel).join(', ')}`);
      choice(s, 'inventorPick', me.id, { mode: d.mode });
      return;
    case 'inventorPick': {
      const c = cards[0];
      if (d.mode === 'a') {
        const i = s.deck.findIndex((x) => x.id === c.id);
        if (i < 0) return;
        me.hand.push(s.deck.splice(i, 1)[0]);
        s.deck = shuffle(s, s.deck);
        fx(s, { kind: 'draw', to: me.id, label: '1' });
        log(s, `🔧 ${who(me)} ประดิษฐ์อาวุธ: หยิบ ${cardLabel(c)} จากกองจั่ว แล้วสับกองใหม่`);
      } else choice(s, 'inventorTo', me.id, { card: c.id });
      return;
    }
    case 'inventorTo': {
      const i = s.discard.findIndex((x) => x.id === d.card);
      if (i < 0) return;
      const t = getPlayer(s, opt!);
      const [card] = s.discard.splice(i, 1);
      if (t.id !== me.id) noteDeed(s, me.id, t.id, 'help');
      equipTo(s, t, card, me);
      return;
    }
    case 'threePlans':
      if (opt === 'top') {
        me.bonusDmg = (me.bonusDmg ?? 0) + 1;
        log(s, `🟢 ${who(me)} สามแผน (บน): การโจมตีครั้งถัดไป +1 ดาเมจ`);
      } else if (opt === 'mid') {
        drawLog(s, me, 2, 'สามแผน (กลาง):');
        choice(s, 'forceDiscard', me.id, { count: 1, why: 'สามแผน (กลาง)' });
      } else {
        me.turnUsed.push('noStrike');
        heal(s, me, 1);
        log(s, `🟢 ${who(me)} สามแผน (ล่าง): ฟื้นพลังชีวิต 1 หน่วย เทิร์นนี้โจมตีไม่ได้`);
      }
      return;
    case 'starCalendar':
      me.calendar = { suit: opt as Suit, n: 0 };
      log(s, `🟢 ${who(me)} ปฏิทินดารา: ทาย ${SUIT_SYMBOL[opt as Suit]}`);
      return;
    case 'sealPick': {
      s.reveal = null;
      const t = getPlayer(s, d.tgt);
      t.sealed = { card: cards[0].id, by: me.id };
      log(s, `🟢 ${who(me)} ผนึกแผนศัตรู: ผนึกการ์ด 1 ใบในมือของ ${who(t)}`);
      return;
    }
    case 'lecturePick': {
      const i = (s.table ?? []).findIndex((c) => c.id === cards[0].id);
      if (i < 0) return;
      me.hand.push(s.table!.splice(i, 1)[0]);
      fx(s, { kind: 'draw', to: me.id, label: '1' });
      log(s, `📚 ${who(me)} เก็บ ${cardLabel(cards[0])}`);
      return;
    }
    // ---------------------------------------------------------------- ขุนพลเทพ
    case 'lendQi': {
      const lb = getPlayer(s, d.lb);
      if (opt !== 'yes' || !lb.alive) {
        log(s, `🐉 ${who(me)} ไม่ให้ยืมปราณ`);
        return;
      }
      const fromLb = Math.min(tok(lb), d.n);
      const fromMe = d.n - fromLb;
      lb.tokens = tok(lb) - fromLb;
      me.tokens = tok(me) - fromMe;
      log(s, `🐉 ${who(me)} ใจเดียวกับพี่ใหญ่: ให้ปราณ ${fromMe} อัน${fromLb ? ` + กระบี่ของ ${who(lb)} ${fromLb} อัน` : ''}`);
      fx(s, { kind: 'move', from: me.id, to: lb.id, label: `🐉 ปราณ ${fromMe}` });
      doJade(s, lb, d.act);
      return;
    }
    case 'jadeMenu': {
      if (!opt || opt === 'no') return;
      if (opt === 'jade6') return jadePay(s, me, 6, { key: 'jade6' });
      choice(s, 'jadeTarget', me.id, { key: opt });
      return;
    }
    case 'jadeTarget': {
      if (!opt || opt === 'no') return;
      const cost: Record<string, number> = { jade2: 2, jade3: 3, jade4: 4, jade5: 5 };
      jadePay(s, me, cost[d.key], { key: d.key, tgt: opt });
      return;
    }
    case 'jade1':
      if (opt === 'yes') jadePay(s, me, 1, { key: 'jade1', tgt: d.tgt });
      return;
    case 'jadeSave':
      if (opt === 'yes') jadePay(s, me, 4, { key: 'jadeSave', tgt: d.who });
      return;
    case 'qiUnguard': {
      const need = topTask(s, 'need');
      if (opt !== 'yes' || !need || need.who !== d.tgt) return;
      spendTok(s, me, 3, 'ง้าวมังกรเขียวผ่าฟ้า');
      need.unguardable = true;
      fx(s, { kind: 'tactic', from: me.id, to: d.tgt, label: '🐉 ตั้งรับไม่ได้!' });
      log(s, `🐉 การโจมตีของ ${who(me)} ตั้งรับไม่ได้!`);
      return;
    }
    case 'qiGuard': {
      const need = liveNeed(s, me.id);
      if (opt !== 'yes' || !need) return;
      spendTok(s, me, 2, 'ง้าวมังกรเขียวผ่าฟ้า (แทนการ์ดตั้งรับ)');
      fx(s, { kind: 'guard', to: me.id, label: '🐉 ปราณมังกรเขียว' });
      need.left = (need.left ?? 1) - 1;
      if (need.left <= 0) need.blocked = true;
      return;
    }
    case 'betrayWorld': {
      const dmg = liveDamage(s, me.id);
      if (!opt || opt === 'no' || !dmg) return;
      const t = getPlayer(s, opt);
      spendTok(s, me, 3, 'ยอมให้ข้าทรยศคนทั้งโลก');
      dmg.cancelled = true;
      log(s, `⚜️ ${who(me)} ยอมให้ข้าทรยศคนทั้งโลก: โยนความเสียหาย ${dmg.n} หน่วยไปให้ ${who(t)}`);
      fx(s, { kind: 'move', from: me.id, to: t.id, label: '⚜️ ทรยศ!' });
      noteDeed(s, me.id, t.id, 'attack');
      s.stack.splice(s.stack.indexOf(dmg), 0, { t: 'damage', src: dmg.src, tgt: t.id, n: dmg.n, via: dmg.via, el: dmg.el, cards: dmg.cards });
      return;
    }
    case 'nineLives': {
      const dmg = liveDamage(s, me.id);
      if (opt !== 'yes' || !dmg) return;
      spendTok(s, me, 3, 'เก้าหางเก้าชีวิต');
      dmg.cancelled = true;
      fx(s, { kind: 'guard', to: me.id, label: '🦊 เก้าหางเก้าชีวิต' });
      log(s, `🦊 ${who(me)} เก้าหางเก้าชีวิต: ยกเลิกความเสียหาย`);
      return;
    }
    case 'wolfLook': {
      if (!opt || opt === 'no') return;
      const t = getPlayer(s, d.src);
      spendTok(s, me, 3, 'หมาป่าเหลียวหลัง');
      let c: Card | undefined;
      if (opt === 'hand' && t.hand.length) c = t.hand.splice(randInt(s, t.hand.length), 1)[0];
      else if (opt.startsWith('eq:')) {
        const slot = opt.slice(3) as keyof typeof t.equip;
        c = t.equip[slot];
        if (c) delete t.equip[slot];
      }
      if (!c) return;
      me.hand.push(unmask(c));
      log(s, `✨ ${who(me)} หมาป่าเหลียวหลัง: เอา${opt === 'hand' ? 'การ์ดในมือ' : ` ${cardLabel(c)}`} ของ ${who(t)}`);
      fx(s, { kind: 'steal', from: t.id, to: me.id, label: 'หมาป่าเหลียวหลัง' });
      afterLoss(s, t, me, { take: true, hand: opt === 'hand', cards: [c] });
      return;
    }
    case 'heroesPick':
      for (const c of cards) {
        const i = s.discard.findIndex((x) => x.id === c.id);
        if (i >= 0) me.hand.push(s.discard.splice(i, 1)[0]);
      }
      if (cards.length) log(s, `⚜️ ${who(me)} รวบรวมคนเก่งใต้หล้า: เก็บ ${cards.map(cardLabel).join(', ')}`);
      return;
    case 'starShield': {
      const picked = [...(d.picked as string[])];
      if (opt && opt !== 'no') picked.push(opt);
      if (!picked.length) return;
      const more = opt !== 'no' && picked.length < me.stars!.length && alivePlayers(s).some((x) => !picked.includes(x.id));
      if (more) choice(s, 'starShield', me.id, { picked });
      else if (picked.length < me.stars!.length) choice(s, 'starShieldPay', me.id, { picked });
      else shieldWithStars(s, me, picked, me.stars!);
      return;
    }
    case 'starShieldPay':
      shieldWithStars(s, me, d.picked, cards);
      return;
    case 'starOmen': {
      const j = s.stack[s.stack.length - 1];
      if (!cards.length || j?.t !== 'judge' || !j.card) return;
      const c = cards[0];
      me.stars = me.stars!.filter((x) => x.id !== c.id);
      s.discard.push(c);
      log(s, `🌟 ${who(me)} ดาราพลิกชะตาฟ้า: เปลี่ยนผลตัดสิน${JUDGE_NAME[j.kind]}ของ ${who(getPlayer(s, j.who))} จาก ${cardLabel(j.card)} เป็น ${cardLabel(c)} (ดวงดาวเหลือ ${me.stars.length})`);
      fx(s, { kind: 'judge', to: j.who, label: `🌟 ดาราพลิกชะตาฟ้า: ${JUDGE_NAME[j.kind]}`, card: c, good: judgeGood(j.kind, c) });
      j.card = c;
      return;
    }
    case 'fateStars': {
      const j = s.stack[s.stack.length - 1];
      if (!cards.length || j?.t !== 'judge' || !j.card) return;
      const i = s.deck.findIndex((x) => x.id === cards[0].id);
      if (i < 0) return;
      spendTok(s, me, 2, 'ลิขิตชะตาฟ้า');
      const c = s.deck.splice(i, 1)[0];
      s.discard.push(c);
      log(s, `✨ ${who(me)} ลิขิตชะตาฟ้า: เปลี่ยนผลตัดสินของ ${who(getPlayer(s, j.who))} จาก ${cardLabel(j.card)} เป็น ${cardLabel(c)}`);
      fx(s, { kind: 'judge', to: j.who, label: `✨ ลิขิตชะตาฟ้า: ${JUDGE_NAME[j.kind]}`, card: c, good: judgeGood(j.kind, c) });
      j.card = c;
      return;
    }
    case 'kunReturn':
      if (opt === 'yes') {
        me.godForm = 'kun';
        log(s, `🐋 ${who(me)} กลับเป็นร่างคุน`);
        fx(s, { kind: 'gear', to: me.id, label: '🐋 ร่างคุน', clip: 'sunquangod-to-kun' });
      }
      return;
    case 'chainsPick':
      if (opt === 'recast' || !opt) {
        drawLog(s, me, 1, '⛓️ ร้อยโซ่ตรวนใหม่:');
        return;
      }
      choice(s, 'chainsPick2', me.id, { t1: opt });
      return;
    case 'chainsPick2': {
      if (opt === 'back') return choice(s, 'chainsPick', me.id, {});
      if (opt === 'recast' || !opt) {
        drawLog(s, me, 1, '⛓️ ร้อยโซ่ตรวนใหม่:');
        return;
      }
      const does = `${sameChain(s, d.t1, opt) ? 'ปลด' : 'ผูก'} ${who(getPlayer(s, d.t1))} กับ ${who(getPlayer(s, opt))}`;
      log(s, `⛓️ ${who(me)} ใช้โซ่ตรวน ${does}`);
      pushEffect(s, { kind: 'chains', src: me.id, tgt: d.t1, tgt2: opt }, `โซ่ตรวน ของ ${who(me)}: ${does}`);
      for (const id of [d.t1, opt]) if (id !== me.id) onTargeted(s, me, getPlayer(s, id), 'chains');
      return;
    }
    case 'fireRaidPay': {
      const t = getPlayer(s, d.tgt);
      if (!cards.length || !t.alive) {
        log(s, `🔥 ${who(me)} ไม่ทิ้งการ์ด — ไฟไม่ติด`);
        return;
      }
      if (isRed(cards[0]) !== d.red) throw new GameError(d.red ? 'ต้องเป็นการ์ดสีแดง' : 'ต้องเป็นการ์ดสีดำ');
      discardFrom(s, me, cards[0].id);
      log(s, `🔥 ${who(me)} ทิ้ง ${cardLabel(cards[0])}: เผาค่ายของ ${who(t)}!`);
      fx(s, { kind: 'tactic', from: me.id, to: t.id, label: '🔥 ลอบเผาค่าย', tactic: 'fireRaid' });
      s.stack.push({ t: 'damage', src: me.id, tgt: t.id, n: 1, via: 'tactic', el: 'fire', cards: d.card ? [d.card] : undefined });
      return;
    }
    case 'godStripPick': {
      const t = getPlayer(s, d.tgt);
      stripApply(s, t, opt, '👑', 'ราชโองการปลดอาวุธ: ', t.id === me.id ? null : me);
      return;
    }
    case 'baitGive': {
      const to = getPlayer(s, d.to);
      if (!cards.length || !to.alive) return;
      giveCard(me, to, cards[0].id);
      log(s, `🦊 ${who(me)} ชนะ ต้องมอบการ์ด 1 ใบให้ ${who(to)}`);
      fx(s, { kind: 'move', from: me.id, to: to.id, label: 'ยุแยงสองพยัคฆ์' });
      return;
    }
    case 'spearStrip': {
      if (!opt || opt === 'no') return;
      me.roundUsed.push('redBlack:red');
      // shuffled, so a card's place says nothing about when it was drawn
      choice(s, 'spearPick', me.id, { tgt: opt, order: shuffle(s, getPlayer(s, opt).hand.map((c) => c.id)) });
      return;
    }
    case 'spearPick': {
      const t = getPlayer(s, d.tgt);
      const c = removeCard(t, d.order[Number(opt!.slice(5))]);
      s.discard.push(c);
      destroyFx(s, me, t, c, 'แดงทลาย');
      noteDeed(s, me.id, t.id, 'attack');
      log(s, `⭐ ${who(me)} แดงทลาย: ทิ้ง ${cardLabel(c)} ของ ${who(t)}`);
      afterLoss(s, t, me, { hand: true, cards: [c] });
      return;
    }
    case 'phoenixRebirth': {
      const n = Math.min(tok(me), me.maxHp);
      if (opt !== 'yes' || me.hp > 0 || n < 1) return;
      me.gameUsed.push('phoenixRebirth');
      spendTok(s, me, tok(me), 'หงส์คืนชีพจากเถ้า');
      me.hp = n;
      fx(s, { kind: 'heal', to: me.id, label: `🔥 ${n}` });
      log(s, `🛡️ ${who(me)} หงส์คืนชีพจากเถ้า: พลังชีวิตกลับมาเป็น ${n} หน่วย`);
      return;
    }
    case 'tyrantUndying': {
      if (opt !== 'yes' || me.hp > 0) return;
      spendTok(s, me, 6, 'ทรราชไม่มีวันตาย');
      me.hp = 1;
      fx(s, { kind: 'heal', to: me.id, label: '⚜️ 1' });
      log(s, `👑 ${who(me)} ทรราชไม่มีวันตาย: กลับมามีพลังชีวิต 1 หน่วย`);
      const by = d.src ? s.players.find((x) => x.id === d.src) : undefined;
      drawLog(s, me, 2, 'ทรราชไม่มีวันตาย:');
      if (by?.alive && by.id !== me.id) s.stack.push({ t: 'damage', src: me.id, tgt: by.id, n: 1, via: 'skill' });
      return;
    }
    case 'twoTigersB':
      choice(s, 'twoTigersFirst', me.id, { a: d.a, b: opt });
      return;
    case 'twoTigersFirst': {
      const a = getPlayer(s, d.a);
      const b = getPlayer(s, d.b);
      const first = opt === b.id ? b : a;
      log(s, `🦊 ${who(me)} ยุแยงสองพยัคฆ์: ${who(a)} กับ ${who(b)} ต้องสู้กัน — ${who(first)} ออกการ์ดโจมตีก่อน`);
      fx(s, { kind: 'tactic', from: me.id, to: first.id, label: '🦊 ยุแยงสองพยัคฆ์' });
      s.stack.push({ t: 'duel', src: a.id, tgt: b.id, turnOf: first.id, bait: me.id });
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
    case 'stars':
      return me.stars ?? [];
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
    if (action.type !== 'respond' && action.type !== 'choose') throw new GameError('ต้องตอบคำถามก่อน');
    if (action.ask !== undefined && action.ask !== (s.prompt.asks?.[actorId] ?? s.prompt).ask) throw new GameError('คำถามนี้ผ่านไปแล้ว');
    if (s.prompt.asks) answerTogether(s, getPlayer(s, actorId), action);
    else if (action.type === 'respond') respond(s, getPlayer(s, actorId), action.cardIds);
    else throw new GameError('ต้องเลือกการ์ด');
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
  // an answer to a question someone else has settled in the meantime
  if ((action.type === 'respond' || action.type === 'choose') && action.ask !== undefined && action.ask !== s.prompt?.ask) throw new GameError('คำถามนี้ผ่านไปแล้ว');
  if (currentActor(s) !== actorId) throw new GameError('ยังไม่ถึงตาของคุณ');
  // while นางเจ๋าสี plays someone's turn, their actions are that player's
  const me = !s.prompt && playController(s) === actorId ? s.players[s.current] : getPlayer(s, actorId);

  if (s.prompt) {
    if (action.type === 'respond') respond(s, me, action.cardIds, action.pay);
    else if (action.type === 'choose') chooseOption(s, me, action.id);
    else throw new GameError('ต้องตอบสนองก่อน');
  } else if (s.stack.length > 0) {
    throw new GameError('รอสักครู่');
  } else if (action.type === 'endPlay') {
    log(s, `${who(me)} จบช่วงเล่นการ์ด`);
    s.stack.push({ t: 'turnEnd', stage: 0 });
  } else if (action.type === 'play') {
    const used = findUsable(me, action.cardId);
    play(s, me, action.cardId, action.target);
    cardUsed(s, me, used);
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

function respond(s: GameState, me: Player, cardIds: number[], pay = false) {
  const prompt = s.prompt!;
  if (pay && (!prompt.pay || cardIds.length)) throw new GameError('ใช้โทเคนแทนการ์ดไม่ได้');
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
      if (!c || !answersPrompt(me, prompt.kind, c, prompt.about, prompt.guardAlso, prompt.heartOnly)) throw new GameError('การ์ดไม่ตรงกับที่ต้องใช้');
      cards = [c];
    }
  }
  if (cards.some((c) => prompt.taken?.includes(c.id))) throw new GameError('การ์ดใบนี้ใช้ไปแล้ว');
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
      cardUsed(s, me, card);
    } else {
      task.waiting = (task.waiting ?? []).filter((id) => id !== me.id);
    }
    return;
  }

  if (task.t === 'aoeAsk') {
    // only noted for now: the card is played when this player's turn in the volley/barbarian comes
    const all = [...(task.answers[me.id] ?? []), cards.map((c) => c.id)];
    task.answers[me.id] = all;
    if (card && all.length < (task.two ? 2 : 1)) task.again = { ...task.again, [me.id]: newAsk(s) };
    else task.waiting = (task.waiting ?? []).filter((id) => id !== me.id);
    return;
  }

  if (prompt.kind === 'elixir' && task.t === 'dying') {
    if (card) {
      discardFrom(s, me, card.id);
      task.ask = undefined; // if that is not enough, everyone still in gets a fresh question
      const dying = getPlayer(s, task.who);
      if (kindOf(card) === 'poison' && dying.id === me.id) {
        dying.hp = 1;
        fx(s, { kind: 'heal', to: dying.id, label: '1' });
        log(s, `☠ ${who(me)} ใช้ยาพิษฝืนลมหายใจ พลังชีวิตกลับมาเป็น 1 หน่วย`);
        cardUsed(s, me, card);
        return;
      }
      dying.hp += 1;
      fx(s, { kind: 'heal', from: me.id, to: dying.id, label: '+1' });
      noteDeed(s, me.id, dying.id, 'help', 2);
      const spear = kindOf(card) !== 'elixir' && hasSkill(me, 'fourSpears');
      const adou = kindOf(card) !== 'elixir' && !spear && !(hasSkill(me, 'fiveBeasts') && isRed(card)) && hasSkill(me, 'protectADou') && card.suit === 'heart';
      if (adou) me.roundUsed.push('protectADou');
      const how = kindOf(card) === 'elixir' ? 'ยาวิเศษ' : spear ? `สี่วิถีทวนเงิน (${cardLabel(card)})` : adou ? `ปกป้องอาเต๊า (${cardLabel(card)})` : `ตำรับห้าสัตว์ (${CARD_DEFS[card.def].name} ${SUIT_SYMBOL[card.suit]})`;
      log(s, `🍑 ${who(me)} ใช้${how}ช่วย ${who(dying)} (พลังชีวิต ${dying.hp} หน่วย)`);
      if (me.id !== dying.id) {
        if (kindOf(card) === 'elixir' && (hasSkill(me, 'enemyFriend') || hasSkill(dying, 'enemyFriend'))) {
          draw(s, me, 1);
          draw(s, dying, 1);
          log(s, `🤝 มิตรในศัตรู: ${who(me)} กับ ${who(dying)} จั่วคนละ 1 ใบ`);
        }
        if (hasSkill(dying, 'jiangdongTiger') && kingdomOf(me) === 'wu') drawLog(s, me, 1, 'พยัคฆ์กังตั๋ง:');
      }
      cardUsed(s, me, card);
    } else {
      task.waiting = task.waiting?.filter((id) => id !== me.id);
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
      } else if (hasSkill(me, 'fourSpears') && kindOf(card) !== task.need && card.def !== 'secretArmy') {
        log(s, `🟡 ${who(me)} สี่วิถีทวนเงิน: ใช้ ${cardLabel(card)} แทน${task.need === 'guard' ? 'ตั้งรับ' : 'โจมตีไฟ'}`);
      } else {
        log(s, `${who(me)} ใช้${CARD_DEFS[card.def].name}${helper ? ` แทน ${who(getPlayer(s, task.who))} (ทัพเรือคุ้มกัน)` : ''}`);
      }
      // a guard card did the blocking, not the armor: no armor badge (it only shows when the armor itself works)
      fx(s, { kind: 'guard', to: task.who, from: helper ? me.id : undefined });
      task.used = [...(task.used ?? []), ...cards.filter((c) => kindOf(c) === 'guard').map((c) => c.id)];
      task.left = (task.left ?? 1) - 1;
      if (task.left <= 0) task.blocked = true;
      task.helpAsk = undefined;
      if (!alt) cardUsed(s, me, card);
    } else if (helper) {
      task.helpers = task.helpers?.filter((id) => id !== me.id);
    } else {
      failNeed(s, task);
    }
    return;
  }

  if (task.t === 'duel') {
    if (card) {
      discardFrom(s, me, card.id);
      log(s, `${who(me)} ทิ้งการ์ดโจมตีสู้ต่อ`);
      task.turnOf = task.turnOf === task.src ? task.tgt : task.src;
      cardUsed(s, me, card);
    } else if (pay) {
      spendTok(s, me, 1, 'ทวนกรีดนภา (แทนการ์ดโจมตี)');
      task.turnOf = task.turnOf === task.src ? task.tgt : task.src;
    } else {
      pop(s);
      const other = me.id === task.src ? task.tgt : task.src;
      log(s, `${who(me)} ยอมแพ้การประลอง`);
      // เตียวเสี้ยนเทพ's ยุแยงสองพยัคฆ์: the winner pays her a card
      const bait = task.bait ? s.players.find((x) => x.id === task.bait) : undefined;
      if (bait?.alive) choice(s, 'baitGive', other, { to: bait.id });
      s.stack.push({ t: 'damage', src: bait ? null : other, tgt: me.id, n: 1, via: bait ? 'loss' : task.rage ? 'skill' : 'tactic', duel: !bait && !task.rage, cards: task.card ? [task.card] : undefined });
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
  noteSuit(s, me, card);
  noteUse(s, me, card);

  if (def.slot) {
    // one weapon, one armor and one horse at a time: a new one replaces the old
    equipTo(s, me, card);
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
    case 'elixir':
      drinkElixir(s, me, target ?? me, 'ยาวิเศษ');
      return;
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

/** จูกัดเหลียงเทพ trades stars for as many cards of his hand: the ids of both, in any order. */
function swapStars(s: GameState, me: Player, ids: number[]) {
  const stars = (me.stars ?? []).filter((c) => ids.includes(c.id));
  const hand = me.hand.filter((c) => ids.includes(c.id));
  if (new Set(ids).size !== ids.length || stars.length + hand.length !== ids.length) throw new GameError('ไม่มีการ์ดใบนี้');
  if (!stars.length || stars.length !== hand.length) throw new GameError('ต้องเลือกดวงดาวกับการ์ดในมือจำนวนเท่ากัน');
  if (hand.some((c) => c.id === me.sealed?.card)) throw new GameError('การ์ดใบนี้ถูกผนึกไว้');
  // each card takes the other's place
  stars.forEach((c, i) => {
    me.stars![me.stars!.indexOf(c)] = hand[i];
    me.hand[me.hand.indexOf(hand[i])] = c;
  });
  me.turnUsed.push('starSwap');
  log(s, `🌟 ${who(me)} โคมเจ็ดดาว: แลกดวงดาวกับการ์ดในมือ ${stars.length} ใบ`);
}

function useSkill(s: GameState, me: Player, key: string, cardIds: number[], targetId?: string) {
  const spec = skillSpec(key);
  if (!spec || !activeSkills(me, tableFor(s)).some((x) => x.key === key)) throw new GameError('ใช้สกิลนี้ตอนนี้ไม่ได้');
  if (key === 'starSwap') return swapStars(s, me, cardIds);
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
  for (const c of cards) {
    noteUse(s, me, c);
    zitherFire(s, me, c);
  }
  switch (key) {
    // ---------------------------------------------------------------- ขุนพลเทพ
    case 'jadeSwords':
      choice(s, 'jadeMenu', me.id);
      return;
    case 'sevenArmies': {
      spendTok(s, me, tok(me), 'ทุ่มน้ำท่วมเจ็ดทัพ');
      fx(s, { kind: 'tactic', from: me.id, to: me.id, label: '🌊 ทุ่มน้ำท่วมเจ็ดทัพ' });
      log(s, `🌊 ${who(me)} ทุ่มน้ำท่วมเจ็ดทัพ: ผู้เล่นคนอื่นทุกคนเสียพลังชีวิต 1 หน่วย และทิ้งการ์ด 2 ใบ`);
      const others = fromCurrent(s).filter((x) => x.alive && x.id !== me.id).reverse();
      // as เทพพิโรธ: everyone loses the life first, then whoever is left throws, all choosing at once
      for (const x of others) choice(s, 'forceDiscard', x.id, { count: 2, why: 'ทุ่มน้ำท่วมเจ็ดทัพ', zone: 'equipAll', by: me.id });
      for (const x of others) s.stack.push({ t: 'damage', src: me.id, tgt: x.id, n: 1, via: 'loss' });
      return;
    }
    case 'gaopingCoup': {
      const t = target!;
      me.gameUsed.push('gaopingCoup');
      spendTok(s, me, tok(me), 'รัฐประหารสุสานเกาผิง');
      const got = [...t.hand.splice(0), ...equipCards(t).map(unmask)];
      t.equip = {};
      me.hand.push(...got);
      log(s, `✨ ${who(me)} รัฐประหารสุสานเกาผิง: ยึดการ์ดทั้งหมด ${got.length} ใบของ ${who(t)}`);
      fx(s, { kind: 'steal', from: t.id, to: me.id, label: '✨ รัฐประหารสุสานเกาผิง' });
      noteDeed(s, me.id, t.id, 'attack');
      s.stack.push({ t: 'damage', src: me.id, tgt: t.id, n: 1, via: 'loss' });
      if (got.length) afterLoss(s, t, me, { take: true, hand: true, cards: got });
      return;
    }
    case 'kunpengRise':
      spendTok(s, me, 3, 'คุนเผิงทะยานฟ้า');
      me.godForm = 'peng';
      log(s, `🦅 ${who(me)} คุนเผิงทะยานฟ้า: แปลงเป็นร่างเผิง!`);
      fx(s, { kind: 'gear', to: me.id, label: '🦅 แปลงร่างเผิง!', good: true, clip: 'sunquangod-to-peng' });
      return;
    case 'southStorm': {
      spendTok(s, me, tok(me), 'พายุใหญ่ทะเลใต้');
      fx(s, { kind: 'tactic', from: me.id, to: me.id, label: '🌊 พายุใหญ่ทะเลใต้' });
      const others = fromCurrent(s).filter((x) => x.alive && x.id !== me.id);
      for (const x of [...others].reverse()) s.stack.push({ t: 'judge', who: x.id, kind: 'southStorm', card: null, asked: false, by: me.id });
      return;
    }
    case 'chainShips': {
      const t = target!;
      spendTok(s, me, 1, 'ร้อยโซ่เรือรบ');
      if (t.chained) {
        log(s, `🔥⛓️ ${who(t)} ติดโซ่ตรวนอยู่ ไม่รับผลโซ่เพลิง`);
        return;
      }
      t.fireChain = true;
      log(s, `🔥⛓️ ${who(me)} ร้อยโซ่เรือรบ: ${who(t)} ติดโซ่เพลิง`);
      fx(s, { kind: 'tactic', from: me.id, to: t.id, label: '🔥⛓️ โซ่เพลิง' });
      return;
    }
    case 'redCliffBurn': {
      spendTok(s, me, 2, 'เผาทัพผาแดง');
      const burnt = fromCurrent(s).filter((x) => x.alive && x.fireChain);
      for (const x of s.players) x.fireChain = false;
      log(s, `🔥 ${who(me)} เผาทัพผาแดง! ${burnt.map(who).join(', ')} ถูกไฟเผา แล้วโซ่เพลิงหลุดทั้งหมด`);
      fx(s, { kind: 'tactic', from: me.id, to: (burnt[0] ?? me).id, label: '🔥 เผาทัพผาแดง' });
      for (const x of [...burnt].reverse()) s.stack.push({ t: 'damage', src: me.id, tgt: x.id, n: 1, via: 'skill', el: 'fire' });
      return;
    }
    case 'skyHalberd':
      me.turnUsed.push('skyHalberd');
      spendTok(s, me, 2, 'ทวนกรีดนภา');
      log(s, `⚔ ${who(me)} ทวนกรีดนภา: ท้าสู้กับ ${who(target!)} (${who(target!)} ต้องออกการ์ดโจมตีก่อน)`);
      fx(s, { kind: 'tactic', from: me.id, to: target!.id, tactic: 'duel', label: '💢 ทวนกรีดนภา' });
      noteDeed(s, me.id, target!.id, 'attack');
      s.stack.push({ t: 'duel', src: me.id, tgt: target!.id, turnOf: target!.id, rage: true });
      return;
    case 'godWrath': {
      spendTok(s, me, tok(me), 'เทพพิโรธ');
      fx(s, { kind: 'tactic', from: me.id, to: me.id, label: '💢 เทพพิโรธ' });
      const others = fromCurrent(s).filter((x) => x.alive && x.id !== me.id).reverse();
      // the damage lands on everyone first, then whoever is left throws two cards, all choosing at once
      for (const x of others) choice(s, 'forceDiscard', x.id, { count: 2, why: 'เทพพิโรธ', zone: 'equipAll', by: me.id });
      for (const x of others) s.stack.push({ t: 'damage', src: me.id, tgt: x.id, n: 1, via: 'skill' });
      return;
    }
    case 'twoTigers':
      me.turnUsed.push('twoTigers');
      spendTok(s, me, 4, 'ยุแยงสองพยัคฆ์');
      choice(s, 'twoTigersB', me.id, { a: target!.id });
      return;
    case 'nineTails': {
      const t = target!;
      spendTok(s, me, tok(me), 'เก้าหางคืนร่าง');
      const got = t.hand.splice(0);
      me.hand.push(...got);
      log(s, `🦊 ${who(me)} เก้าหางคืนร่าง: ${who(t)} มอบการ์ดในมือทั้งหมด ${got.length} ใบให้`);
      fx(s, { kind: 'steal', from: t.id, to: me.id, label: '🦊 เก้าหางคืนร่าง' });
      drawLog(s, t, 1, 'เก้าหางคืนร่าง:');
      if (got.length) afterLoss(s, t, me, { take: true, hand: true, cards: got });
      return;
    }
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
    case 'spearElixir':
      discardFrom(s, me, cards[0].id);
      drinkElixir(s, me, target!, `สี่วิถีทวนเงิน (${cardLabel(cards[0])} แทนยาวิเศษ)`);
      cardUsed(s, me, cards[0]);
      return;
    case 'spearFire':
      discardFrom(s, me, cards[0].id);
      s.stack.push({ t: 'strikeEnd', who: me.id });
      launchStrike(s, me, target!, cards, { quota: true, note: sname, el: 'fire' });
      cardUsed(s, me, cards[0]);
      return;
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
      noteDeed(s, me.id, target!.id, 'help');
      log(s, `💰 ${who(me)} ลงทุนคน: มอบการ์ด 1 ใบให้ ${who(target!)}`);
      return;
    }
    case 'gift': {
      me.turnUsed.push('gift');
      giveCard(me, target!, cards[0].id);
      me.noStrikeFemale = true;
      noteDeed(s, me.id, target!.id, 'help');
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
      noteDeed(s, me.id, target!.id, 'attack');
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
      s.stack.push({ t: 'aoeAsk', kind: 'sweep', src: me.id, targets: hit.map((p) => p.id), answers: {}, note: 'กวาดล้างโลหิต' });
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
      noteDeed(s, me.id, target!.id, 'help');
      if (target!.hp < target!.maxHp) {
        heal(s, target!, 1);
        log(s, `🍵 ${who(me)} ${sname}: มอบ ${cardLabel(cards[0])} ให้ ${who(target!)} ฟื้นพลังชีวิต 1 หน่วย`);
      } else drawLog(s, target!, 1, `ได้รับชาจาก ${who(me)} (พลังชีวิตเต็ม)`);
      return;
    }
    case 'taiping': {
      me.turnUsed.push('taiping');
      discardFrom(s, me, cards[0].id);
      noteDeed(s, me.id, target!.id, 'attack');
      log(s, `☯ ${who(me)} ${sname}: ทิ้ง ${cardLabel(cards[0])} เรียกสายฟ้าใส่ ${who(target!)}`);
      s.stack.push({ t: 'judge', who: me.id, kind: 'taiping', card: null, asked: false, about: target!.id });
      return;
    }
    case 'breakSiege':
    case 'joinAlliance':
    case 'shentingDuel': {
      me.turnUsed.push(key);
      const c = removeCard(me, cards[0].id);
      log(s, `${who(me)} ใช้สกิล ${sname} (${cardLabel(c)})`);
      const as: Record<string, CardKind> = { breakSiege: 'raid', joinAlliance: 'alliance', shentingDuel: 'duel' };
      useTactic(s, me, as[key], target, null, c.suit);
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
      noteDeed(s, me.id, target!.id, 'attack');
      choice(s, 'sevenStepsType', me.id, { tgt: target!.id });
      return;
    }
    case 'careForHeir': {
      me.turnUsed.push('careForHeir');
      for (const c of cards) giveCard(me, target!, c.id);
      noteDeed(s, me.id, target!.id, 'help');
      heal(s, me, 1);
      log(s, `👶 ${who(me)} ${sname}: มอบการ์ด 2 ใบให้ ${who(target!)} แล้วฟื้นพลังชีวิต 1 หน่วย (→ ${me.hp})`);
      return;
    }
    case 'ratCase': {
      me.turnUsed.push('ratCase');
      noteDeed(s, me.id, target!.id, 'attack');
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
    case 'chengduEdict': {
      me.turnUsed.push('chengduEdict');
      target!.bonusNext = (target!.bonusNext ?? 0) + 1;
      noteDeed(s, me.id, target!.id, 'help');
      log(s, `👑 ${who(me)} ${sname}: เทิร์นถัดไปของ ${who(target!)} โจมตีได้เพิ่ม 1 ครั้ง`);
      return;
    }
    case 'heirRegent': {
      me.turnUsed.push('heirRegent');
      log(s, `🟢 ${who(me)} ${sname}: ดูการ์ดในมือของ ${who(target!)}`);
      choice(s, 'heirLook', me.id, { of: target!.id });
      return;
    }
    case 'eighteenFlute': {
      me.turnUsed.push('eighteenFlute');
      discardFrom(s, me, cards[0].id);
      const shown = [revealTop(s), revealTop(s)].filter(Boolean) as Card[];
      log(s, `🎵 ${who(me)} ${sname}: ทิ้ง ${cardLabel(cards[0])} เปิดได้ ${shown.map(cardLabel).join(', ') || 'ไม่มีการ์ด'}`);
      for (const c of shown) fx(s, { kind: 'judge', to: me.id, label: sname, card: c, good: c.suit === 'heart' });
      for (const c of shown) {
        if (c.suit === 'heart') choice(s, 'fluteHeal', me.id);
        else {
          const i = s.discard.findIndex((x) => x.id === c.id);
          if (i >= 0) me.hand.push(s.discard.splice(i, 1)[0]);
        }
      }
      return;
    }
    case 'seizeTreasure': {
      me.turnUsed.push('seizeTreasure');
      choice(s, 'seizePick', me.id, { tgt: target!.id, give: cards[0].id });
      return;
    }
    case 'vanguardOpen': {
      me.turnUsed.push('vanguardOpen');
      discardFrom(s, me, cards[0].id);
      noteDeed(s, me.id, target!.id, 'attack');
      choice(s, 'vanguardPick', me.id, { tgt: target!.id });
      return;
    }
    case 'twinSwords': {
      discardFrom(s, me, cards[0].id);
      drawLog(s, me, 1, `สองดาบ: ทิ้ง ${CARD_DEFS[cards[0].def].name} แล้ว`);
      return;
    }
    case 'twinSchemes': {
      me.turnUsed.push('twinSchemes');
      discardFrom(s, me, cards[0].id);
      choice(s, 'twinSchemes', me.id);
      return;
    }
    case 'inventor': {
      choice(s, 'inventorMode', me.id);
      return;
    }
    case 'threePlans': {
      me.turnUsed.push('threePlans');
      discardFrom(s, me, cards[0].id);
      choice(s, 'threePlans', me.id);
      return;
    }
    case 'northernAdvance': {
      if ((me.tokens ?? 0) < 3) throw new GameError('ต้องมีโทเคนทัพเหนือ 3 อัน');
      me.tokens = (me.tokens ?? 0) - 3;
      me.turnUsed.push('northernAdvance');
      noteDeed(s, me.id, target!.id, 'attack');
      log(s, `⭐ ${who(me)} ${sname}: ทิ้งโทเคน 3 อัน ทำดาเมจ 1 หน่วยกับ ${who(target!)}`);
      fx(s, { kind: 'tactic', from: me.id, to: target!.id, label: sname });
      s.stack.push({ t: 'damage', src: me.id, tgt: target!.id, n: 1, via: 'skill' });
      return;
    }
    case 'escort': {
      me.turnUsed.push('escort');
      discardFrom(s, me, cards[0].id);
      target!.escorted = me.id;
      if (target!.id !== me.id) noteDeed(s, me.id, target!.id, 'help');
      log(s, `🛡️ ${who(me)} ${sname}: ดาเมจครั้งแรกที่ ${who(target!)} ได้รับก่อนเทิร์นหน้าของ ${who(me)} −1`);
      return;
    }
    case 'hiddenBlade': {
      me.turnUsed.push('hiddenBlade');
      discardFrom(s, me, cards[0].id);
      s.stack.push({ t: 'strikeEnd', who: me.id });
      launchStrike(s, me, target!, cards, { quota: true, note: sname, heartOnly: true });
      return;
    }
    case 'starCalendar': {
      me.turnUsed.push('starCalendar');
      choice(s, 'starCalendar', me.id);
      return;
    }
    case 'bewitch': {
      me.gameUsed.push('bewitch');
      target!.controlledBy = me.id;
      noteDeed(s, me.id, target!.id, 'attack');
      log(s, `💫 ${who(me)} ${sname}: ${who(me)} จะเป็นคนเล่นช่วงเล่นการ์ดในเทิร์นถัดไปของ ${who(target!)}`);
      return;
    }
    case 'sealPlan': {
      me.turnUsed.push('sealPlan');
      noteDeed(s, me.id, target!.id, 'attack');
      log(s, `🟢 ${who(me)} ${sname}: ดูการ์ดในมือของ ${who(target!)}`);
      choice(s, 'sealPick', me.id, { tgt: target!.id });
      return;
    }
    case 'secretLetter': {
      me.turnUsed.push('secretLetter');
      const c = removeCard(me, cards[0].id);
      (target!.letters ??= []).push(c);
      log(s, `✉️ ${who(me)} ${sname}: คว่ำการ์ด 1 ใบไว้หน้า ${who(target!)}`);
      fx(s, { kind: 'move', from: me.id, to: target!.id, label: sname });
      return;
    }
    case 'lecture': {
      me.turnUsed.push('lecture');
      const n = alivePlayers(s).length;
      ensureDeck(s, n);
      const shown: Card[] = [];
      for (let i = 0; i < n && s.deck.length; i++) shown.push(s.deck.pop()!);
      s.table = shown;
      log(s, `📚 ${who(me)} ${sname}: เปิดการ์ด ${shown.map(cardLabel).join(', ')} — ทุกคนเลือกเก็บคนละ 1 ใบ`);
      // pushed in reverse: Lu Zhi picks first, then the others in seat order; the leftovers go to the discard pile
      choice(s, 'tableClear', me.id);
      const order: Player[] = [];
      for (let i = 0; i < s.players.length; i++) {
        const x = s.players[(me.seat + i) % s.players.length];
        if (x.alive) order.push(x);
      }
      for (const x of order.reverse()) choice(s, 'lecturePick', x.id);
      return;
    }
    case 'burnCamps': {
      me.gameUsed.push('burnCamps');
      log(s, `🔥 ${who(me)} เผาค่ายเจ็ดร้อยลี้!`);
      const n = s.players.length;
      const victims: Player[] = [];
      for (let i = 1; i < n; i++) {
        const p = s.players[(me.seat + i) % n];
        if (p.alive && strippable(p).length > 0) victims.push(p);
      }
      for (const v of victims.reverse()) {
        noteDeed(s, me.id, v.id, 'attack');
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
  const w = weaponOf(src);
  if (!w) return;
  const name = CARD_DEFS[w.def].name;
  const dropRandom = (why: string) => {
    if (!tgt.hand.length) return;
    const c = tgt.hand.splice(randInt(s, tgt.hand.length), 1)[0];
    s.discard.push(c);
    fx(s, { kind: 'gear', to: tgt.id, gear: w.def, label: `${name}: ทิ้ง ${CARD_DEFS[c.def].name}`, good: false });
    log(s, `${why} ${who(tgt)} ทิ้ง ${cardLabel(c)}`);
    afterLoss(s, tgt, src, { hand: true });
  };
  switch (w.def) {
    case 'ironSword':
      dropRandom(`🗡️ ${name} ปลดอาวุธ:`);
      return;
    case 'longSpear': {
      if (vaulted(tgt)) return;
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
