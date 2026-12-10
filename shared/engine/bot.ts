import { CARD_DEFS, kindOf } from './cards';
import { currentActor, getPlayer } from './engine';
import { attackRange, cannotPlayReason, distance, validTargets } from './rules';
import type { Action, Card, GameState, Player } from './types';
import { publicView } from './view';

/**
 * A simple rule-based bot. It only uses information its player could know:
 * its own hand and role, public roles (ruler / dead players) and the public "heat" score.
 */
export function botAction(s: GameState, botId: string): Action {
  if (currentActor(s) !== botId) throw new Error('not bot turn');
  const me = getPlayer(s, botId);
  if (s.prompt?.kind === 'pick') return { type: 'pick', general: choosePick(s.pickOptions) };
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

/** Bots prefer sturdier generals with strong skills. */
const PICK_ORDER = ['caocao', 'zhaoyun', 'guanyu', 'zhangfei', 'lubu', 'liubei', 'sunquan', 'zhugeliang', 'diaochan'];
function choosePick(options: string[]): string {
  return [...options].sort((a, b) => PICK_ORDER.indexOf(a) - PICK_ORDER.indexOf(b))[0];
}

function answerPrompt(s: GameState, me: Player): Action {
  const prompt = s.prompt!;
  if (prompt.kind === 'discard') {
    const n = prompt.count ?? 0;
    const sorted = [...me.hand].sort((a, b) => cardValue(me, a) - cardValue(me, b));
    return { type: 'respond', cardIds: sorted.slice(0, n).map((c) => c.id) };
  }
  let card = me.hand.find((c) => kindOf(c) === prompt.kind);
  // When it's our own life on the line, poison works as a last resort.
  if (!card && prompt.kind === 'elixir' && prompt.about === me.id) card = me.hand.find((c) => kindOf(c) === 'poison');
  if (!card) return { type: 'respond', cardIds: [] };

  if (prompt.kind === 'elixir') {
    const task = s.stack[s.stack.length - 1];
    if (task.t !== 'dying') return { type: 'respond', cardIds: [] };
    const dying = getPlayer(s, task.who);
    const save = dying.id === me.id || attitude(s, me, dying) < 0;
    return { type: 'respond', cardIds: save ? [card.id] : [] };
  }
  // Guard / strike when attacked or dueling: defend, unless there aren't enough cards to succeed
  // (e.g. Lu Bu needs two guards) — then keep the card instead of wasting it.
  const task = s.stack[s.stack.length - 1];
  if (task?.t === 'need') {
    const have = me.hand.filter((c) => kindOf(c) === prompt.kind).length;
    if (have < (task.left ?? 1)) return { type: 'respond', cardIds: [] };
  }
  return { type: 'respond', cardIds: [card.id] };
}

function cardValue(me: Player, c: Card): number {
  switch (kindOf(c)) {
    case 'elixir':
      return 10;
    case 'guard':
      return 8;
    case 'poison':
      return 7;
    case 'strike':
      return me.hand.filter((x) => kindOf(x) === 'strike').length > 1 ? 3 : 6;
    case 'weapon':
    case 'armor':
    case 'horsePlus':
    case 'horseMinus':
      return 2;
    default:
      return 5;
  }
}

function playTurn(s: GameState, me: Player): Action {
  const table = publicView(s).players;
  const playable = me.hand.filter((c) => !cannotPlayReason(me, c));
  const byKind = (k: string) => playable.filter((c) => kindOf(c) === k);
  const enemies = (ids: string[]) =>
    ids
      .map((id) => getPlayer(s, id))
      .filter((p) => attitude(s, me, p) > 0)
      .sort((a, b) => attitude(s, me, b) - attitude(s, me, a) || a.hp - b.hp);

  // 1. Equipment
  for (const c of playable) {
    const def = CARD_DEFS[c.def];
    if (!def.slot) continue;
    const cur = me.equip[def.slot];
    if (!cur) return { type: 'play', cardId: c.id };
    if (def.slot === 'weapon' && (def.range ?? 1) > (CARD_DEFS[cur.def].range ?? 1)) return { type: 'play', cardId: c.id };
  }
  // 2. Healing / drawing
  const elixir = byKind('elixir')[0];
  if (elixir && me.hp < me.maxHp - (me.hand.length > me.hp + 1 ? 0 : 1)) return { type: 'play', cardId: elixir.id };
  const supply = byKind('supply')[0];
  if (supply) return { type: 'play', cardId: supply.id };
  const feast = byKind('feast')[0];
  if (feast && me.hp < me.maxHp) return { type: 'play', cardId: feast.id };

  // 3. Targeted tactics
  for (const kind of ['duel', 'raid', 'sabotage']) {
    for (const c of byKind(kind)) {
      const target = enemies(validTargets(table, me.id, c))[0];
      if (target) return { type: 'play', cardId: c.id, target: target.id };
    }
  }

  // 4. Area attacks when they hurt enemies more than friends
  for (const c of [...byKind('volley'), ...byKind('barbarian')]) {
    const others = s.players.filter((p) => p.alive && p.id !== me.id);
    const score = others.reduce((sum, p) => sum + Math.sign(attitude(s, me, p)), 0);
    if (score > 0) return { type: 'play', cardId: c.id };
  }

  // 5. Poison right before a strike that has a target
  const poison = byKind('poison')[0];
  const strikeCard = byKind('strike')[0];
  if (poison && strikeCard && !me.poisoned && enemies(validTargets(table, me.id, strikeCard)).length > 0) {
    return { type: 'play', cardId: poison.id };
  }

  // 6. Strike
  for (const c of byKind('strike')) {
    let target = enemies(validTargets(table, me.id, c))[0];
    // Late in the game a ruler-side bot with no leads strikes an unknown player rather than stalling.
    if (!target && s.turn > 25 && (me.role === 'ruler' || me.role === 'loyal')) {
      target = s.players
        .filter((p) => p.alive && p.id !== me.id && attitude(s, me, p) >= 0)
        .filter((p) => distance(s.players, me.id, p.id) <= attackRange(me))[0];
    }
    if (target) return { type: 'play', cardId: c.id, target: target.id };
  }
  return { type: 'endPlay' };
}
