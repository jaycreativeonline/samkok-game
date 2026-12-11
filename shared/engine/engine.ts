import { buildDeck, CARD_DEFS, cardLabel, isRed, kindOf } from './cards';
import { GENERALS, hasSkill } from './generals';
import { randInt, shuffle } from './rng';
import { cannotPlayReason, handLimit, validTargets } from './rules';
import type { Action, Card, GameState, Player, Role, SeatInfo, Task, Winner } from './types';

export const ROLE_NAMES: Record<Role, string> = {
  ruler: 'เจ้าผู้ครอง',
  loyal: 'ขุนพลภักดี',
  rebel: 'กบฏ',
  spy: 'ไส้ศึก',
};

export const WINNER_TEXT: Record<Winner, string> = {
  ruler: 'ฝ่ายเจ้าผู้ครองชนะ!',
  rebel: 'ฝ่ายกบฏชนะ!',
  spy: 'ไส้ศึกชนะ!',
};

const ROLE_SETS: Record<number, Role[]> = {
  4: ['ruler', 'loyal', 'rebel', 'spy'],
  5: ['ruler', 'loyal', 'rebel', 'rebel', 'spy'],
  6: ['ruler', 'loyal', 'rebel', 'rebel', 'rebel', 'spy'],
  7: ['ruler', 'loyal', 'loyal', 'rebel', 'rebel', 'rebel', 'spy'],
  8: ['ruler', 'loyal', 'loyal', 'rebel', 'rebel', 'rebel', 'rebel', 'spy'],
};

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;
const LOG_LIMIT = 60;

export class GameError extends Error {}

// ---------------------------------------------------------------- setup

export interface GameOptions {
  /** Let players choose their general (default). false = deal generals at random. */
  pickGenerals?: boolean;
}

const RULER_CHOICES = 4;
const PLAYER_CHOICES = 3;

export function createGame(seats: SeatInfo[], seed: number, opts: GameOptions = {}): GameState {
  if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) {
    throw new GameError(`ต้องมีผู้เล่น ${MIN_PLAYERS}-${MAX_PLAYERS} คน`);
  }
  const s: GameState = {
    version: 1,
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
    log: [],
    winner: null,
    turn: 1,
    seq: 0,
    heat: {},
  };
  s.deck = shuffle(s, buildDeck());
  const roles = shuffle(s, [...ROLE_SETS[seats.length]]);
  s.pool = shuffle(s, Object.keys(GENERALS));

  // The ruler sits in seat 0 and takes the first turn; the rest keep their order.
  const rulerIdx = roles.indexOf('ruler');
  const order = seats.map((_, i) => (i + rulerIdx) % seats.length);
  s.players = order.map((seatIdx, seat) => {
    const info = seats[seatIdx];
    return {
      id: info.id,
      name: info.name,
      seat,
      general: '',
      role: roles[seatIdx],
      hp: 0,
      maxHp: 0,
      hand: [],
      equip: {},
      alive: true,
      isBot: info.isBot,
      strikesUsed: 0,
    };
  });
  for (const p of s.players) s.heat[p.id] = 0;

  if (opts.pickGenerals === false) {
    for (const p of s.players) p.general = s.pool.shift()!;
    finishSetup(s);
  } else {
    log(s, `${s.players[0].name} เป็นเจ้าผู้ครอง — เริ่มเลือกขุนพล`);
    offerPick(s);
  }
  return s;
}

/** Offer the current player a few generals from the pool. */
function offerPick(s: GameState) {
  const p = s.players[s.current];
  shuffle(s, s.pool);
  const n = Math.min(p.role === 'ruler' ? RULER_CHOICES : PLAYER_CHOICES, s.pool.length);
  s.pickOptions = s.pool.slice(0, n);
  s.prompt = {
    player: p.id,
    kind: 'pick',
    reason: p.role === 'ruler' ? 'คุณเป็นเจ้าผู้ครอง เลือกขุนพลก่อนใคร (ทุกคนจะเห็น)' : 'เลือกขุนพลของคุณ',
  };
}

