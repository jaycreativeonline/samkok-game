import { CARD_DEFS, SWORDS, isRed, kindOf, type CardFilter } from './cards';
import { hasSkill, isFemale, kingdomOf } from './generals';
import type { Card, CardKind, Equipment, Role } from './types';

/** The public facts rules need. Both Player (full state) and PublicPlayer (view) fit this shape. */
export interface TablePlayer {
  /** จูกัดเหลียงเทพ: his stars (full state) or how many there are (view). */
  stars?: Card[];
  starCount?: number;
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
  /** ลิบอง's แสร้งป่วย is up. */
  sick?: boolean;
  /** Who of a pair fights this turn (งันเหลียง/บุนทิว, เตียวเจียว/เตียวเหียน). */
  duo?: string;
  borrowed?: { general: string; key: string };
  sealed?: { card: number; by: string };
  activeSword?: 'weapon' | 'weapon2';
  tokens?: number;
  /** ซุนกวนเทพ's form. */
  godForm?: 'kun' | 'peng';
  /** จิวยี่เทพ's โซ่เพลิง. */
  fireChain?: boolean;
  /** โซ่ตรวน. */
  chained?: boolean;
  hp: number;
  maxHp: number;
}

/** How many times เตียวหยุนเทพ's แดงทลาย (once a round) and ดำฟื้น (twice) may still work this round. */
export const redBlackLeft = (p: { roundUsed?: string[] }, side: 'red' | 'black') =>
  (side === 'red' ? 1 : 2) - (p.roundUsed ?? []).filter((x) => x === `redBlack:${side}`).length;

/** ซุนกวนเทพ in his 🦅 peng form (otherwise 🐋 kun). */
export const inPeng = (p: { general: string; godForm?: string }) => hasSkill(p, 'kunPeng') && p.godForm === 'peng';
export const inKun = (p: { general: string; godForm?: string }) => hasSkill(p, 'kunPeng') && p.godForm !== 'peng';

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
  if (inKun(to)) d += 1; // ซุนกวนเทพ's 🐋 kun
  if (inPeng(from)) d -= 1; // 🦅 peng
  // "Attack range +1" is the same as everyone being one step closer.
  if (from.equip.horseMinus) d -= CARD_DEFS[from.equip.horseMinus.def].reach ?? 1;
  else if (from.equip.horsePlus && hasSkill(from, 'whiteHorse')) d -= 1;
  if (hasSkill(from, 'xiliang')) d -= 1;
  d -= from.rangeBonus ?? 0;
  return Math.max(1, d);
}

/** The weapon whose effects are in use (เตียวคับ picks one of his two swords). */
export function weaponOf(p: { equip: Equipment; activeSword?: 'weapon' | 'weapon2' }): Card | undefined {
  if (p.activeSword === 'weapon2' && p.equip.weapon2) return p.equip.weapon2;
  return p.equip.weapon ?? p.equip.weapon2;
}

/** Base attack range: 1, or the weapon's (the longer of เตียวคับ's two swords). */
export function attackRange(p: TablePlayer): number {
  let r = 1;
  for (const w of [p.equip.weapon, p.equip.weapon2]) if (w) r = Math.max(r, CARD_DEFS[w.def].range ?? 1);
  if (hasSkill(p, 'eightyJin')) r = Math.max(r, 2); // เทียนอุย
  return r;
}

const hasHorse = (p: { equip: Equipment }) => !!(p.equip.horsePlus || p.equip.horseMinus);

export const inRange = (players: TablePlayer[], from: TablePlayer, toId: string) =>
  distance(players, from.id, toId) <= attackRange(from);

export function strikeLimit(p: TablePlayer): number {
  // เล่าเสี้ยน's สุขที่นี่ / บังทอง's lower plan: no strikes this turn
  if (p.turnUsed.includes('noStrike')) return 0;
  let n = 1 + (p.bonusStrikes ?? 0);
  const w = p.equip.weapon;
  if (w && CARD_DEFS[w.def].unlimitedStrikes) return Infinity;
  if (w) n += CARD_DEFS[w.def].extraStrikes ?? 0;
  if (hasSkill(p, 'unbowed') && p.hp <= 2) n++; // บังเต๊ก
  if (hasSkill(p, 'whiteHorse') && hasHorse(p)) n++; // กองซุนจ้าน
  if (hasSkill(p, 'swordPair') && p.equip.weapon && p.equip.weapon2) n++; // เตียวคับ
  if (inPeng(p)) n++; // ซุนกวนเทพ's 🦅 peng
  return n;
}

