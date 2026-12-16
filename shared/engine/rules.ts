import { CARD_DEFS, isRed, kindOf, type CardFilter } from './cards';
import { hasSkill, isFemale } from './generals';
import type { Card, CardKind, Equipment, Role } from './types';

/** The public facts rules need. Both Player (full state) and PublicPlayer (view) fit this shape. */
export interface TablePlayer {
  id: string;
  seat: number;
  general: string;
  role?: Role | null;
  alive: boolean;
  equip: Equipment;
  delayed: Card[];
  strikesUsed: number;
  bonusStrikes: number;
  noStrikeFemale: boolean;
  turnUsed: string[];
  roundUsed: string[];
  gameUsed: string[];
  poisonUsed?: boolean;
  hp: number;
  maxHp: number;
}

export type Seated = TablePlayer & { cardCount: number; handCount: number };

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
  // "Whoever attacks you: attack range −1" is the same as being one step further away.
  if (to.equip.horsePlus) d += 1;
  if (hasSkill(to, 'retreat') && to.hp <= 2) d += 1;
  // "Attack range +1" is the same as everyone being one step closer.
  if (from.equip.horseMinus) d -= CARD_DEFS[from.equip.horseMinus.def].reach ?? 1;
  return Math.max(1, d);
}

/** Base attack range: 1, or the weapon's. */
export function attackRange(p: TablePlayer): number {
  const w = p.equip.weapon;
  return w ? (CARD_DEFS[w.def].range ?? 1) : 1;
}

export const inRange = (players: TablePlayer[], from: TablePlayer, toId: string) =>
  distance(players, from.id, toId) <= attackRange(from);

export function strikeLimit(p: TablePlayer): number {
  let n = 1 + (p.bonusStrikes ?? 0);
  const w = p.equip.weapon;
  if (w && CARD_DEFS[w.def].unlimitedStrikes) return Infinity;
  if (w) n += CARD_DEFS[w.def].extraStrikes ?? 0;
  return n;
}

export function handLimit(p: TablePlayer): number {
  return Math.max(0, p.hp);
}

/** Who a card (or something used as that card) may target. */
export function targetsFor(players: Seated[], meId: string, kind: CardKind): string[] {
  const me = players.find((p) => p.id === meId)!;
  const others = players.filter((p) => p.alive && p.id !== meId);
  const reach = (p: Seated) => inRange(players, me, p.id);
  switch (kind) {
    case 'strike':
      return others.filter((p) => reach(p) && !(me.noStrikeFemale && isFemale(p))).map((p) => p.id);
    case 'sabotage':
    case 'raid':
      return others.filter((p) => p.cardCount > 0 && reach(p)).map((p) => p.id);
    case 'duel':
      return others.filter(reach).map((p) => p.id);
    case 'confine':
      return others.filter((p) => reach(p) && !p.delayed.some((c) => kindOf(c) === 'confine')).map((p) => p.id);
    case 'alliance':
      return others.map((p) => p.id);
    case 'elixir':
      // yourself or anyone hurt, at any distance
      return players.filter((p) => p.alive && p.hp < p.maxHp).map((p) => p.id);
    default:
      return [];
  }
}

export function validTargets(players: Seated[], meId: string, card: Card): string[] {
  return targetsFor(players, meId, kindOf(card));
}

/** Why a card can't be played right now (null = playable). Does not check targets. */
export function cannotPlayReason(me: TablePlayer, card: Card): string | null {
  const def = CARD_DEFS[card.def];
  switch (def.kind) {
    case 'guard':
      return 'ใช้ตั้งรับได้เมื่อถูกโจมตีเท่านั้น';
    case 'nullify':
      return 'ใช้ยับยั้งได้เมื่อมีคนใช้การ์ดกลยุทธ์';
    case 'strike':
      return me.strikesUsed >= strikeLimit(me) ? 'ใช้การ์ดโจมตีครบจำนวนแล้วในเทิร์นนี้' : null;
    case 'poison':
      return me.poisonUsed ? 'ใช้ยาพิษได้เทิร์นละครั้ง' : null;
    case 'lightning':
      return me.delayed.some((c) => kindOf(c) === 'lightning') ? 'มีฟ้าผ่าอยู่หน้าคุณแล้ว' : null;
    default:
      return null;
  }
}