function pickGeneral(s: GameState, me: Player, general: string) {
  if (!s.pickOptions.includes(general)) throw new GameError('เลือกขุนพลนี้ไม่ได้');
  me.general = general;
  s.pool = s.pool.filter((g) => g !== general);
  s.pickOptions = [];
  s.prompt = null;
  log(s, me.role === 'ruler' ? `เจ้าผู้ครอง ${me.name} เลือก ${GENERALS[general].name}` : `${me.name} เลือกขุนพลแล้ว`);
  if (s.current + 1 < s.players.length) {
    s.current++;
    offerPick(s);
  } else {
    finishSetup(s);
  }
}

/** Everyone has a general: set life, deal starting hands and begin the first turn. */
function finishSetup(s: GameState) {
  const n = s.players.length;
  for (const p of s.players) {
    p.maxHp = GENERALS[p.general].hp + (p.role === 'ruler' && n >= 5 ? 1 : 0);
    p.hp = p.maxHp;
    draw(s, p, 4);
  }
  s.current = 0;
  s.pool = [];
  log(s, `เริ่มเกม! ${s.players[0].name} (${GENERALS[s.players[0].general].name}) เป็นเจ้าผู้ครอง`);
  startTurn(s);
}

// ---------------------------------------------------------------- helpers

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

function draw(s: GameState, p: Player, n: number) {
  for (let i = 0; i < n; i++) {
    if (s.deck.length === 0) {
      if (s.discard.length === 0) return;
      s.deck = shuffle(s, s.discard);
      s.discard = [];
      log(s, 'สับกองทิ้งเป็นกองจั่วใหม่');
    }
    p.hand.push(s.deck.pop()!);
  }
}

/** Lu Bu on horseback: once per turn, a blocked strike may be made again. */
function strikeBlocked(s: GameState, task: Extract<Task, { t: 'need' }>) {
  if (!task.fromStrike) return;
  const a = getPlayer(s, task.src);
  if (!a.alive || a.chargeUsed || !hasSkill(a, 'matchless')) return;
  if (!a.equip.horsePlus && !a.equip.horseMinus) return;
  a.chargeUsed = true;
  a.strikesUsed = Math.max(0, a.strikesUsed - 1);
  log(s, `🐎 ${who(a)} ม้าเซ็กเธาว์: การโจมตีถูกป้องกัน โจมตีซ้ำได้อีก 1 ครั้ง`);
}

function judge(s: GameState): Card | null {
  if (s.deck.length === 0) {
    s.deck = shuffle(s, s.discard);
    s.discard = [];
  }
  const c = s.deck.pop();
  if (!c) return null;
  s.discard.push(c);
  return c;
}

function takeFromHand(p: Player, cardId: number): Card {
  const i = p.hand.findIndex((c) => c.id === cardId);
  if (i < 0) throw new GameError('ไม่มีการ์ดใบนี้ในมือ');
  return p.hand.splice(i, 1)[0];
}

function allCards(p: Player): Card[] {
  return [...p.hand, ...(Object.values(p.equip) as Card[])];
}

/** Removes a random card (hand or equipment). Returns it and whether it came from the hand. */
function removeRandomCard(s: GameState, p: Player): { card: Card; fromHand: boolean } | null {
  const pool = allCards(p);
  if (pool.length === 0) return null;
  const card = pool[randInt(s, pool.length)];
  const hi = p.hand.indexOf(card);
  if (hi >= 0) {
    p.hand.splice(hi, 1);
    return { card, fromHand: true };
  }
  for (const slot of Object.keys(p.equip) as (keyof typeof p.equip)[]) {
    if (p.equip[slot] === card) delete p.equip[slot];
  }
  return { card, fromHand: false };
}

function heal(p: Player, n: number) {
  p.hp = Math.min(p.maxHp, p.hp + n);
}

function cardCount(p: Player) {
  return allCards(p).length;
}

function tableFor(s: GameState) {
  return s.players.map((p) => ({ ...p, cardCount: cardCount(p) }));
}

/** Who has to act next (null when the game is over). */
export function currentActor(s: GameState): string | null {
  if (s.phase === 'over') return null;
  if (s.prompt) return s.prompt.player;
  return s.players[s.current].id;
}

function adjustHeat(s: GameState, src: Player, tgt: Player) {
  if (src.id === tgt.id) return;
  if (tgt.role === 'ruler') s.heat[src.id] += 2;
  else if (s.heat[tgt.id] > 0) s.heat[src.id] -= 1;
  else if (s.heat[tgt.id] < 0) s.heat[src.id] += 1;
}

// ---------------------------------------------------------------- turn flow