/** Cards you may keep at the end of your turn. Pass the table so leader skills can see their kingdom. */
export function handLimit(p: TablePlayer, players: TablePlayer[] = []): number {
  let n = p.hp;
  if (hasSkill(p, 'weiDynasty')) n += 2;
  if (hasSkill(p, 'nearDeath')) n += 2;
  void players;
  return Math.max(0, n);
}

/** Who a card (or something used as that card) may target. */
export function targetsFor(players: Seated[], meId: string, kind: CardKind): string[] {
  const me = players.find((p) => p.id === meId)!;
  const others = players.filter((p) => p.alive && p.id !== meId);
  const reach = (p: Seated) => inRange(players, me, p.id);
  // เตียวเจียว (เสาหลักฝ่ายป้องกัน): tactics aimed at him do nothing, so nobody aims them at him
  const shielded = (p: Seated) => p.duo === 'zhao' && hasSkill(p, 'twinPillars');
  const targetable = others.filter((p) => !shielded(p));
  // อ้วนสุด's ไม่แบ่งใคร: no raids or sabotage while another Qun general lives
  const hoards = (p: Seated) => hasSkill(p, 'noShare') && players.some((o) => o.alive && o.id !== p.id && kingdomOf(o) === 'qun');
  switch (kind) {
    case 'strike':
      return others
        .filter((p) => strikeReach(players, me, p) && !(me.noStrikeFemale && isFemale(p)))
        // ลิบอง's แสร้งป่วย: nobody further than 1 can strike him
        .filter((p) => !(p.sick && hasSkill(p, 'feignIllness') && distance(players, me.id, p.id) > 1))
        .map((p) => p.id);
    case 'sabotage':
    case 'raid':
      return targetable.filter((p) => p.cardCount > 0 && reach(p) && !hoards(p)).map((p) => p.id);
    case 'duel':
      return targetable.filter(reach).map((p) => p.id);
    case 'confine':
      return targetable.filter((p) => reach(p) && !p.delayed.some((c) => kindOf(c) === 'confine')).map((p) => p.id);
    case 'alliance':
      return targetable.map((p) => p.id);
    case 'fireRaid':
      return targetable.filter((p) => p.handCount > 0).map((p) => p.id);
    case 'elixir':
      // yourself or anyone hurt, at any distance
      return players.filter((p) => p.alive && p.hp < p.maxHp).map((p) => p.id);
    default:
      return [];
  }
}

/** Can a strike reach this player: in range, or a skill lets it go further. */
export function strikeReach(players: TablePlayer[], me: TablePlayer, to: TablePlayer): boolean {
  if (inRange(players, me, to.id)) return true;
  void to;
  return !!me.freeReach; // อุยเอี๋ยน's แผนหุบเขาจูกก, เตียวเหียน
}

export function validTargets(players: Seated[], meId: string, card: Card): string[] {
  return targetsFor(players, meId, kindOf(card));
}

