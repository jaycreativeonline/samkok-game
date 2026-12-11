import type { Role } from './types';

export type SkillKey =
  // Shu
  | 'cottage'
  | 'shoulder'
  | 'peachOath'
  | 'drill'
  | 'fiveGates'
  | 'thickSkin'
  | 'rage'
  | 'genius'
  | 'eastWind'
  | 'breakthrough'
  | 'silverKnight'
  // Wei
  | 'hero'
  | 'edict'
  | 'gatherTalent'
  | 'longPlan'
  | 'trap'
  | 'bloodline'
  | 'vanguard'
  | 'hefei'
  | 'retreat'
  | 'strategist'
  | 'seeThrough'
  // Wu
  | 'invest'
  | 'unity'
  | 'navalGuard'
  | 'redCliff'
  | 'feignDefeat'
  | 'tigerBow'
  | 'flee'
  | 'raid100'
  | 'celebrate'
  | 'calm'
  | 'burnCamps'
  // Qun
  | 'hulao'
  | 'redHare'
  | 'palaceSpy'
  | 'charm'
  | 'gift'
  | 'undying'
  | 'meiwu'
  | 'tribute'
  | 'conscript'
  | 'qunAlliance'
  | 'flock'
  | 'divineDoctor'
  | 'fiveBeasts';

export type Kingdom = 'shu' | 'wei' | 'wu' | 'qun';

export interface SkillDef {
  key: SkillKey;
  name: string;
  /** Short label from the design doc (🔵 🟢 🟡 🔴 🟣 ⭐ 👑 …). */
  icon: string;
  text: string;
  /** main = normal skill, special = ⭐ (commander / leader), ruler = 👑 (only while ruler). */
  type: 'main' | 'special' | 'ruler';
}

export interface General {
  name: string;
  kingdom: Kingdom;
  hp: number;
  gender: 'm' | 'f';
  rank?: 'commander' | 'leader';
  skills: SkillDef[];
}

const sk = (key: SkillKey, icon: string, name: string, text: string, type: SkillDef['type'] = 'main'): SkillDef => ({
  key,
  icon,
  name,
  text,
  type,
});