function startTurn(s: GameState) {
  const p = s.players[s.current];
  p.strikesUsed = 0;
  p.chargeUsed = false;
  p.poisoned = false;
  p.poisonUsed = false;
  s.phase = 'play';
  const n = 2 + (hasSkill(p, 'drawBonus') ? 1 : 0);
  draw(s, p, n);
  log(s, `— เทิร์นที่ ${s.turn}: ${who(p)} จั่ว ${n} ใบ`);
}

function endTurn(s: GameState) {
  if (s.phase === 'over') return;
  const n = s.players.length;
  let next = s.current;
  for (let i = 1; i <= n; i++) {
    const idx = (s.current + i) % n;
    if (s.players[idx].alive) {
      next = idx;
      break;
    }
  }
  s.current = next;
  s.turn++;
  startTurn(s);
}

function beginDiscardOrEnd(s: GameState) {
  const p = s.players[s.current];
  const excess = p.hand.length - handLimit(p);
  if (excess > 0) {
    s.phase = 'discard';
    s.prompt = { player: p.id, kind: 'discard', count: excess, reason: `ทิ้งการ์ด ${excess} ใบ (ถือได้ไม่เกิน ${handLimit(p)} ใบ)` };
  } else {
    endTurn(s);
  }
}

// ---------------------------------------------------------------- death & victory

function checkWinner(s: GameState): Winner | null {
  const alive = s.players.filter((p) => p.alive);
  const ruler = s.players.find((p) => p.role === 'ruler')!;
  if (!ruler.alive) {
    return alive.length === 1 && alive[0].role === 'spy' ? 'spy' : 'rebel';
  }
  if (alive.every((p) => p.role === 'ruler' || p.role === 'loyal')) return 'ruler';
  return null;
}

function kill(s: GameState, p: Player, killerId: string | null) {
  p.alive = false;
  p.hp = 0;
  s.discard.push(...allCards(p));
  p.hand = [];
  p.equip = {};
  log(s, `☠ ${who(p)} สิ้นชีพ — เปิดเผยว่าเป็น${ROLE_NAMES[p.role]}`);
  // Anything still waiting on the dead player is dropped.
  s.stack = s.stack.filter((t) => !('who' in t && t.who === p.id && t.t !== 'dying'));

  const w = checkWinner(s);
  if (w) {
    s.winner = w;
    s.phase = 'over';
    s.prompt = null;
    s.stack = [];
    log(s, `🏆 ${WINNER_TEXT[w]}`);
    return;
  }
  const killer = killerId ? s.players.find((x) => x.id === killerId) : undefined;
  if (killer && killer.alive) {
    if (p.role === 'rebel') {
      draw(s, killer, 3);
      log(s, `${who(killer)} ได้รางวัลจั่ว 3 ใบจากการกำจัดกบฏ`);
    } else if (p.role === 'loyal' && killer.role === 'ruler') {
      s.discard.push(...allCards(killer));
      killer.hand = [];
      killer.equip = {};
      log(s, `${who(killer)} สังหารขุนพลภักดีของตน ต้องทิ้งการ์ดทั้งหมด`);
    }
  }
}

// ---------------------------------------------------------------- task processing

function hasKind(p: Player, kind: string) {
  return p.hand.some((c) => kindOf(c) === kind);
}

/** Asking order for rescue: start from the current player, clockwise, alive only. */
function rescueOrder(s: GameState): Player[] {
  const n = s.players.length;
  const out: Player[] = [];
  for (let i = 0; i < n; i++) {
    const p = s.players[(s.current + i) % n];
    if (p.alive) out.push(p);
  }
  return out;
}

/** Advance the stack until input is needed or nothing is left. */
function run(s: GameState) {
  let guard = 0;
  while (!s.prompt && s.stack.length > 0 && s.phase !== 'over') {
    if (++guard > 1000) throw new Error('engine loop');
    const task = s.stack[s.stack.length - 1];
    step(s, task);
  }
  if (s.phase === 'over') return;
  if (!s.prompt && s.stack.length === 0) {
    const cur = s.players[s.current];
    if (!cur.alive) {
      endTurn(s);
    }
  }
}

function pop(s: GameState) {
  s.stack.pop();
}