/** Why a card can't be played right now (null = playable). Does not check targets. */
export function cannotPlayReason(me: TablePlayer, card: Card): string | null {
  const def = CARD_DEFS[card.def];
  if (me.sealed?.card === card.id) return 'การ์ดใบนี้ถูกผนึก (ผนึกแผนศัตรู) ใช้ไม่ได้จนถึงเทิร์นถัดไปของผู้ผนึก';
  if (def.kind === 'weapon' && hasSkill(me, 'twinSwords')) {
    if (!SWORDS.includes(card.def)) return 'สองดาบ: สวมอาวุธได้เฉพาะดาบ';
    const worn = [me.equip.weapon, me.equip.weapon2].filter(Boolean) as Card[];
    if (worn.length === 2 && worn.every((w) => w.def !== card.def)) return null; // replaces one of them
    if (worn.some((w) => w.def === card.def) && worn.length === 1) return null; // a same-kind sword replaces it
  }
  switch (def.kind) {
    case 'guard':
      return 'ใช้ตั้งรับได้เมื่อถูกโจมตีเท่านั้น';
    case 'nullify':
      return 'ใช้ยับยั้งได้เมื่อมีคนใช้การ์ดกลยุทธ์';
    case 'strike':
      if (me.turnUsed.includes('noStrike')) return 'เทิร์นนี้ใช้การ์ดโจมตีไม่ได้';
      return me.strikesUsed >= strikeLimit(me) ? 'ใช้การ์ดโจมตีครบจำนวนแล้วในเทิร์นนี้' : null;
    case 'poison':
      return me.poisonUsed ? 'ใช้ยาพิษได้เทิร์นละครั้ง' : null;
    case 'lightning':
      return me.delayed.some((c) => kindOf(c) === 'lightning') ? 'มีฟ้าผ่าอยู่หน้าคุณแล้ว' : null;
    default:
      return null;
  }
}

/** เตียวหยุน's สี่วิถีทวนเงิน: which suit stands in for which card. */
const SPEAR_SUIT: Record<string, Card['suit']> = { elixir: 'heart', strike: 'diamond', guard: 'club', nullify: 'spade' };

/** Can this card answer the prompt? (guard / strike / elixir / nullify prompts) */
export function answersPrompt(
  me: { id: string; general: string; roundUsed?: string[]; sealed?: { card: number } },
  kind: string,
  card: Card,
  about?: string,
  guardAlso?: 'red' | 'club',
  heartOnly?: boolean,
): boolean {
  const k = kindOf(card);
  if (me.sealed?.card === card.id) return false;
  // เสียวเกี้ยว's ซ่อนกระบี่: only a ♥ guard will do
  if (heartOnly && kind === 'guard') return k === 'guard' && card.suit === 'heart';
  // บู๊ขิวเขียม's ทัพลับ stands in for a strike or a guard
  if (card.def === 'secretArmy' && (kind === 'guard' || kind === 'strike')) return true;
  if (k === kind) return true;
  if (hasSkill(me, 'fourSpears') && SPEAR_SUIT[kind] === card.suit) return true;
  if (kind === 'guard' && guardAlso === 'red' && isRed(card)) return true;
  if (kind === 'guard' && guardAlso === 'club' && card.suit === 'club') return true;
  if (kind === 'elixir') {
    if (k === 'poison' && about === me.id) return true;
    if (hasSkill(me, 'fiveBeasts') && isRed(card)) return true;
    // กำฮูหยิน's ปกป้องอาเต๊า: once a round, any ♥ saves someone else
    if (hasSkill(me, 'protectADou') && card.suit === 'heart' && about !== me.id && !me.roundUsed?.includes('protectADou')) return true;
  }
  return false;
}

// ---------------------------------------------------------------- active skills

export type SkillTarget = 'unchained' | 'gearAny' | 'strike' | 'sabotage' | 'raid' | 'duel' | 'other' | 'female' | 'spy' | 'male' | 'strikeFar' | 'tigerWolf' | 'raidNear' | 'handOther' | 'anyone' | 'hurt' | 'gearNear' | 'shuOther' | 'near2' | null;

export interface SkillSpec {
  key: string;
  label: string;
  /** Cards to pay / convert. */
  count: number;
  filter: CardFilter;
  zone: 'usable' | 'equipAll' | 'stars';
  target: SkillTarget;
  /** The skill this action belongs to, when one skill has several actions. */
  owner?: string;
  /** Tokens it costs (all of them must be there). */
  cost?: number;
}

