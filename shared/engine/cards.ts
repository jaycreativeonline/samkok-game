import type { Card, CardKind, EquipSlot, Suit } from './types';

export interface CardDef {
  kind: CardKind;
  name: string;
  text: string;
  /** The rule in a few words, for the small card in the hand (the magnifier shows `text`). */
  short: string;
  /** Equipment only */
  slot?: EquipSlot;
  range?: number; // weapons
  extraStrikes?: number; // weapons
  unlimitedStrikes?: boolean; // weapons: no attack limit
  needsTarget?: boolean;
  /** Weapon: attacks ignore the target's armor. */
  ignoreArmor?: boolean;
  /** Horse: how far it stretches your attack range (default 1). */
  reach?: number;
  /** Fire / lightning attacks: the element of their damage. */
  element?: 'fire' | 'thunder';
  /** Never in the deck (a skill's stand-in). */
  hidden?: boolean;
}

export const CARD_DEFS: Record<string, CardDef> = {
  strike: { kind: 'strike', name: 'โจมตี', text: 'โจมตีผู้เล่นในระยะโจมตี 1 คน เป้าหมายต้องตั้งรับ ไม่งั้นเสียพลังชีวิต 1 หน่วย (ปกติเทิร์นละ 1 ครั้ง)', short: 'ใช้โจมตีผู้เล่น 1 คนในระยะ', needsTarget: true },
  fireStrike: { kind: 'strike', element: 'fire', name: 'โจมตีไฟ', text: 'ใช้แทนการ์ดโจมตี (นับโควตาเหมือนกัน) โจมตีโดน = ความเสียหายไฟ · เป้าหมายสวมโล่หวาย ความเสียหาย +1', short: 'โจมตีไฟใส่ผู้เล่น 1 คนในระยะ', needsTarget: true },
  thunderStrike: { kind: 'strike', element: 'thunder', name: 'โจมตีไฟฟ้า', text: 'ใช้แทนการ์ดโจมตี (นับโควตาเหมือนกัน) โจมตีโดน = ความเสียหายไฟฟ้า · ไม่สนเกราะของเป้าหมาย', short: 'โจมตีไฟฟ้าใส่ผู้เล่น 1 คนในระยะ', needsTarget: true },
  guard: { kind: 'guard', name: 'ตั้งรับ', text: 'ใช้ป้องกันการโจมตี หรือการ์ดฝนธนู', short: 'ใช้ป้องกันการโจมตีหรือฝนธนู' },
  elixir: { kind: 'elixir', name: 'ยาวิเศษ', text: 'ในเทิร์นของตัวเอง ฟื้นพลังชีวิต 1 หน่วย ให้ตัวเองหรือผู้เล่นคนใดก็ได้ที่บาดเจ็บ หรือใช้ช่วยผู้ที่กำลังจะตาย', short: 'ฟื้นพลังชีวิต 1 หน่วย', needsTarget: true },
  poison: { kind: 'poison', name: 'ยาพิษ', text: 'ใช้ในเทิร์นตัวเอง: การโจมตีครั้งถัดไปในเทิร์นนี้ +1 ดาเมจ (เทิร์นละครั้ง) หรือเมื่อตัวเองกำลังจะตาย ใช้เพื่อให้พลังชีวิตกลับมาเป็น 1 หน่วย', short: 'โจมตีครั้งถัดไป +1 ดาเมจ' },
  sabotage: { kind: 'sabotage', name: 'เผาเสบียง', text: 'เลือกผู้เล่นในระยะโจมตี 1 คน แล้วเลือกการ์ดของเขา 1 ใบทิ้งไป (การ์ดในมือที่คว่ำอยู่ หรืออุปกรณ์ที่สวม)', short: 'ทิ้งการ์ดของผู้เล่นในระยะ 1 ใบ', needsTarget: true },
  raid: { kind: 'raid', name: 'ปล้นค่าย', text: 'เลือกผู้เล่นในระยะโจมตี 1 คน แล้วเลือกการ์ดของเขา 1 ใบมาเก็บไว้ (การ์ดในมือที่คว่ำอยู่ หรืออุปกรณ์ที่สวม)', short: 'ชิงการ์ดของผู้เล่นในระยะ 1 ใบ', needsTarget: true },
  duel: { kind: 'duel', name: 'ท้าประลอง', text: 'ท้าผู้เล่นในระยะโจมตี ผู้ใช้เลือกว่าใครออกก่อน แล้วผลัดกันทิ้งการ์ดโจมตี ใครทิ้งไม่ได้เสียพลังชีวิต 1 หน่วย', short: 'ผลัดกันทิ้งโจมตี ใครไม่มีเสียพลังชีวิต 1', needsTarget: true },
  volley: { kind: 'volley', name: 'ฝนธนู', text: 'ผู้เล่นอื่นทุกคนต้องทิ้งตั้งรับ ไม่งั้นเสียพลังชีวิต 1 หน่วย', short: 'คนอื่นต้องทิ้งตั้งรับ ไม่งั้นเสียพลังชีวิต 1' },
  barbarian: { kind: 'barbarian', name: 'ทัพโจรป่า', text: 'ผู้เล่นอื่นทุกคนต้องทิ้งการ์ดโจมตี ไม่งั้นเสียพลังชีวิต 1 หน่วย', short: 'คนอื่นต้องทิ้งโจมตี ไม่งั้นเสียพลังชีวิต 1' },
  supply: { kind: 'supply', name: 'เสบียงหลวง', text: 'จั่วการ์ด 2 ใบ', short: 'จั่วการ์ด 2 ใบ' },
  feast: { kind: 'feast', name: 'งานเลี้ยงฉลอง', text: 'ผู้เล่นที่ยังมีชีวิตทุกคนฟื้นพลังชีวิต 1 หน่วย', short: 'ทุกคนฟื้นพลังชีวิต 1 หน่วย' },
  nullify: { kind: 'nullify', name: 'ยับยั้ง', text: 'ยกเลิกผลของการ์ดกลยุทธ์ 1 ใบ (ยับยั้งการยับยั้งได้)', short: 'ยกเลิกการ์ดกลยุทธ์ 1 ใบ' },
  alliance: { kind: 'alliance', name: 'สร้างพันธมิตร', text: 'คุณกับผู้เล่นที่เลือกต่างจั่วการ์ด 1 ใบ', short: 'คุณและคนที่เลือก จั่วคนละ 1 ใบ', needsTarget: true },
  lightning: { kind: 'lightning', name: 'ฟ้าผ่า', text: 'หน่วงเวลา: วางหน้าตัวเอง ตอนเริ่มเทิร์นเปิดตัดสิน ถ้าเป็น ♠ ได้รับความเสียหายไฟฟ้า 2 หน่วย (ลามไปหาผู้ติดโซ่ตรวนคนอื่นคนละ 1 หน่วย) ไม่งั้นส่งต่อให้คนถัดไป (ยับยั้งได้เฉพาะตอนวาง)', short: 'เปิดได้ ♠ เสียหายไฟฟ้า 2 หน่วย' },
  /** บู๊ขิวเขียม's face-down ทัพลับ (never in the deck): used as a strike or a guard. */
  secretArmy: { kind: 'strike', name: 'ทัพลับ', text: 'การ์ดคว่ำของบู๊ขิวเขียม: ใช้แทนการ์ดโจมตีหรือการ์ดตั้งรับได้', short: 'ใช้แทนโจมตีหรือตั้งรับ', needsTarget: true },
  confine: { kind: 'confine', name: 'กักบริเวณ', text: 'หน่วงเวลา: วางหน้าผู้เล่นในระยะโจมตี ตอนเริ่มเทิร์นเปิดตัดสิน ถ้าไม่ใช่ ♥ ข้ามทั้งช่วงจั่วและช่วงเล่นการ์ด (ยับยั้งได้เฉพาะตอนวาง)', short: 'ขังคนในระยะ ให้ข้ามช่วงจั่วและเล่น', needsTarget: true },
  fireRaid: { kind: 'fireRaid', name: 'ลอบเผาค่าย', text: 'เลือกผู้เล่น 1 คน ไม่สนระยะ เขาเปิดการ์ดในมือแบบสุ่ม 1 ใบ คุณทิ้งการ์ดสีเดียวกันได้ 1 ใบ ถ้าทิ้ง เขาได้รับความเสียหายไฟ 1 หน่วย', short: 'ทิ้งการ์ดสีตรงกัน เผา 1 คน 1 หน่วย', needsTarget: true },
  chains: { kind: 'chains', name: 'โซ่ตรวน', text: 'เลือกผู้เล่น 2 คน ไม่สนระยะ ผูกโซ่ตรวนเข้าด้วยกัน (ผู้ติดโซ่เพลิงของจิวยี่เทพไม่รับผล) · โซ่แต่ละคู่แยกกัน แต่ถ้าผูกกับคนที่ติดโซ่อยู่แล้ว ทุกคนจะติดโซ่เส้นเดียวกัน · เลือก 2 คนที่ติดโซ่เส้นเดียวกัน = ปลดโซ่ทั้งคู่ · ผู้ติดโซ่ได้รับความเสียหายไฟหรือไฟฟ้า คนอื่นบนโซ่เส้นเดียวกันได้รับความเสียหายชนิดเดียวกันคนละ 1 หน่วย แล้วโซ่เส้นนั้นหลุด · เหลือติดโซ่คนเดียว โซ่หลุดทันที · หรือร้อยใหม่: ทิ้งแล้วจั่ว 1 ใบ', short: 'ผูกหรือปลดโซ่ผู้เล่น 2 คน' },
  /** เล่าปี่เทพ's ราชโองการปลดอาวุธ: knocks off one piece of gear (nullify can stop it). */
  godStrip: { kind: 'godStrip', hidden: true, name: 'ราชโองการปลดอาวุธ', text: 'ถอดอุปกรณ์ 1 ชิ้นของผู้เล่น 1 คน', short: 'ถอดอุปกรณ์ของผู้เล่น 1 ชิ้น' },
  ironSword: { kind: 'weapon', slot: 'weapon', range: 2, name: 'กระบี่เหล็ก', text: 'อาวุธ ระยะ 2 · ปลดอาวุธ: โจมตีโดน เป้าหมายทิ้งการ์ดสุ่มในมือ 1 ใบ', short: 'ระยะ 2 · โจมตีโดน เขาทิ้ง 1 ใบ' },
  longSpear: { kind: 'weapon', slot: 'weapon', range: 3, name: 'ทวนยาว', text: 'อาวุธ ระยะ 3 · แทงตกม้า: โจมตีโดน เป้าหมายทิ้งม้าที่สวมอยู่', short: 'ระยะ 3 · โจมตีโดน เขาทิ้งม้า' },
  repeater: { kind: 'weapon', slot: 'weapon', range: 1, unlimitedStrikes: true, name: 'หน้าไม้กล', text: 'อาวุธ: ระยะโจมตีเป็น 1 ใช้การ์ดโจมตีได้ไม่จำกัดครั้งในเทิร์นของตน', short: 'ระยะ 1 · โจมตีได้ไม่จำกัด' },
  greatBow: { kind: 'weapon', slot: 'weapon', range: 5, name: 'คันธนูยักษ์', text: 'อาวุธ ระยะ 5 · ศรเพลิง: โจมตีโดนคนที่ห่าง 3 ขึ้นไป เป้าหมายทิ้งการ์ดสุ่มในมือ 1 ใบ', short: 'ระยะ 5 · ยิงไกลโดน เขาทิ้ง 1 ใบ' },
  piercer: { kind: 'weapon', slot: 'weapon', range: 2, ignoreArmor: true, name: 'ง้าวทะลวงเกราะ', text: 'อาวุธ: ระยะโจมตีเป็น 2 การโจมตีของคุณไม่สนเกราะของเป้าหมาย', short: 'ระยะ 2 · โจมตีไม่สนเกราะ' },
  thunderSword: { kind: 'weapon', slot: 'weapon', range: 2, name: 'ดาบสายฟ้า', text: 'อาวุธ ระยะ 2 · ฟ้าผ่าตามดาบ: ถูกตั้งรับ เปิดตัดสิน ถ้าได้ ♠ เป้าหมายยังได้รับความเสียหายไฟฟ้า 1 หน่วย', short: 'ระยะ 2 · ถูกตั้งรับ ยังลุ้นฟ้าผ่าได้' },
  bloodSword: { kind: 'weapon', slot: 'weapon', range: 2, name: 'ดาบเลือด', text: 'อาวุธ ระยะ 2 · แลกเลือด: เทิร์นละครั้ง ยอมเสียพลังชีวิต 1 หน่วย ให้การโจมตีนั้นตั้งรับไม่ได้', short: 'ระยะ 2 · เสียพลังชีวิต 1 ให้ตั้งรับไม่ได้' },
  veilBow: { kind: 'weapon', slot: 'weapon', range: 3, name: 'ธนูม่านศร', text: 'อาวุธ ระยะ 3 · ม่านศร: เทิร์นละครั้ง ตอนโจมตี เปิดการ์ดบนกองจั่ว ถ้าเป็นการ์ดโจมตีเก็บเข้ามือ', short: 'ระยะ 3 · ตอนโจมตี ลุ้นได้การ์ดโจมตี' },
  rhinoArmor: { kind: 'armor', slot: 'armor', name: 'เกราะหนังแรด', text: 'เมื่อถูกโจมตี เปิดการ์ดตัดสิน สีแดงถือว่าตั้งรับสำเร็จ สีดำต้องใช้การ์ดตั้งรับเอง · กันฝนธนูไม่ได้', short: 'ถูกโจมตี เปิดได้สีแดง = ตั้งรับ' },
  rattan: { kind: 'armor', slot: 'armor', name: 'โล่หวาย', text: 'ไม่ได้รับผลจากฝนธนูและทัพโจรป่า', short: 'กันฝนธนูและทัพโจรป่า' },
  ironShield: { kind: 'armor', slot: 'armor', name: 'โล่เหล็ก', text: 'ดาเมจที่คุณได้รับจากการโจมตี ไม่เกินครั้งละ 1', short: 'ถูกโจมตี เสียไม่เกินครั้งละ 1' },
  warHorse: { kind: 'horsePlus', slot: 'horsePlus', name: 'ม้าศึก', text: 'ผู้ที่จะโจมตีคุณ ระยะโจมตี −1', short: 'คนอื่นโจมตีคุณ ระยะ −1' },
  swiftHorse: { kind: 'horseMinus', slot: 'horseMinus', name: 'ม้าเร็ว', text: 'ระยะโจมตี +1', short: 'ระยะโจมตี +1' },
  thunderHorse: { kind: 'horseMinus', slot: 'horseMinus', reach: 2, name: 'ม้าสายฟ้า', text: 'ระยะโจมตี +2', short: 'ระยะโจมตี +2' },
};