function step(s: GameState, task: Task) {
  switch (task.t) {
    case 'need': {
      const p = getPlayer(s, task.who);
      if (!p.alive) return pop(s);
      if (task.need === 'guard' && !task.armorChecked) {
        task.armorChecked = true;
        if (p.equip.armor) {
          const c = judge(s);
          if (c) {
            log(s, `${who(p)} ใช้เกราะหนังแรด เปิดตัดสินได้ ${cardLabel(c)}`);
            if (isRed(c)) {
              // A red judgment blocks the attack outright, even Lu Bu's.
              log(s, `→ ตั้งรับสำเร็จ!`);
              strikeBlocked(s, task);
              return pop(s);
            }
          }
        }
      }
      if (hasKind(p, task.need)) {
        const left = task.left ?? 1;
        s.prompt = { player: p.id, kind: task.need, reason: left > 1 ? `${task.reason} (ต้องใช้ ${left} ใบ)` : task.reason };
        return;
      }
      return failNeed(s, task);
    }
    case 'damage': {
      pop(s);
      const tgt = getPlayer(s, task.tgt);
      if (!tgt.alive) return;
      tgt.hp -= task.n;
      const src = task.src ? getPlayer(s, task.src) : null;
      log(s, `💥 ${who(tgt)} เสียพลัง ${task.n}${src ? ` จาก ${who(src)}` : ''} (เหลือ ${tgt.hp})`);
      s.stack.push({ t: 'afterDamage', tgt: tgt.id, n: task.n });
      if (tgt.hp <= 0) s.stack.push({ t: 'dying', who: tgt.id, src: task.src, idx: 0 });
      return;
    }
    case 'afterDamage': {
      pop(s);
      const tgt = getPlayer(s, task.tgt);
      if (tgt.alive && hasSkill(tgt, 'drawOnDamaged')) {
        draw(s, tgt, task.n);
        log(s, `${who(tgt)} ใช้สกิล ฉวยโอกาส จั่ว ${task.n} ใบ`);
      }
      return;
    }
    case 'dying': {
      const p = getPlayer(s, task.who);
      if (!p.alive || p.hp > 0) return pop(s);
      if (task.idx === 0) log(s, `⚠ ${who(p)} ใกล้ตาย! ต้องการยาวิเศษ ${1 - p.hp} ขวด`);
      const order = rescueOrder(s);
      const canSave = (x: Player) => hasKind(x, 'elixir') || (x.id === p.id && hasKind(x, 'poison'));
      while (task.idx < order.length && !canSave(order[task.idx])) task.idx++;
      if (task.idx >= order.length) {
        pop(s);
        kill(s, p, task.src);
        return;
      }
      const asker = order[task.idx];
      s.prompt = {
        player: asker.id,
        kind: 'elixir',
        about: p.id,
        reason: asker.id === p.id ? `คุณกำลังจะตาย! ใช้ยาวิเศษหรือยาพิษช่วยตัวเองไหม?` : `${who(p)} กำลังจะตาย ใช้ยาวิเศษช่วยไหม?`,
      };
      return;
    }
    case 'duel': {
      const a = getPlayer(s, task.src);
      const b = getPlayer(s, task.tgt);
      if (!a.alive || !b.alive) return pop(s);
      const p = getPlayer(s, task.turnOf);
      if (hasKind(p, 'strike')) {
        s.prompt = { player: p.id, kind: 'strike', reason: `ท้าประลอง: ทิ้งการ์ดโจมตี ไม่งั้นเสียพลัง 1` };
        return;
      }
      pop(s);
      const other = p.id === a.id ? b : a;
      log(s, `${who(p)} แพ้การประลอง`);
      s.stack.push({ t: 'damage', src: other.id, tgt: p.id, n: 1 });
      return;
    }
  }
}

function failNeed(s: GameState, task: Extract<Task, { t: 'need' }>) {
  pop(s);
  const tgt = getPlayer(s, task.who);
  const src = getPlayer(s, task.src);
  s.stack.push({ t: 'damage', src: src.id, tgt: tgt.id, n: task.dmg });
}

// ---------------------------------------------------------------- actions

