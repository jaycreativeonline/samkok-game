import { CARD_DEFS, isRed, kindOf, type CardFilter } from './cards';
import { hasSkill, isFemale, kingdomOf } from './generals';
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
  bonusDmg?: number;
  freeReach?: boolean;
  rangeBonus?: number;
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
  // ม้าเฉียว: other people's war horses do nothing against him
  // กองซุนจ้าน: any horse he rides works both ways
  if ((to.equip.horsePlus || (to.equip.horseMinus && hasSkill(to, 'whiteHorse'))) && !hasSkill(from, 'xiliang')) d += 1;
  if (hasSkill(to, 'retreat') && to.hp <= 2) d += 1;
  // ตันโต๋ guards whoever sits next to him
  const n = alive.length;
  const guard = [alive[(j + 1) % n], alive[(j - 1 + n) % n]].some((x) => x.id !== to.id && x.id !== from.id && hasSkill(x, 'whiteGuard'));
  if (guard) d += 1;
  // "Attack range +1" is the same as everyone being one step closer.
  if (from.equip.horseMinus) d -= CARD_DEFS[from.equip.horseMinus.def].reach ?? 1;
  else if (from.equip.horsePlus && hasSkill(from, 'whiteHorse')) d -= 1;
  if (hasSkill(from, 'xiliang')) d -= 1;
  if (hasSkill(from, 'xiliangSteed')) d -= 1;
  d -= from.rangeBonus ?? 0;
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
  if (hasSkill(p, 'unbowed') && p.hp <= 2) n++; // บังเต๊ก
  return n;
}

/** Cards you may keep at the end of your turn. Pass the table so leader skills can see their kingdom. */
export function handLimit(p: TablePlayer, players: TablePlayer[] = []): number {
  let n = p.hp;
  if (hasSkill(p, 'weiDynasty')) n += 2;
  if (hasSkill(p, 'shuPillars') && players.some((o) => o.alive && o.id !== p.id && kingdomOf(o) === kingdomOf(p))) n += 2;
  if (hasSkill(p, 'fakeEmperor') && !hasSkill(p, 'jadeInHand')) n -= 1;
  return Math.max(0, n);
}

/** Who a card (or something used as that card) may target. */
export function targetsFor(players: Seated[], meId: string, kind: CardKind): string[] {
  const me = players.find((p) => p.id === meId)!;
  const others = players.filter((p) => p.alive && p.id !== meId);
  // หวงเยว่อิง's tactics reach anyone
  const reach = (p: Seated) => hasSkill(me, 'wiseWife') || inRange(players, me, p.id);
  switch (kind) {
    case 'strike':
      return others.filter((p) => strikeReach(players, me, p) && !(me.noStrikeFemale && isFemale(p))).map((p) => p.id);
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
      // yourself or anyone hurt, at any distance (จิวท่าย can't be healed this way)
      return players.filter((p) => p.alive && p.hp < p.maxHp && !hasSkill(p, 'hundredScars')).map((p) => p.id);
    default:
      return [];
  }
}