export const GENERALS: Record<string, General> = {
  // ------------------------------------------------------------ Shu
  liubei: {
    name: 'เล่าปี่',
    kingdom: 'shu',
    hp: 4,
    gender: 'm',
    rank: 'leader',
    skills: [
      sk('cottage', '🟢', 'เยือนกระท่อมสามครั้ง', 'ในช่วงจั่ว เลือกได้ว่าจะจั่วปกติ หรือจั่ว 3 ใบเข้ามือก่อน แล้วทิ้งการ์ดในมือ 2 ใบ (รวมใบที่เพิ่งจั่วมาด้วย)'),
      sk('shoulder', '⭐', 'รับแทนพี่น้อง', 'รอบละครั้ง เมื่อขุนพลจ๊กคนอื่นจะได้รับความเสียหาย คุณรับแทนได้ แล้วจั่วการ์ด 2 ใบ (ต้องมีขุนพลจ๊กคนอื่นอยู่บนสนาม)', 'special'),
      sk('peachOath', '👑', 'คำสาบานสวนท้อ', 'รอบละครั้ง เมื่อขุนพลจ๊กคนใดกำลังจะตาย (รวมตัวคุณ) ทิ้งการ์ด 2 ใบ แล้วพลังของเขากลับมาเป็น 1', 'ruler'),
    ],
  },
  guanyu: {
    name: 'กวนอู',
    kingdom: 'shu',
    hp: 4,
    gender: 'm',
    rank: 'commander',
    skills: [
      sk('drill', '🟡', 'ฝึกง้าวทุกเช้า', 'เทิร์นละครั้ง ทิ้งการ์ด 2 ใบใดก็ได้ ใช้แทนการ์ดโจมตี 1 ใบ'),
      sk('fiveGates', '⭐', 'ฝ่าห้าด่านหกขุนพล', 'ทุกครั้งที่คุณสังหารผู้เล่นได้ ฟื้นพลัง 1 และใช้การ์ดโจมตีได้เพิ่ม 1 ครั้งในเทิร์นนั้น', 'special'),
    ],
  },
  zhangfei: {
    name: 'เตียวหุย',
    kingdom: 'shu',
    hp: 4,
    gender: 'm',
    rank: 'commander',
    skills: [
      sk('thickSkin', '🟡', 'หนังหนาใจเด็ด', 'รอบละครั้ง เมื่อต้องใช้การ์ดตั้งรับแต่ไม่มี ทิ้งการ์ด 2 ใบใดก็ได้ ใช้แทนการ์ดตั้งรับ 1 ใบ'),
      sk('rage', '⭐', 'เจ็บแล้วเดือด', 'เมื่อคุณเสียพลัง เทิร์นถัดไปของคุณใช้การ์ดโจมตีได้เพิ่ม 1 ครั้ง', 'special'),
    ],
  },
  zhugeliang: {
    name: 'ขงเบ้ง',
    kingdom: 'shu',
    hp: 3,
    gender: 'm',
    skills: [
      sk('genius', '🔵', 'อัจฉริยะ', 'จั่วการ์ดเพิ่ม 1 ใบในช่วงจั่ว'),
      sk('eastWind', '🟣', 'ยืมลมตะวันออก', 'รอบละครั้ง เมื่อมีการเปิดการ์ดตัดสิน (ของใครก็ได้) สั่งให้ทิ้งใบนั้นแล้วเปิดใบใหม่'),
    ],
  },
  zhaoyun: {
    name: 'จูล่ง',
    kingdom: 'shu',
    hp: 4,
    gender: 'm',
    rank: 'commander',
    skills: [
      sk('breakthrough', '🔴', 'ทะลวงทัพ', 'ทุกครั้งที่คุณตั้งรับสำเร็จ (ป้องกันการโจมตีได้จริง) จั่วการ์ด 1 ใบ'),
      sk('silverKnight', '⭐', 'อัศวินเกราะเงิน', 'เมื่อคุณสวมทั้งอาวุธและม้า ถ้าการโจมตีของคุณถูกตั้งรับได้ คุณเอาการ์ดตั้งรับใบนั้นมาไว้ในมือ', 'special'),
    ],
  },
  // ------------------------------------------------------------ Wei
  caocao: {
    name: 'โจโฉ',
    kingdom: 'wei',
    hp: 4,
    gender: 'm',
    rank: 'leader',
    skills: [
      sk('hero', '🔴', 'วีรบุรุษยุคทมิฬ', 'เมื่อเสียพลัง จั่วการ์ด 1 ใบต่อพลังที่เสีย'),
      sk('edict', '⭐', 'ราชโองการ', 'เทิร์นละครั้ง เมื่อขุนพลวุยคนอื่นทำดาเมจได้ คุณจั่วการ์ด 1 ใบ', 'special'),
      sk('gatherTalent', '👑', 'รวบรวมคนเก่ง', 'ทุกครั้งที่ผู้เล่นคนใดตาย เลือกการ์ด 1 ใบจากการ์ดที่เขาทิ้งตอนตาย เก็บเข้ามือ', 'ruler'),
    ],
  },
  simayi: {
    name: 'สุมาอี้',
    kingdom: 'wei',
    hp: 3,
    gender: 'm',
    skills: [
      sk('longPlan', '🟢', 'วางแผนระยะยาว', 'ตอนจบเทิร์น วางการ์ดในมือ 1 ใบคว่ำไว้เป็น "แผน" (สูงสุด 2 ใบ) ใช้ได้เหมือนอยู่ในมือ แต่ไม่นับเป็นการ์ดในมือ และถูกปล้นหรือเผาไม่ได้'),
      sk('trap', '🔴', 'ล่อเข้ากับดัก', 'รอบละครั้ง เมื่อคุณถูกโจมตี ทิ้งการ์ดแผน 1 ใบเพื่อยกเลิกการโจมตีนั้น'),
    ],
  },
  xiahoudun: {
    name: 'แฮหัวตุ้น',
    kingdom: 'wei',
    hp: 4,
    gender: 'm',
    rank: 'commander',
    skills: [
      sk('bloodline', '🔴', 'เลือดเนื้อพ่อแม่', 'เมื่อเสียพลังจากการโจมตี โจมตีกลับผู้โจมตีได้ทันทีด้วยการ์ดโจมตี 1 ใบ (ไม่สนระยะ ไม่นับโควตา)'),
      sk('vanguard', '⭐', 'ทัพหน้าวุย', 'รอบละครั้ง เมื่อเจ้าผู้ครองถูกทำความเสียหาย คุณโจมตีผู้ที่ทำความเสียหายได้ทันทีด้วยการ์ดโจมตี 1 ใบ (ไม่สนระยะ ไม่นับโควตา)', 'special'),
    ],
  },
  zhangliao: {
    name: 'เตียวเลี้ยว',
    kingdom: 'wei',
    hp: 4,
    gender: 'm',
    rank: 'commander',
    skills: [
      sk('hefei', '🟡', 'บุกหับป๋า', 'ในเทิร์นของคุณ ใช้การ์ดตั้งรับแทนการ์ดโจมตีได้'),
      sk('retreat', '⭐', 'ถอยทัพรวดเร็ว', 'เมื่อพลังของคุณเหลือ 2 หรือน้อยกว่า ผู้ที่จะโจมตีคุณ ระยะโจมตี −1', 'special'),
    ],
  },
  guojia: {
    name: 'กุยแก',
    kingdom: 'wei',
    hp: 3,
    gender: 'm',
    skills: [
      sk('strategist', '🔴', 'เสนาธิการ', 'เทิร์นละครั้ง เมื่อใช้การ์ดกลยุทธ์ จั่วการ์ด 1 ใบ'),
      sk('seeThrough', '🔴', 'รู้ทันกลศึก', 'เมื่อคุณเสียพลังจากการ์ดกลยุทธ์ จั่วการ์ด 1 ใบ'),
    ],
  },
  // ------------------------------------------------------------ Wu
  sunquan: {
    name: 'ซุนกวน',
    kingdom: 'wu',
    hp: 4,
    gender: 'm',
    rank: 'leader',
    skills: [
      sk('invest', '🟢', 'ลงทุนคน', 'เทิร์นละครั้ง มอบการ์ด 1 ใบให้ผู้เล่นอื่น ตอนเริ่มเทิร์นถัดไปของคุณ ถ้าเขายังมีชีวิต คุณจั่วการ์ด 2 ใบ'),
      sk('unity', '⭐', 'ร่วมใจกังตั๋ง', 'รอบละครั้ง เมื่อขุนพลง่อคนอื่นเสียพลัง มอบการ์ดในมือ 1 ใบให้เขา แล้วคุณจั่วการ์ด 1 ใบ', 'special'),
      sk('navalGuard', '👑', 'ทัพเรือคุ้มกัน', 'เมื่อคุณถูกโจมตี ขอให้ขุนพลง่อคนอื่นใช้การ์ดตั้งรับแทนได้ ถ้าไม่มีใครใช้ คุณยังใช้การ์ดตั้งรับเองได้ตามปกติ', 'ruler'),
    ],
  },
  zhouyu: {
    name: 'จิวยี่',
    kingdom: 'wu',
    hp: 3,
    gender: 'm',
    skills: [
      sk('redCliff', '🟡', 'ไฟผาแดง', 'เทิร์นละครั้ง ใช้การ์ด ♦ ใดก็ได้แทนเผาเสบียง'),
      sk('feignDefeat', '🔴', 'แสร้งพ่าย', 'รอบละครั้ง เมื่อคุณเสียพลัง เลือกผู้เล่น 1 คน เขาต้องใช้การ์ดโจมตีกับคนที่ทำดาเมจคุณ (ไม่สนระยะ) ไม่งั้นต้องมอบการ์ด 1 ใบให้คุณ'),
    ],
  },
  sunshangxiang: {
    name: 'ซุนซ่างเซียง',
    kingdom: 'wu',
    hp: 3,
    gender: 'f',
    skills: [
      sk('tigerBow', '🔵', 'คันธนูพยัคฆ์', 'ขณะสวมอาวุธ เมื่อการโจมตีของคุณทำดาเมจได้ เลือก: ทิ้งอุปกรณ์ที่เป้าหมายสวมอยู่ 1 ชิ้น หรือทิ้งการ์ดสุ่มในมือเป้าหมาย 1 ใบ'),
      sk('flee', '🔴', 'หนีกลับกังตั๋ง', 'ครั้งเดียวต่อเกม เมื่อคุณกำลังจะตาย ทิ้งอุปกรณ์ทั้งหมดที่สวมอยู่ (ต้องมีอย่างน้อย 1 ชิ้น) แล้วพลังกลับมาเป็น 1'),
    ],
  },
  ganning: {
    name: 'กำเหลง',
    kingdom: 'wu',
    hp: 4,
    gender: 'm',
    rank: 'commander',
    skills: [
      sk('raid100', '🟡', 'ร้อยม้าบุกค่าย', 'เทิร์นละครั้ง ใช้การ์ดโจมตีแทนปล้นค่าย กับผู้เล่นในระยะโจมตี'),
      sk('celebrate', '⭐', 'ฉลองชัย', 'เมื่อคุณปล้นค่ายได้การ์ดโจมตี ใช้การ์ดนั้นโจมตีได้ทันที ไม่นับโควตา', 'special'),
    ],
  },
  luxun: {
    name: 'ลกซุน',
    kingdom: 'wu',
    hp: 3,
    gender: 'm',
    skills: [
      sk('calm', '🔴', 'ใจเย็นดุจน้ำ', 'จบเทิร์นโดยไม่ได้ใช้การ์ดโจมตี จั่วการ์ด 1 ใบ'),
      sk('burnCamps', '🟢', 'เผาค่ายเจ็ดร้อยลี้', 'ครั้งเดียวต่อเกม ผู้เล่นอื่นทุกคนที่มีอุปกรณ์ ต้องทิ้งอุปกรณ์ 1 ชิ้น'),
    ],
  },
  // ------------------------------------------------------------ Qun
  lubu: {
    name: 'ลิโป้',
    kingdom: 'qun',
    hp: 4,
    gender: 'm',
    rank: 'commander',
    skills: [
      sk('hulao', '🔵', 'ศึกด่านหูเหลา', 'ผู้ที่ถูกคุณโจมตีต้องใช้การ์ดตั้งรับ 2 ใบจึงจะป้องกันได้ (เกราะหนังแรดที่เปิดได้สีแดงยังป้องกันได้ทันที)'),
      sk('redHare', '⭐', 'ม้าเซ็กเธาว์', 'ขณะสวมม้า รอบละครั้ง เมื่อการโจมตีของคุณถูกป้องกันได้ โจมตีซ้ำได้อีก 1 ครั้ง (ไม่นับโควตา)', 'special'),
    ],
  },
  diaochan: {
    name: 'เตียวเสี้ยน',
    kingdom: 'qun',
    hp: 3,
    gender: 'f',
    skills: [
      sk('palaceSpy', '🟢', 'สายลับในวัง', 'เทิร์นละครั้ง ดูการ์ดในมือของผู้เล่นอื่น 1 คนในระยะโจมตี แล้วเลือกเอาการ์ด ♥ มา 1 ใบ (ถ้ามี)'),
      sk('charm', '🟣', 'เสน่ห์ยวนใจ', 'เมื่อถูกโจมตี เปิดตัดสิน ถ้าเป็น ♥ การโจมตีถูกยกเลิก และคุณได้การ์ดโจมตีใบนั้นมาไว้ในมือ'),
    ],
  },
  dongzhuo: {
    name: 'ตั๋งโต๊ะ',
    kingdom: 'qun',
    hp: 8,
    gender: 'm',
    skills: [
      sk('gift', '💗', 'ของกำนัลแด่นารี', 'เทิร์นละครั้ง มอบการ์ด 1 ใบให้ขุนพลหญิง แล้วจั่ว 2 ใบ ❌ เทิร์นนั้นใช้การ์ดโจมตีกับขุนพลหญิงไม่ได้'),
      sk('undying', '🛡️', 'ไม่ยอมตายง่าย', 'ครั้งเดียวต่อเกม เมื่อคุณกำลังจะตาย พลังกลับมาเป็น 2 ทันที'),
      sk('meiwu', '🪙', 'คลังเหมยอู๋', 'ทุกครั้งที่ทำความเสียหายให้ผู้เล่นอื่น ได้ทองคำ 1 (สูงสุด 4) ❌ ใช้การ์ดกลยุทธ์ที่ไม่ใช่แบบหน่วงเวลา (รวมยับยั้ง) ต้องจ่ายทองคำ 1 หรือเสียพลัง 1'),
      sk('tribute', '👑', 'ส่วยราชสำนัก', 'เทิร์นละครั้ง เมื่อคุณได้รับความเสียหายจากผู้เล่นอื่น ผู้นั้นต้องมอบการ์ดในมือให้คุณ 1 ใบ (เขาเลือกเอง)', 'ruler'),
    ],
  },
  yuanshao: {
    name: 'อ้วนเสี้ยว',
    kingdom: 'qun',
    hp: 4,
    gender: 'm',
    rank: 'leader',
    skills: [
      sk('conscript', '🟢', 'เกณฑ์ทหาร', 'เทิร์นละครั้ง ทิ้งการ์ดอุปกรณ์ 1 ใบ (จากมือหรือที่สวมอยู่) แล้วจั่วการ์ด 2 ใบ'),
      sk('qunAlliance', '⭐', 'ผู้นำพันธมิตร', 'ตอนเริ่มเทิร์น ถ้ามีขุนพลอิสระคนอื่นยังมีชีวิต เลือก 1 คน คุณกับเขาจั่วการ์ดคนละ 1 ใบ', 'special'),
      sk('flock', '👑', 'คนแห่มาสวามิภักดิ์', 'ทุกครั้งที่กบฏหรือไส้ศึกตาย คุณฟื้นพลัง 1 และจั่วการ์ด 1 ใบ', 'ruler'),
    ],
  },
  huatuo: {
    name: 'ฮัวโต๋',
    kingdom: 'qun',
    hp: 3,
    gender: 'm',
    skills: [
      sk('divineDoctor', '🔵', 'หมอเทวดา', 'ตอนเริ่มเทิร์น เลือกผู้เล่นอื่น 1 คนที่พลังไม่เต็ม ให้ฟื้นพลัง 1'),
      sk('fiveBeasts', '🟡', 'ตำรับห้าสัตว์', 'ใช้การ์ดสีแดงใดก็ได้แทนยาวิเศษ'),
    ],
  },
};

export function skillDef(general: string, key: SkillKey): SkillDef | undefined {
  return GENERALS[general]?.skills.find((s) => s.key === key);
}

/** Does this player have the skill right now? Ruler skills only count for the ruler. */
export function hasSkill(p: { general: string; role?: Role | null }, key: SkillKey): boolean {
  const s = skillDef(p.general, key);
  if (!s) return false;
  return s.type !== 'ruler' || p.role === 'ruler';
}

export const isFemale = (p: { general: string }) => GENERALS[p.general]?.gender === 'f';
export const kingdomOf = (p: { general: string }) => GENERALS[p.general]?.kingdom;