export function applyAction(prev: GameState, actorId: string, action: Action): GameState {
  if (prev.phase === 'over') throw new GameError('เกมจบแล้ว');
  const s: GameState = structuredClone(prev);
  if (currentActor(s) !== actorId) throw new GameError('ยังไม่ถึงตาของคุณ');
  const me = getPlayer(s, actorId);

  if (s.prompt?.kind === 'pick') {
    if (action.type !== 'pick') throw new GameError('ต้องเลือกขุนพลก่อน');
    pickGeneral(s, me, action.general);
  } else if (s.prompt) {
    if (action.type !== 'respond') throw new GameError('ต้องตอบสนองก่อน');
    respond(s, me, action.cardIds);
  } else if (action.type === 'endPlay') {
    log(s, `${who(me)} จบช่วงเล่นการ์ด`);
    beginDiscardOrEnd(s);
  } else if (action.type === 'play') {
    play(s, me, action.cardId, action.target);
  } else {
    throw new GameError('คำสั่งไม่ถูกต้อง');
  }
  run(s);
  s.seq++;
  return s;
}

function respond(s: GameState, me: Player, cardIds: number[]) {
  const prompt = s.prompt!;
  if (prompt.kind === 'discard') {
    const need = prompt.count ?? 0;
    if (new Set(cardIds).size !== need) throw new GameError(`ต้องเลือกทิ้ง ${need} ใบ`);
    const cards = cardIds.map((id) => takeFromHand(me, id));
    s.discard.push(...cards);
    log(s, `${who(me)} ทิ้ง ${cards.map(cardLabel).join(', ')}`);
    s.prompt = null;
    endTurn(s);
    return;
  }

  const task = s.stack[s.stack.length - 1];
  if (cardIds.length > 1) throw new GameError('เลือกได้ 1 ใบ');
  const card = cardIds.length === 1 ? me.hand.find((c) => c.id === cardIds[0]) : undefined;
  const selfPoison = !!card && kindOf(card) === 'poison' && prompt.kind === 'elixir' && prompt.about === me.id;
  if (cardIds.length === 1 && (!card || (kindOf(card) !== prompt.kind && !selfPoison))) throw new GameError('การ์ดไม่ตรงกับที่ต้องใช้');
  s.prompt = null;

  if (prompt.kind === 'elixir' && task.t === 'dying') {
    if (card) {
      s.discard.push(takeFromHand(me, card.id));
      const dying = getPlayer(s, task.who);
      if (selfPoison) {
        dying.hp = 1;
        log(s, `☠ ${who(me)} ใช้ยาพิษฝืนลมหายใจ พลังกลับมาเป็น 1`);
        return;
      }
      const n = 1 + (hasSkill(me, 'healBonus') ? 1 : 0);
      dying.hp += n;
      if (dying.role === 'ruler' && me.id !== dying.id) s.heat[me.id] -= 2;
      log(s, `🍑 ${who(me)} ใช้ยาวิเศษช่วย ${who(dying)} (+${n} → ${dying.hp})`);
    } else {
      task.idx++;
    }
    return;
  }

  if (task.t === 'need') {
    if (card) {
      s.discard.push(takeFromHand(me, card.id));
      log(s, `${who(me)} ใช้${CARD_DEFS[card.def].name}`);
      if (kindOf(card) === 'guard' && hasSkill(me, 'drawOnGuard')) {
        draw(s, me, 1);
        log(s, `${who(me)} ใช้สกิล ทะลวงทัพ จั่ว 1 ใบ`);
      }
      task.left = (task.left ?? 1) - 1;
      if (task.left <= 0) {
        if (kindOf(card) === 'guard') strikeBlocked(s, task);
        pop(s);
      }
    } else {
      failNeed(s, task);
    }
    return;
  }

  if (task.t === 'duel') {
    if (card) {
      s.discard.push(takeFromHand(me, card.id));
      log(s, `${who(me)} ทิ้งการ์ดโจมตีสู้ต่อ`);
      task.turnOf = task.turnOf === task.src ? task.tgt : task.src;
    } else {
      pop(s);
      const other = me.id === task.src ? task.tgt : task.src;
      log(s, `${who(me)} ยอมแพ้การประลอง`);
      s.stack.push({ t: 'damage', src: other, tgt: me.id, n: 1 });
    }
    return;
  }
  throw new Error('prompt without matching task');
}