/** Can this card answer the prompt? (guard / strike / elixir / nullify prompts) */
export function answersPrompt(me: { id: string; general: string }, kind: string, card: Card, about?: string): boolean {
  const k = kindOf(card);
  if (k === kind) return true;
  if (kind === 'elixir') {
    if (k === 'poison' && about === me.id) return true;
    if (hasSkill(me, 'fiveBeasts') && isRed(card)) return true;
  }
  return false;
}

// ---------------------------------------------------------------- active skills

export type SkillTarget = 'strike' | 'sabotage' | 'raid' | 'other' | 'female' | 'spy' | null;

export interface SkillSpec {
  key: string;
  label: string;
  /** Cards to pay / convert. */
  count: number;
  filter: CardFilter;
  zone: 'usable' | 'equipAll';
  target: SkillTarget;
}

const SPECS: SkillSpec[] = [
  { key: 'drill', label: 'ฝึกง้าวทุกเช้า (ทิ้ง 2 ใบ = โจมตี)', count: 2, filter: 'any', zone: 'usable', target: 'strike' },
  { key: 'hefei', label: 'บุกหับป๋า (ตั้งรับ = โจมตี)', count: 1, filter: 'guard', zone: 'usable', target: 'strike' },
  { key: 'redCliff', label: 'ไฟผาแดง (♦ = เผาเสบียง)', count: 1, filter: 'diamond', zone: 'usable', target: 'sabotage' },
  { key: 'raid100', label: 'ร้อยม้าบุกค่าย (โจมตี = ปล้นค่าย)', count: 1, filter: 'strike', zone: 'usable', target: 'raid' },
  { key: 'fiveBeasts', label: 'ตำรับห้าสัตว์ (สีแดง = ยาวิเศษ)', count: 1, filter: 'red', zone: 'usable', target: null },
  { key: 'invest', label: 'ลงทุนคน (มอบการ์ด 1 ใบ)', count: 1, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'palaceSpy', label: 'สายลับในวัง', count: 0, filter: 'any', zone: 'usable', target: 'spy' },
  { key: 'gift', label: 'ของกำนัลแด่นารี', count: 1, filter: 'any', zone: 'usable', target: 'female' },
  { key: 'conscript', label: 'เกณฑ์ทหาร (ทิ้งอุปกรณ์ จั่ว 2)', count: 1, filter: 'equip', zone: 'equipAll', target: null },
  { key: 'burnCamps', label: 'เผาค่ายเจ็ดร้อยลี้', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'bloodSweep', label: 'กวาดล้างโลหิต (เสียพลังชีวิต 1 หน่วย โจมตีทุกคน)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'spadeHeal', label: 'ราชันไม่สิ้นชีพ (♠ 2 ใบ = ฟื้นพลังชีวิต 1 หน่วย)', count: 2, filter: 'spade', zone: 'usable', target: null },
];

export const skillSpec = (key: string) => SPECS.find((s) => s.key === key);

/** Active skills this player could use now in their play phase (ignores whether they own enough cards). */
export function activeSkills(me: TablePlayer): SkillSpec[] {
  return SPECS.filter((spec) => {
    if (!hasSkill(me, spec.key as never)) return false;
    switch (spec.key) {
      case 'drill':
        return !me.turnUsed.includes('drill') && me.strikesUsed < strikeLimit(me);
      case 'hefei':
        return me.strikesUsed < strikeLimit(me);
      case 'fiveBeasts':
        return me.hp < me.maxHp;
      case 'burnCamps':
        return !me.gameUsed.includes('burnCamps');
      case 'bloodSweep':
        return !me.turnUsed.includes('bloodSweep') && me.hp >= 2;
      case 'spadeHeal':
        return !me.turnUsed.includes('spadeHeal') && me.hp < me.maxHp;
      default:
        return !me.turnUsed.includes(spec.key);
    }
  });
}

export function skillTargets(players: Seated[], meId: string, spec: SkillSpec): string[] {
  const me = players.find((p) => p.id === meId)!;
  const others = players.filter((p) => p.alive && p.id !== meId);
  switch (spec.target) {
    case 'strike':
    case 'sabotage':
    case 'raid':
      return targetsFor(players, meId, spec.target);
    case 'other':
      return others.map((p) => p.id);
    case 'female':
      return others.filter(isFemale).map((p) => p.id);
    case 'spy':
      return others.filter((p) => p.handCount > 0 && inRange(players, me, p.id)).map((p) => p.id);
    default:
      return [];
  }
}