/** How many copies of each card are in the deck. */
export const DECK_LIST: [string, number][] = [
  ['strike', 30],
  ['fireStrike', 6],
  ['thunderStrike', 4],
  ['guard', 24],
  ['elixir', 12],
  ['poison', 6],
  ['sabotage', 4],
  ['raid', 4],
  ['duel', 4],
  ['volley', 4],
  ['barbarian', 4],
  ['supply', 4],
  ['feast', 4],
  ['nullify', 4],
  ['alliance', 4],
  ['lightning', 3],
  ['confine', 3],
  ['fireRaid', 3],
  ['chains', 3],
  ['ironSword', 2],
  ['longSpear', 2],
  ['repeater', 2],
  ['greatBow', 2],
  ['piercer', 2],
  ['thunderSword', 2],
  ['bloodSword', 2],
  ['veilBow', 2],
  ['rhinoArmor', 2],
  ['rattan', 2],
  ['ironShield', 2],
  ['warHorse', 2],
  ['swiftHorse', 2],
  ['thunderHorse', 3],
];

const SUITS: Suit[] = ['spade', 'heart', 'club', 'diamond'];

export function buildDeck(): Card[] {
  const cards: Card[] = [];
  let id = 1;
  for (const [def, n] of DECK_LIST) {
    for (let i = 0; i < n; i++) {
      const suit = SUITS[(id * 7) % 4];
      const rank = ((id * 5) % 13) + 1;
      cards.push({ id, def, suit, rank });
      id++;
    }
  }
  return cards;
}