function play(s: GameState, me: Player, cardId: number, targetId?: string) {
  const card = me.hand.find((c) => c.id === cardId);
  if (!card) throw new GameError('ไม่มีการ์ดใบนี้ในมือ');
  const def = CARD_DEFS[card.def];
  const reason = cannotPlayReason(me, card);
  if (reason) throw new GameError(reason);

  let target: Player | undefined;
  if (def.needsTarget) {
    if (!targetId) throw new GameError('ต้องเลือกเป้าหมาย');
    if (!validTargets(tableFor(s), me.id, card).includes(targetId)) throw new GameError('เลือกเป้าหมายนี้ไม่ได้');
    target = getPlayer(s, targetId);
  }

  takeFromHand(me, card.id);
  const name = def.name;

  if (def.slot) {
    const old = me.equip[def.slot];
    if (old) s.discard.push(old);
    me.equip[def.slot] = card;
    log(s, `${who(me)} สวมใส่ ${name}`);
    return;
  }
  s.discard.push(card);

  switch (def.kind) {
    case 'strike': {
      me.strikesUsed++;
      const poisonBonus = me.poisoned ? 1 : 0;
      me.poisoned = false;
      adjustHeat(s, me, target!);
      const matchless = hasSkill(me, 'matchless');
      log(s, `⚔ ${who(me)} โจมตี ${who(target!)}${matchless ? ' (ศึกด่านหูเหลา: ต้องตั้งรับ 2 ใบ)' : ''}${poisonBonus ? ' 🧪 ยาพิษ +1 ดาเมจ' : ''}`);
      s.stack.push({
        t: 'need',
        who: target!.id,
        need: 'guard',
        src: me.id,
        dmg: 1 + poisonBonus,
        fromStrike: true,
        armorChecked: false,
        left: matchless ? 2 : 1,
        reason: `${who(me)} โจมตีคุณ! ใช้ตั้งรับไหม?`,
      });
      return;
    }
    case 'elixir': {
      const n = 1 + (hasSkill(me, 'healBonus') ? 1 : 0);
      heal(me, n);
      log(s, `🍑 ${who(me)} ใช้ยาวิเศษ ฟื้นพลัง (→ ${me.hp})`);
      return;
    }
    case 'poison':
      me.poisoned = true;
      me.poisonUsed = true;
      log(s, `🧪 ${who(me)} ชโลมอาวุธด้วยยาพิษ การโจมตีครั้งถัดไป +1 ดาเมจ`);
      return;
    case 'supply':
      draw(s, me, 2);
      log(s, `${who(me)} ใช้${name} จั่ว 2 ใบ`);
      return;
    case 'feast':
      for (const p of s.players) if (p.alive) heal(p, 1);
      log(s, `${who(me)} จัด${name} ทุกคนฟื้นพลัง 1`);
      return;
    case 'sabotage':
    case 'raid': {
      adjustHeat(s, me, target!);
      const got = removeRandomCard(s, target!);
      if (!got) return;
      if (def.kind === 'sabotage') {
        s.discard.push(got.card);
        log(s, `🔥 ${who(me)} ${name} ${who(target!)} — ทิ้ง ${cardLabel(got.card)}`);
      } else {
        me.hand.push(got.card);
        log(s, `${who(me)} ${name} ${who(target!)} — ได้การ์ด${got.fromHand ? 'จากมือ 1 ใบ' : ` ${cardLabel(got.card)}`}`);
      }
      return;
    }
    case 'duel':
      adjustHeat(s, me, target!);
      log(s, `${who(me)} ท้าประลอง ${who(target!)}`);
      s.stack.push({ t: 'duel', src: me.id, tgt: target!.id, turnOf: target!.id });
      return;
    case 'volley':
    case 'barbarian': {
      log(s, `${who(me)} ใช้${name}!`);
      const need = def.kind === 'volley' ? 'guard' : 'strike';
      const n = s.players.length;
      const targets: Player[] = [];
      for (let i = 1; i < n; i++) {
        const p = s.players[(me.seat + i) % n];
        if (p.alive) targets.push(p);
      }
      // push in reverse so the next player clockwise answers first
      for (const t of targets.reverse()) {
        s.stack.push({
          t: 'need',
          who: t.id,
          need,
          src: me.id,
          dmg: 1,
          fromStrike: false,
          armorChecked: false,
          reason: `${name}! ทิ้ง${CARD_DEFS[need].name} ไม่งั้นเสียพลัง 1`,
        });
      }
      return;
    }
    default:
      throw new GameError('ใช้การ์ดนี้ตอนนี้ไม่ได้');
  }
}