/** Can a strike reach this player: in range, or a skill lets it go further. */
export function strikeReach(players: TablePlayer[], me: TablePlayer, to: TablePlayer): boolean {
  if (inRange(players, me, to.id)) return true;
  if (me.freeReach) return true; // อุยเอี๋ยน's แผนหุบเขาจูกก
  // งักจิ้น: his first strike of a turn ignores the target's war horse
  if (hasSkill(me, 'firstWall') && !me.turnUsed.includes('firstWall') && to.equip.horsePlus && distance(players, me.id, to.id) - 1 <= attackRange(me)) return true;
  // ลิบอง's ห่มขาวข้ามแม่น้ำ: once a turn, any distance against someone without armor
  return hasSkill(me, 'whiteRobe') && !me.turnUsed.includes('whiteRobe') && !to.equip.armor;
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
export function answersPrompt(me: { id: string; general: string }, kind: string, card: Card, about?: string, guardAlso?: 'red' | 'club'): boolean {
  const k = kindOf(card);
  if (k === kind) return true;
  if (kind === 'guard' && guardAlso === 'red' && isRed(card)) return true;
  if (kind === 'guard' && guardAlso === 'club' && card.suit === 'club') return true;
  if (kind === 'elixir') {
    if (k === 'poison' && about === me.id) return true;
    if (hasSkill(me, 'fiveBeasts') && isRed(card)) return true;
  }
  return false;
}

// ---------------------------------------------------------------- active skills

export type SkillTarget = 'strike' | 'sabotage' | 'raid' | 'duel' | 'other' | 'female' | 'spy' | 'male' | 'strikeFar' | 'tigerWolf' | 'raidNear' | 'handOther' | 'anyone' | 'hurt' | null;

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
  { key: 'stripArmor', label: 'ถอดเกราะสู้ม้าเฉียว (ทิ้งเกราะ / อุปกรณ์ในมือ = โจมตีครั้งถัดไป +1 ดาเมจ)', count: 1, filter: 'equip', zone: 'equipAll', target: null },
  { key: 'tigerWolf', label: 'ล่อเสือกลืนหมาป่า (เลือกคนแรก)', count: 0, filter: 'any', zone: 'usable', target: 'tigerWolf' },
  { key: 'ziwuValley', label: 'แผนหุบเขาจูกก (เสียพลังชีวิต 1 หน่วย = โจมตีครั้งถัดไปไม่สนระยะ +1 ดาเมจ)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'flyingKnives', label: 'มีดบินเทพไฟ (♦ = โจมตีไม่สนระยะ)', count: 1, filter: 'diamond', zone: 'usable', target: 'strikeFar' },
  { key: 'bitterFlesh', label: 'แผนทุกข์กาย (เสียพลังชีวิต 1 หน่วย)', count: 0, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'teaComfort', label: 'ชงชาคลายทุกข์ (มอบ ♥ ให้ขุนพลชาย)', count: 1, filter: 'heart', zone: 'usable', target: 'male' },
  { key: 'taiping', label: 'ไท่ผิงเต้า (ทิ้ง ♠ แล้วเปิดตัดสิน)', count: 1, filter: 'spade', zone: 'usable', target: 'other' },
  { key: 'transform', label: 'เวทแปลงกาย (ทิ้ง 2 ใบ = เสบียงหลวง / ปล้นค่าย)', count: 2, filter: 'any', zone: 'usable', target: null },
  { key: 'breakSiege', label: 'ตีฝ่าวงล้อมฟ่านเฉิง (♣ = ปล้นค่าย ระยะไม่เกิน 2)', count: 1, filter: 'club', zone: 'usable', target: 'raidNear' },
  { key: 'yinping', label: 'ลอบข้ามอิมเป๋ง (ทิ้งม้า / ♣ 2 ใบ = โจมตีครั้งถัดไปไม่สนระยะ)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'sevenSteps', label: 'กลอนเจ็ดก้าว (ทิ้ง 1 ใบ)', count: 1, filter: 'any', zone: 'usable', target: 'handOther' },
  { key: 'careForHeir', label: 'ห่วงใยราชบุตร (มอบ 2 ใบ ฟื้นพลังชีวิต 1 หน่วย)', count: 2, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'relyGrace', label: 'อาศัยบารมี (ขอการ์ด 1 ใบ)', count: 0, filter: 'any', zone: 'usable', target: 'handOther' },
  { key: 'mianzhu', label: 'สละชีพที่เมียนก๊ก (เสียพลังชีวิตจนเหลือ 1 แล้วโจมตี)', count: 0, filter: 'any', zone: 'usable', target: 'strikeFar' },
  { key: 'joinAlliance', label: 'ร่วมเป็นพันธมิตร (♥ = สร้างพันธมิตร)', count: 1, filter: 'heart', zone: 'usable', target: 'other' },
  { key: 'shentingDuel', label: 'ท้าดวลที่เสินถิง (โจมตี = ท้าประลอง)', count: 1, filter: 'strike', zone: 'usable', target: 'duel' },
  { key: 'coffin', label: 'แบกโลงศพออกรบ (เทิร์นนี้โจมตี +1 ดาเมจ)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'eighteenSongs', label: 'เพลงพิณสิบแปดท่อน (ทิ้ง 1 ใบ)', count: 1, filter: 'any', zone: 'usable', target: 'anyone' },
  { key: 'inventor', label: 'ช่างประดิษฐ์ (ทิ้ง 1 ใบ เก็บอุปกรณ์จากกองทิ้ง)', count: 1, filter: 'any', zone: 'usable', target: null },
  { key: 'twinPlans', label: 'แผนสองพี่น้อง (2 ใบสีเดียวกัน: แดง = เสบียงหลวง / ดำ = เผาเสบียง)', count: 2, filter: 'any', zone: 'usable', target: null },
  { key: 'chainPlan', label: 'แผนห่วงโซ่ (ทิ้ง ♣ เลือกคนแรก)', count: 1, filter: 'club', zone: 'usable', target: 'anyone' },
  { key: 'lureZither', label: 'เพลงพิณยั่วใจ (ทิ้ง ♥ เลือกคนที่ต้องโจมตี)', count: 1, filter: 'heart', zone: 'usable', target: 'tigerWolf' },
  { key: 'innerMinister', label: 'ขุนนางฝ่ายใน (ทิ้ง 1 ใบ)', count: 1, filter: 'any', zone: 'usable', target: 'anyone' },
  { key: 'ratCase', label: 'สืบคดีขี้หนู (ดูมือ)', count: 0, filter: 'any', zone: 'usable', target: 'handOther' },
  { key: 'inheritedZither', label: 'พิณมรดกจิวยี่ (♦ = เผาเสบียง)', count: 1, filter: 'diamond', zone: 'usable', target: 'sabotage' },
  { key: 'incite', label: 'ยุให้บุกเมือง (มอบการ์ดโจมตี)', count: 1, filter: 'strike', zone: 'usable', target: 'other' },
  { key: 'wanchengNight', label: 'ราตรีแห่งอ้วนเซีย (ขุนพลชายข้ามช่วงเล่นการ์ด)', count: 0, filter: 'any', zone: 'usable', target: 'male' },
  { key: 'remonstrate', label: 'คำทัดทาน (ดูมือกันและกัน)', count: 0, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'holyWater', label: 'น้ำมนต์ (♣ = ฟื้นพลังชีวิต 1 หน่วย)', count: 1, filter: 'club', zone: 'usable', target: 'hurt' },
  { key: 'exposeWuchao', label: 'เปิดโปงอัวเชา (ดูมือ)', count: 0, filter: 'any', zone: 'usable', target: 'handOther' },
  { key: 'teachStudent', label: 'สอนศิษย์ (มอบการ์ด 1 ใบ)', count: 1, filter: 'any', zone: 'usable', target: 'other' },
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
      case 'stripArmor':
        return !me.turnUsed.includes('stripArmor') && me.strikesUsed < strikeLimit(me);
      case 'ziwuValley':
        return !me.turnUsed.includes('ziwuValley') && me.hp >= 2 && me.strikesUsed < strikeLimit(me);
      case 'flyingKnives':
        return !me.turnUsed.includes('flyingKnives') && me.strikesUsed < strikeLimit(me);
      case 'bitterFlesh':
        return !me.turnUsed.includes('bitterFlesh') && me.hp >= 2;
      case 'yinping':
        return !me.turnUsed.includes('yinping') && !me.freeReach && me.strikesUsed < strikeLimit(me);
      case 'mianzhu':
        return !me.gameUsed.includes('mianzhu') && me.hp >= 2;
      case 'coffin':
        return !me.gameUsed.includes('coffin');
      case 'wanchengNight':
        return !me.gameUsed.includes('wanchengNight');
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
    case 'duel':
      return targetsFor(players, meId, spec.target);
    case 'raidNear':
      return others.filter((p) => p.cardCount > 0 && distance(players, meId, p.id) <= 2).map((p) => p.id);
    case 'handOther':
      return others.filter((p) => p.handCount > 0).map((p) => p.id);
    case 'anyone':
      return players.filter((p) => p.alive).map((p) => p.id);
    case 'hurt':
      return players.filter((p) => p.alive && p.hp < p.maxHp).map((p) => p.id);
    case 'other':
      return others.map((p) => p.id);
    case 'female':
      return others.filter(isFemale).map((p) => p.id);
    case 'spy':
      return others.filter((p) => p.handCount > 0 && inRange(players, me, p.id)).map((p) => p.id);
    case 'male':
      return others.filter((p) => !isFemale(p)).map((p) => p.id);
    case 'strikeFar':
      return others.filter((p) => !(me.noStrikeFemale && isFemale(p))).map((p) => p.id);
    case 'tigerWolf':
      // the first player needs someone else (not you) in their own attack range
      return others.filter((a) => others.some((b) => b.id !== a.id && inRange(players, a, b.id))).map((p) => p.id);
    default:
      return [];
  }
}