const SPECS: SkillSpec[] = [
  { key: 'drill', label: 'ฝึกง้าวทุกเช้า (ทิ้ง 2 ใบ = โจมตี)', count: 2, filter: 'any', zone: 'usable', target: 'strike' },
  { key: 'hefei', label: 'บุกหับป๋า (ตั้งรับ = โจมตี)', count: 1, filter: 'guard', zone: 'usable', target: 'strike' },
  { key: 'redCliff', label: 'ไฟผาแดง (♦ = เผาเสบียง)', count: 1, filter: 'diamond', zone: 'usable', target: 'sabotage' },
  { key: 'raid100', label: 'ร้อยม้าบุกค่าย (โจมตี = ปล้นค่าย)', count: 1, filter: 'strike', zone: 'usable', target: 'raid' },
  { key: 'fiveBeasts', label: 'ตำรับห้าสัตว์ (สีแดง = ยาวิเศษ)', count: 1, filter: 'red', zone: 'usable', target: null },
  { key: 'spearElixir', owner: 'fourSpears', label: 'สี่วิถีทวนเงิน (♥ = ยาวิเศษ)', count: 1, filter: 'heart', zone: 'usable', target: 'hurt' },
  { key: 'spearFire', owner: 'fourSpears', label: 'สี่วิถีทวนเงิน (♦ = โจมตีไฟ)', count: 1, filter: 'diamond', zone: 'usable', target: 'strike' },
  { key: 'starSwap', owner: 'sevenStars', label: 'โคมเจ็ดดาว (แลกดวงดาวกับการ์ดในมือ)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'starShield', label: 'ฟ้าคุ้มมังกรหลับ (ทิ้งดวงดาว 1 ใบ)', count: 1, filter: 'any', zone: 'stars', target: null },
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
  { key: 'breakSiege', label: 'ตีฝ่าวงล้อมฟ่านเฉิง (♣ = ปล้นค่าย ระยะไม่เกิน 2)', count: 1, filter: 'club', zone: 'usable', target: 'raidNear' },
  { key: 'yinping', label: 'ลอบข้ามอิมเป๋ง (ทิ้งม้า / ♣ 2 ใบ = โจมตีครั้งถัดไปไม่สนระยะ)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'sevenSteps', label: 'กลอนเจ็ดก้าว (ทิ้ง 1 ใบ)', count: 1, filter: 'any', zone: 'usable', target: 'handOther' },
  { key: 'careForHeir', label: 'ห่วงใยราชบุตร (มอบ 2 ใบ ฟื้นพลังชีวิต 1 หน่วย)', count: 2, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'joinAlliance', label: 'ร่วมเป็นพันธมิตร (♥ = สร้างพันธมิตร)', count: 1, filter: 'heart', zone: 'usable', target: 'other' },
  { key: 'shentingDuel', label: 'ท้าดวลที่เสินถิง (โจมตี = ท้าประลอง)', count: 1, filter: 'strike', zone: 'usable', target: 'duel' },
  { key: 'ratCase', label: 'สืบคดีขี้หนู (ดูมือ)', count: 0, filter: 'any', zone: 'usable', target: 'handOther' },
  { key: 'incite', label: 'ยุให้บุกเมือง (มอบการ์ดโจมตี)', count: 1, filter: 'strike', zone: 'usable', target: 'other' },
  { key: 'chengduEdict', label: 'ราชโองการจากเฉิงตู (ขุนพลจ๊กโจมตีได้เพิ่มในเทิร์นหน้า)', count: 0, filter: 'any', zone: 'usable', target: 'shuOther' },
  { key: 'heirRegent', label: 'ทายาทมหาอุปราช (ดูมือ)', count: 0, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'eighteenFlute', label: 'ขลุ่ยสิบแปดท่อน (ทิ้ง 1 ใบ เปิด 2 ใบ)', count: 1, filter: 'any', zone: 'usable', target: null },
  { key: 'seizeTreasure', label: 'ยึดของมีค่า (เอาอุปกรณ์ มอบการ์ดในมือ 1 ใบแทน)', count: 1, filter: 'any', zone: 'usable', target: 'gearNear' },
  { key: 'vanguardOpen', label: 'ทัพหน้าเปิดทาง (ทิ้ง 1 ใบ เป้าหมายทิ้งอุปกรณ์)', count: 1, filter: 'any', zone: 'usable', target: 'gearNear' },
  { key: 'twinSwords', label: 'สองดาบ (ทิ้งอาวุธที่ไม่ใช่ดาบ จั่ว 1 ใบ)', count: 1, filter: 'nonSword', zone: 'usable', target: null },
  { key: 'twinSchemes', label: 'สองพี่น้องสองแผน (ทิ้ง 1 ใบ)', count: 1, filter: 'any', zone: 'usable', target: null },
  { key: 'inventor', label: 'ประดิษฐ์อาวุธ', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'threePlans', label: 'สามแผนยึดเสฉวน (ทิ้ง 1 ใบ เลือกแผน)', count: 1, filter: 'any', zone: 'usable', target: null },
  { key: 'northernAdvance', label: 'บุกเหนือไม่ลดละ (ทิ้งโทเคน 3 อัน ทำดาเมจ 1)', count: 0, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'escort', label: 'จัดทัพคุ้มกัน (ทิ้ง 1 ใบ)', count: 1, filter: 'any', zone: 'usable', target: 'anyone' },
  { key: 'hiddenBlade', label: 'ซ่อนกระบี่ (♥ = โจมตี ตั้งรับได้ด้วย ♥ เท่านั้น)', count: 1, filter: 'heart', zone: 'usable', target: 'strike' },
  { key: 'starCalendar', label: 'ปฏิทินดารา (ทายดอก)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'bewitch', label: 'สะกดใจ (เล่นเทิร์นหน้าแทนขุนพลชาย)', count: 0, filter: 'any', zone: 'usable', target: 'male' },
  { key: 'sealPlan', label: 'ผนึกแผนศัตรู (ดูมือ ผนึก 1 ใบ)', count: 0, filter: 'any', zone: 'usable', target: 'handOther' },
  { key: 'secretLetter', label: 'จดหมายลับ (คว่ำการ์ด 1 ใบหน้าผู้เล่น)', count: 1, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'lecture', label: 'บรรยายคัมภีร์ (เปิดการ์ดให้ทุกคนเลือก)', count: 0, filter: 'any', zone: 'usable', target: null },
  // ขุนพลเทพ
  { key: 'jadeSwords', cost: 2, label: 'วงกระบี่มังกรหยก (ใช้กระบี่)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'sevenArmies', cost: 5, label: 'ทุ่มน้ำท่วมเจ็ดทัพ (ปราณ 5)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'gaopingCoup', cost: 7, label: 'รัฐประหารสุสานเกาผิง (ดารา 7)', count: 0, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'kunpengRise', cost: 3, label: 'คุนเผิงทะยานฟ้า (พายุ 3: แปลงเป็นร่างเผิง)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'southStorm', cost: 6, label: 'พายุใหญ่ทะเลใต้ (พายุ 6)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'chainShips', cost: 1, label: 'ร้อยโซ่เรือรบ (ขนหงส์ 1: ติดโซ่เพลิง)', count: 0, filter: 'any', zone: 'usable', target: 'unchained' },
  { key: 'redCliffBurn', cost: 2, label: 'เผาทัพผาแดง (ขนหงส์ 2)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'skyHalberd', cost: 2, label: 'ทวนกรีดนภา (โทสะ 2: ท้าสู้ 1 คน)', count: 0, filter: 'any', zone: 'usable', target: 'other' },
  { key: 'godWrath', cost: 6, label: 'เทพพิโรธ (โทสะ 6: ทุกคนรับดาเมจ 1 ทิ้ง 2 ใบ)', count: 0, filter: 'any', zone: 'usable', target: null },
  { key: 'twoTigers', cost: 4, label: 'ยุแยงสองพยัคฆ์ (หาง 4: เลือกขุนพลชายคนแรก)', count: 0, filter: 'any', zone: 'usable', target: 'male' },
  { key: 'nineTails', cost: 9, label: 'เก้าหางคืนร่าง (หาง 9)', count: 0, filter: 'any', zone: 'usable', target: 'male' },
  { key: 'spadeHeal', label: 'ราชันไม่สิ้นชีพ (♠ 2 ใบ = ฟื้นพลังชีวิต 1 หน่วย)', count: 2, filter: 'spade', zone: 'usable', target: null },
];

export const skillSpec = (key: string) => SPECS.find((s) => s.key === key);

/** Tokens a god can spend: เล่าปี่เทพ may also borrow กวนอูเทพ's qi (ใจเดียวกับพี่ใหญ่). */
export function spendable(me: TablePlayer, players: TablePlayer[] = []): number {
  let n = me.tokens ?? 0;
  if (hasSkill(me, 'jadeSwords')) for (const g of players) if (g.alive && g.id !== me.id && hasSkill(g, 'oneHeart')) n += g.tokens ?? 0;
  return n;
}

/** Active skills this player could use now in their play phase (ignores whether they own enough cards). */
export function activeSkills(me: TablePlayer, players: TablePlayer[] = []): SkillSpec[] {
  return SPECS.filter((spec) => {
    if (!hasSkill(me, (spec.owner ?? spec.key) as never)) return false;
    if (spec.cost && spendable(me, players) < spec.cost) return false;
    switch (spec.key) {
      case 'jadeSwords':
      case 'sevenArmies':
      case 'southStorm':
      case 'chainShips':
        return true;
      case 'starSwap':
        return (me.stars?.length ?? me.starCount ?? 0) > 0;
      case 'starShield':
        return !me.roundUsed.includes('starShield') && (me.stars?.length ?? me.starCount ?? 0) > 0;
      case 'redCliffBurn':
        return players.some((p) => p.alive && p.fireChain);
      case 'gaopingCoup':
        return !me.gameUsed.includes('gaopingCoup');
      case 'kunpengRise':
        return inKun(me);
      case 'skyHalberd':
        return !me.turnUsed.includes('skyHalberd');
      case 'drill':
        return !me.turnUsed.includes('drill') && me.strikesUsed < strikeLimit(me);
      case 'hefei':
        return me.strikesUsed < strikeLimit(me);
      case 'fiveBeasts':
        return me.hp < me.maxHp;
      case 'spearElixir':
        return players.some((p) => p.alive && p.hp < p.maxHp);
      case 'spearFire':
        return me.strikesUsed < strikeLimit(me);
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
      case 'bewitch':
        return !me.gameUsed.includes('bewitch');
      case 'twinSwords':
        return true;
      case 'hiddenBlade':
        return !me.turnUsed.includes('hiddenBlade') && me.strikesUsed < strikeLimit(me);
      case 'northernAdvance':
        return (me.tokens ?? 0) >= 3;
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
    case 'gearNear':
      // อ้วนสุด as ruler: his gear can't be taken or knocked off
      return others
        .filter((p) => distance(players, meId, p.id) <= 1 && (p.equip.weapon || p.equip.weapon2 || p.equip.armor || p.equip.horsePlus || p.equip.horseMinus))
        .filter((p) => !hasSkill(p, 'imperialVault'))
        .map((p) => p.id);
    case 'near2':
      return others.filter((p) => distance(players, meId, p.id) <= 2).map((p) => p.id);
    case 'shuOther':
      return others.filter((p) => kingdomOf(p) === 'shu').map((p) => p.id);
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
    case 'unchained':
      // ร้อยโซ่เรือรบ: not on someone already in iron chains (the two chains keep apart)
      return others.filter((p) => !p.fireChain && !p.chained).map((p) => p.id);
    case 'gearAny':
      return players
        .filter((p) => p.alive && (p.equip.weapon || p.equip.weapon2 || p.equip.armor || p.equip.horsePlus || p.equip.horseMinus))
        .filter((p) => p.id === meId || !hasSkill(p, 'imperialVault'))
        .map((p) => p.id);
    case 'strikeFar':
      return others.filter((p) => !(me.noStrikeFemale && isFemale(p))).map((p) => p.id);
    case 'tigerWolf':
      // the first player needs someone else (not you) in their own attack range
      return others.filter((a) => others.some((b) => b.id !== a.id && inRange(players, a, b.id))).map((p) => p.id);
    default:
      return [];
  }
}
