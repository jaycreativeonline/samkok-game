export type SkillKey =
  | 'healBonus'
  | 'drawOnDamaged'
  | 'handLimit'
  | 'range'
  | 'extraStrike'
  | 'drawBonus'
  | 'matchless'
  | 'elusive'
  | 'drawOnGuard';

export interface General {
  name: string;
  kingdom: 'shu' | 'wei' | 'wu' | 'qun';
  hp: number;
  skill: SkillKey;
  skillName: string;
  skillText: string;
}

export const GENERALS: Record<string, General> = {
  liubei: { name: 'เล่าปี่', kingdom: 'shu', hp: 4, skill: 'healBonus', skillName: 'เมตตาธรรม', skillText: 'ยาวิเศษที่คุณใช้ฟื้นพลังเพิ่มอีก 1' },
  guanyu: { name: 'กวนอู', kingdom: 'shu', hp: 4, skill: 'range', skillName: 'ง้าวมังกร', skillText: 'ระยะโจมตีของคุณ +1' },
  zhangfei: { name: 'เตียวหุย', kingdom: 'shu', hp: 4, skill: 'extraStrike', skillName: 'ใจกล้า', skillText: 'ใช้การ์ดโจมตีได้เพิ่ม 1 ครั้งต่อเทิร์น' },
  zhugeliang: { name: 'ขงเบ้ง', kingdom: 'shu', hp: 3, skill: 'drawBonus', skillName: 'อัจฉริยะ', skillText: 'จั่วการ์ดเพิ่ม 1 ใบในช่วงจั่ว' },
  zhaoyun: { name: 'จูล่ง', kingdom: 'shu', hp: 4, skill: 'drawOnGuard', skillName: 'ทะลวงทัพ', skillText: 'ทุกครั้งที่ใช้การ์ดตั้งรับ จั่วการ์ด 1 ใบ' },
  caocao: { name: 'โจโฉ', kingdom: 'wei', hp: 4, skill: 'drawOnDamaged', skillName: 'ฉวยโอกาส', skillText: 'เมื่อเสียพลัง จั่วการ์ด 1 ใบต่อพลังที่เสีย' },
  sunquan: { name: 'ซุนกวน', kingdom: 'wu', hp: 4, skill: 'handLimit', skillName: 'คลังกังตั๋ง', skillText: 'ถือการ์ดในมือได้เกินพลังชีวิต 2 ใบ' },
  lubu: { name: 'ลิโป้', kingdom: 'qun', hp: 4, skill: 'matchless', skillName: 'ศึกด่านหูเหลา', skillText: 'ผู้ที่ถูกคุณโจมตีต้องใช้การ์ดตั้งรับ 2 ใบจึงจะป้องกันได้ · ขณะสวมม้า รอบละครั้ง เมื่อการโจมตีถูกป้องกัน โจมตีซ้ำได้อีก 1 ครั้ง' },
  diaochan: { name: 'เตียวเสี้ยน', kingdom: 'qun', hp: 3, skill: 'elusive', skillName: 'งามล่มเมือง', skillText: 'ผู้ที่จะโจมตีคุณ ระยะโจมตี −1' },
};

export const hasSkill = (p: { general: string }, s: SkillKey) => GENERALS[p.general]?.skill === s;