export const isRed = (c: Card) => c.suit === 'heart' || c.suit === 'diamond';

export const kindOf = (c: Card) => CARD_DEFS[c.def].kind;

const TACTICS: CardKind[] = ['sabotage', 'raid', 'duel', 'volley', 'barbarian', 'supply', 'feast', 'nullify', 'alliance', 'lightning', 'confine', 'fireRaid', 'chains', 'godStrip'];
export const isTacticKind = (k: CardKind) => TACTICS.includes(k);
export const isDelayedKind = (k: CardKind) => k === 'lightning' || k === 'confine';
export const isEquipKind = (k: CardKind) => k === 'weapon' || k === 'armor' || k === 'horsePlus' || k === 'horseMinus';

/** Which cards a skill or prompt accepts. */
export type CardFilter = 'any' | 'guard' | 'strike' | 'diamond' | 'red' | 'black' | 'heart' | 'spade' | 'club' | 'equip' | 'basic' | 'tactic' | 'none' | 'horse' | 'sword' | 'nonSword' | 'gear';

/** The swords เตียวคับ may wear two of. */
export const SWORDS = ['ironSword', 'thunderSword', 'bloodSword'];

export function matchFilter(c: Card, f: CardFilter): boolean {
  switch (f) {
    case 'any':
      return true;
    case 'none':
      return false;
    case 'guard':
    case 'strike':
      return kindOf(c) === f;
    case 'diamond':
      return c.suit === 'diamond';
    case 'heart':
      return c.suit === 'heart';
    case 'spade':
      return c.suit === 'spade';
    case 'club':
      return c.suit === 'club';
    case 'basic':
      return !isEquipKind(kindOf(c)) && !isTacticKind(kindOf(c));
    case 'tactic':
      return isTacticKind(kindOf(c));
    case 'red':
      return isRed(c);
    case 'black':
      return !isRed(c);
    case 'equip':
      return isEquipKind(kindOf(c));
    case 'horse':
      return kindOf(c) === 'horsePlus' || kindOf(c) === 'horseMinus';
    case 'sword':
      return SWORDS.includes(c.def);
    case 'nonSword':
      return kindOf(c) === 'weapon' && !SWORDS.includes(c.def);
    case 'gear':
      return kindOf(c) === 'weapon' || kindOf(c) === 'armor';
  }
}

export const SUIT_SYMBOL: Record<Suit, string> = { spade: '♠', heart: '♥', club: '♣', diamond: '♦' };

const RANK_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const cardLabel = (c: Card) => `${CARD_DEFS[c.def].name} ${SUIT_SYMBOL[c.suit]}${RANK_LABEL[c.rank]}`;
