import { CARD_DEFS } from './cards';
import { hasSkill } from './generals';
import type { Card, Equipment } from './types';

/** The public facts rules need. Both Player (full state) and PublicPlayer (view) fit this shape. */
export interface TablePlayer {
  id: string;
  seat: number;
  general: string;
  alive: boolean;
  equip: Equipment;
  strikesUsed: number;
  poisonUsed?: boolean;
  hp: number;
  maxHp: number;
}

export function distance(players: TablePlayer[], fromId: string, toId: string): number {
  if (fromId === toId) return 0;
  const alive = players.filter((p) => p.alive).sort((a, b) => a.seat - b.seat);
  const i = alive.findIndex((p) => p.id === fromId);
  const j = alive.findIndex((p) => p.id === toId);
  if (i < 0 || j < 0) return Infinity;
  const raw = Math.abs(i - j);
  let d = Math.min(raw, alive.length - raw);
  const from = alive[i];
  const to = alive[j];
  if (to.equip.horsePlus) d += 1;
  if (hasSkill(to, 'elusive')) d += 1;
  if (from.equip.horseMinus) d -= 1;
  return Math.max(1, d);
}

export function attackRange(p: TablePlayer): number {
  const w = p.equip.weapon;
  let r = w ? CARD_DEFS[w.def].range ?? 1 : 1;
  if (hasSkill(p, 'range')) r += 1;
  return r;
}

export function strikeLimit(p: TablePlayer): number {
  let n = 1;
  if (hasSkill(p, 'extraStrike')) n += 1;
  const w = p.equip.weapon;
  if (w) n += CARD_DEFS[w.def].extraStrikes ?? 0;
  return n;
}

export function handLimit(p: TablePlayer): number {
  return Math.max(0, p.hp) + (hasSkill(p, 'handLimit') ? 2 : 0);
}

/** cardCount: how many cards (hand + equipment) each player has; needed for sabotage / raid. */
export function validTargets(
  players: (TablePlayer & { cardCount: number })[],
  meId: string,
  card: Card,
): string[] {
  const me = players.find((p) => p.id === meId)!;
  const others = players.filter((p) => p.alive && p.id !== meId);
  switch (CARD_DEFS[card.def].kind) {
    case 'strike':
      return others.filter((p) => distance(players, meId, p.id) <= attackRange(me)).map((p) => p.id);
    case 'sabotage':
      return others.filter((p) => p.cardCount > 0).map((p) => p.id);
    case 'raid':
      return others.filter((p) => p.cardCount > 0 && distance(players, meId, p.id) <= attackRange(me)).map((p) => p.id);
    case 'duel':
      return others.map((p) => p.id);
    default:
      return [];
  }
}

/** Why a card can't be played right now (null = playable). Does not check targets. */
export function cannotPlayReason(me: TablePlayer, card: Card): string | null {
  const def = CARD_DEFS[card.def];
  switch (def.kind) {
    case 'guard':
      return 'ใช้ตั้งรับได้เมื่อถูกโจมตีเท่านั้น';
    case 'strike':
      return me.strikesUsed >= strikeLimit(me) ? 'ใช้การ์ดโจมตีครบจำนวนแล้วในเทิร์นนี้' : null;
    case 'elixir':
      return me.hp >= me.maxHp ? 'พลังชีวิตเต็มอยู่แล้ว' : null;
    case 'poison':
      return me.poisonUsed ? 'ใช้ยาพิษได้เทิร์นละครั้ง' : null;
    default:
      return null;
  }
}
