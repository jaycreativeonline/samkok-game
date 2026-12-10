import type { Card, CardKind, EquipSlot, Suit } from './types';

export interface CardDef {
  kind: CardKind;
  name: string;
  text: string;
  /** Equipment only */
  slot?: EquipSlot;
  range?: number; // weapons
  extraStrikes?: number; // weapons
  needsTarget?: boolean;
}

export const CARD_DEFS: Record<string, CardDef> = {
  strike: { kind: 'strike', name: 'โจมตี', text: 'โจมตีผู้เล่นในระยะ 1 คน เป้าหมายต้องตั้งรับ ไม่งั้นเสียพลัง 1 (ปกติเทิร์นละ 1 ครั้ง)', needsTarget: true },
  guard: { kind: 'guard', name: 'ตั้งรับ', text: 'ใช้ป้องกันการโจมตี หรือการ์ดห่าธนู' },
  elixir: { kind: 'elixir', name: 'ยาวิเศษ', text: 'ฟื้นพลัง 1 ในเทิร์นของตัวเอง หรือใช้ช่วยผู้ที่กำลังจะตาย' },
  poison: { kind: 'poison', name: 'ยาพิษ', text: 'ใช้ในเทิร์นตัวเอง: การโจมตีครั้งถัดไปในเทิร์นนี้ +1 ดาเมจ (เทิร์นละครั้ง) หรือเมื่อตัวเองกำลังจะตาย ใช้เพื่อให้พลังกลับมาเป็น 1' },
  sabotage: { kind: 'sabotage', name: 'เผาเสบียง', text: 'ทิ้งการ์ดแบบสุ่ม 1 ใบของผู้เล่นใดก็ได้ (ในมือหรืออุปกรณ์)', needsTarget: true },
  raid: { kind: 'raid', name: 'ปล้นค่าย', text: 'ขโมยการ์ดแบบสุ่ม 1 ใบจากผู้เล่นในระยะห่าง 1', needsTarget: true },
  duel: { kind: 'duel', name: 'ท้าประลอง', text: 'ผลัดกันทิ้งการ์ดโจมตี เริ่มจากเป้าหมาย ใครทิ้งไม่ได้เสียพลัง 1', needsTarget: true },
  volley: { kind: 'volley', name: 'ห่าธนู', text: 'ผู้เล่นอื่นทุกคนต้องทิ้งตั้งรับ ไม่งั้นเสียพลัง 1' },
  barbarian: { kind: 'barbarian', name: 'ทัพโจรป่า', text: 'ผู้เล่นอื่นทุกคนต้องทิ้งการ์ดโจมตี ไม่งั้นเสียพลัง 1' },
  supply: { kind: 'supply', name: 'เสบียงหลวง', text: 'จั่วการ์ด 2 ใบ' },
  feast: { kind: 'feast', name: 'งานเลี้ยงฉลอง', text: 'ผู้เล่นที่ยังมีชีวิตทุกคนฟื้นพลัง 1' },
  ironSword: { kind: 'weapon', slot: 'weapon', range: 2, name: 'กระบี่เหล็ก', text: 'อาวุธ ระยะโจมตี 2' },
  longSpear: { kind: 'weapon', slot: 'weapon', range: 3, name: 'ทวนยาว', text: 'อาวุธ ระยะโจมตี 3' },
  repeater: { kind: 'weapon', slot: 'weapon', range: 1, extraStrikes: 1, name: 'หน้าไม้กล', text: 'อาวุธ ระยะ 1 ใช้การ์ดโจมตีได้เพิ่ม 1 ครั้งต่อเทิร์น' },
  greatBow: { kind: 'weapon', slot: 'weapon', range: 5, name: 'คันธนูยักษ์', text: 'อาวุธ ระยะโจมตี 5' },
  rhinoArmor: { kind: 'armor', slot: 'armor', name: 'เกราะหนังแรด', text: 'เมื่อต้องตั้งรับ เปิดการ์ดตัดสิน ถ้าเป็นสีแดงถือว่าตั้งรับสำเร็จ' },
  warHorse: { kind: 'horsePlus', slot: 'horsePlus', name: 'ม้าศึก (+1)', text: 'ผู้อื่นนับระยะมาหาคุณ +1' },
  swiftHorse: { kind: 'horseMinus', slot: 'horseMinus', name: 'ม้าเร็ว (−1)', text: 'คุณนับระยะไปหาผู้อื่น −1' },
};

/** How many copies of each card are in the deck. */
const DECK_LIST: [string, number][] = [
  ['strike', 24],
  ['guard', 14],
  ['elixir', 8],
  ['poison', 4],
  ['sabotage', 4],
  ['raid', 3],
  ['duel', 2],
  ['volley', 1],
  ['barbarian', 2],
  ['supply', 3],
  ['feast', 1],
  ['ironSword', 1],
  ['longSpear', 1],
  ['repeater', 1],
  ['greatBow', 1],
  ['rhinoArmor', 2],
  ['warHorse', 2],
  ['swiftHorse', 2],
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

export const SUIT_SYMBOL: Record<Suit, string> = { spade: '♠', heart: '♥', club: '♣', diamond: '♦' };

const RANK_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const cardLabel = (c: Card) => `${CARD_DEFS[c.def].name} ${SUIT_SYMBOL[c.suit]}${RANK_LABEL[c.rank]}`;
