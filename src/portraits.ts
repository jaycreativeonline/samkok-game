/**
 * Original, hand-built SVG portraits for the generals. Each portrait is composed from
 * simple parts (face, brows, beard, headgear, armour, accessory) so new generals are easy to add.
 */

type Beard = 'none' | 'long' | 'spiky' | 'goatee' | 'full' | 'thin';
type Hat = 'crown' | 'hood' | 'helmet' | 'scholar' | 'official' | 'feathers' | 'wuCrown' | 'bun' | 'band';
type Brows = 'calm' | 'fierce' | 'soft';
type Extra = 'fan' | 'none' | 'earrings';

interface Look {
  bg: [string, string]; // gradient inner, outer
  skin: string;
  hair: string;
  beard: Beard;
  beardColor?: string;
  hat: Hat;
  hatColor: string;
  hatAccent: string;
  brows: Brows;
  armor: string;
  armorAccent: string;
  extra: Extra;
  lips?: string;
}

const SHU: [string, string] = ['#7fb36f', '#24401f'];
const WEI: [string, string] = ['#7a9fd8', '#1d2f52'];
const WU: [string, string] = ['#e07e6e', '#4d1a14'];
const QUN: [string, string] = ['#bfae94', '#3b3227'];

const LOOKS: Record<string, Look> = {
  liubei: { bg: SHU, skin: '#f2cfa6', hair: '#1d1712', beard: 'thin', hat: 'crown', hatColor: '#c9a13b', hatAccent: '#7a1f1f', brows: 'soft', armor: '#e8dcc0', armorAccent: '#2f6a3a', extra: 'none' },
  guanyu: { bg: SHU, skin: '#b5412f', hair: '#120d0a', beard: 'long', hat: 'hood', hatColor: '#2f7a3d', hatAccent: '#d9b44a', brows: 'fierce', armor: '#2f7a3d', armorAccent: '#d9b44a', extra: 'none' },
  zhangfei: { bg: SHU, skin: '#6b4a37', hair: '#0d0a08', beard: 'spiky', hat: 'band', hatColor: '#1b1b1b', hatAccent: '#b83a2c', brows: 'fierce', armor: '#3a3a3a', armorAccent: '#8a6a2e', extra: 'none' },
  zhugeliang: { bg: SHU, skin: '#f4d8b6', hair: '#1d1712', beard: 'thin', hat: 'scholar', hatColor: '#2b3a4a', hatAccent: '#e9e2cf', brows: 'calm', armor: '#efe8d6', armorAccent: '#3b5b7a', extra: 'fan' },
  zhaoyun: { bg: SHU, skin: '#f3d2ae', hair: '#1d1712', beard: 'none', hat: 'helmet', hatColor: '#c9ced6', hatAccent: '#b83a2c', brows: 'calm', armor: '#c9ced6', armorAccent: '#2f6a3a', extra: 'none' },
  zhugelianggod: { bg: SHU, skin: '#f4d8b6', hair: '#eef2f7', beard: 'thin', hat: 'scholar', hatColor: '#dfe9f5', hatAccent: '#7fb8e6', brows: 'calm', armor: '#eef4fb', armorAccent: '#8cc0ea', extra: 'fan' },
  zhaoyungod: { bg: SHU, skin: '#f3d2ae', hair: '#eef2f7', beard: 'none', hat: 'band', hatColor: '#dfe9f5', hatAccent: '#7fb8e6', brows: 'fierce', armor: '#e6eef7', armorAccent: '#8cc0ea', extra: 'none' },
  caocao: { bg: WEI, skin: '#ecc79c', hair: '#15110d', beard: 'goatee', hat: 'official', hatColor: '#141414', hatAccent: '#c9a13b', brows: 'fierce', armor: '#2a3f6b', armorAccent: '#c9a13b', extra: 'none' },
  sunquan: { bg: WU, skin: '#efc9a0', hair: '#3a1f3f', beard: 'full', beardColor: '#6b2e78', hat: 'wuCrown', hatColor: '#d9b44a', hatAccent: '#a3322a', brows: 'calm', armor: '#a3322a', armorAccent: '#d9b44a', extra: 'none' },
  lubu: { bg: QUN, skin: '#e9c296', hair: '#120d0a', beard: 'none', hat: 'feathers', hatColor: '#d9b44a', hatAccent: '#b83a2c', brows: 'fierce', armor: '#5a2a24', armorAccent: '#d9b44a', extra: 'none' },
  simayi: { bg: WEI, skin: '#e8c49c', hair: '#15110d', beard: 'thin', hat: 'official', hatColor: '#1c2238', hatAccent: '#8d97b5', brows: 'calm', armor: '#33405e', armorAccent: '#a9b4cf', extra: 'none' },
  xiahoudun: { bg: WEI, skin: '#d9ac82', hair: '#0f0c09', beard: 'full', hat: 'helmet', hatColor: '#4a5878', hatAccent: '#b83a2c', brows: 'fierce', armor: '#3b4a6b', armorAccent: '#c9a13b', extra: 'none' },
  zhangliao: { bg: WEI, skin: '#e3b88d', hair: '#120e0b', beard: 'goatee', hat: 'helmet', hatColor: '#8d97b5', hatAccent: '#2a3f6b', brows: 'fierce', armor: '#2a3f6b', armorAccent: '#d9dee8', extra: 'none' },
  guojia: { bg: WEI, skin: '#f4dabd', hair: '#1a1410', beard: 'none', hat: 'scholar', hatColor: '#2a3f6b', hatAccent: '#e9e2cf', brows: 'soft', armor: '#e6e0d0', armorAccent: '#2a3f6b', extra: 'fan' },
  zhouyu: { bg: WU, skin: '#f3d3b0', hair: '#140f0b', beard: 'none', hat: 'band', hatColor: '#a3322a', hatAccent: '#d9b44a', brows: 'calm', armor: '#b8402f', armorAccent: '#f0dca8', extra: 'none' },
  sunshangxiang: { bg: WU, skin: '#f6d6bb', hair: '#1a0f0c', beard: 'none', hat: 'bun', hatColor: '#c73a2c', hatAccent: '#d9b44a', brows: 'soft', armor: '#c94a38', armorAccent: '#f2d27a', extra: 'earrings', lips: '#b42a3c' },
  ganning: { bg: WU, skin: '#c99366', hair: '#0e0b08', beard: 'spiky', hat: 'feathers', hatColor: '#d9b44a', hatAccent: '#a3322a', brows: 'fierce', armor: '#6b2a20', armorAccent: '#d9b44a', extra: 'none' },
  luxun: { bg: WU, skin: '#f5dbbe', hair: '#17110d', beard: 'none', hat: 'scholar', hatColor: '#7a2a24', hatAccent: '#f0dca8', brows: 'calm', armor: '#efe3c8', armorAccent: '#a3322a', extra: 'none' },
  dongzhuo: { bg: QUN, skin: '#d5a47c', hair: '#120d0a', beard: 'full', hat: 'official', hatColor: '#2b1f17', hatAccent: '#d9b44a', brows: 'fierce', armor: '#4a2f22', armorAccent: '#d9b44a', extra: 'none' },
  yuanshao: { bg: QUN, skin: '#ecc8a0', hair: '#15100c', beard: 'goatee', hat: 'crown', hatColor: '#d9b44a', hatAccent: '#3b3227', brows: 'calm', armor: '#8a6a3e', armorAccent: '#f0dca8', extra: 'none' },
  huatuo: { bg: QUN, skin: '#ecd0ad', hair: '#d8d4cc', beard: 'long', beardColor: '#e4e0d8', hat: 'scholar', hatColor: '#5a6a4a', hatAccent: '#e9e2cf', brows: 'soft', armor: '#7a8a5e', armorAccent: '#e9e2cf', extra: 'none' },
  // expansion 1 (drawn stand-ins until the painted portraits arrive)
  xuchu: { bg: WEI, skin: '#d9a77c', hair: '#0f0c09', beard: 'full', hat: 'band', hatColor: '#2a3f6b', hatAccent: '#c9a13b', brows: 'fierce', armor: '#c08a62', armorAccent: '#2a3f6b', extra: 'none' },
  dianwei: { bg: WEI, skin: '#8a5a3c', hair: '#0d0a08', beard: 'spiky', hat: 'helmet', hatColor: '#3b4a6b', hatAccent: '#8d97b5', brows: 'fierce', armor: '#2a3f6b', armorAccent: '#8d97b5', extra: 'none' },
  xiahouyuan: { bg: WEI, skin: '#e3b88d', hair: '#120e0b', beard: 'thin', hat: 'helmet', hatColor: '#a9b4cf', hatAccent: '#2a3f6b', brows: 'calm', armor: '#4a5878', armorAccent: '#d9dee8', extra: 'none' },
  xunyu: { bg: WEI, skin: '#f2d4b2', hair: '#1a1410', beard: 'thin', hat: 'official', hatColor: '#1c2238', hatAccent: '#e9e2cf', brows: 'soft', armor: '#e6e0d0', armorAccent: '#33405e', extra: 'none' },
  machao: { bg: SHU, skin: '#f0cfa8', hair: '#140f0b', beard: 'none', hat: 'feathers', hatColor: '#d9dee8', hatAccent: '#2f6a3a', brows: 'fierce', armor: '#d9dee8', armorAccent: '#2f6a3a', extra: 'none' },
  huangzhong: { bg: SHU, skin: '#e4c09a', hair: '#e8e4dc', beard: 'long', beardColor: '#f0ece4', hat: 'helmet', hatColor: '#c9a13b', hatAccent: '#2f6a3a', brows: 'fierce', armor: '#2f6a3a', armorAccent: '#c9a13b', extra: 'none' },
  weiyan: { bg: SHU, skin: '#a8563f', hair: '#0d0a08', beard: 'spiky', hat: 'band', hatColor: '#24401f', hatAccent: '#b83a2c', brows: 'fierce', armor: '#24401f', armorAccent: '#8a6a2e', extra: 'none' },
  zhurong: { bg: SHU, skin: '#c98d5e', hair: '#1a0f0c', beard: 'none', hat: 'bun', hatColor: '#c9a13b', hatAccent: '#b83a2c', brows: 'fierce', armor: '#8a5a2e', armorAccent: '#2f6a3a', extra: 'earrings', lips: '#a8322a' },
  lvmeng: { bg: WU, skin: '#ecc59c', hair: '#140f0b', beard: 'goatee', hat: 'hood', hatColor: '#efe8d6', hatAccent: '#a3322a', brows: 'calm', armor: '#a3322a', armorAccent: '#efe8d6', extra: 'none' },
  huanggai: { bg: WU, skin: '#d9ac82', hair: '#d8d4cc', beard: 'full', beardColor: '#e4e0d8', hat: 'band', hatColor: '#a3322a', hatAccent: '#d9b44a', brows: 'fierce', armor: '#6b2a20', armorAccent: '#d9b44a', extra: 'none' },
  daqiao: { bg: WU, skin: '#f8dcc4', hair: '#15100c', beard: 'none', hat: 'bun', hatColor: '#d9b44a', hatAccent: '#c73a2c', brows: 'soft', armor: '#e8a08e', armorAccent: '#f5e6c8', extra: 'earrings', lips: '#c2354f' },
  zhoutai: { bg: WU, skin: '#c99366', hair: '#0e0b08', beard: 'none', hat: 'band', hatColor: '#6b2a20', hatAccent: '#d9b44a', brows: 'fierce', armor: '#8a3a2a', armorAccent: '#d9b44a', extra: 'none' },
  huaxiong: { bg: QUN, skin: '#c99a72', hair: '#0e0b08', beard: 'full', hat: 'helmet', hatColor: '#4a3a2c', hatAccent: '#8a6a3e', brows: 'fierce', armor: '#3b3227', armorAccent: '#a3322a', extra: 'none' },
  zhangjiao: { bg: QUN, skin: '#e4c8a6', hair: '#9a948a', beard: 'long', beardColor: '#b4aea4', hat: 'band', hatColor: '#d9b44a', hatAccent: '#8a6a2e', brows: 'fierce', armor: '#c9a13b', armorAccent: '#5a4a2e', extra: 'none' },
  yanliang: { bg: QUN, skin: '#b5412f', hair: '#120d0a', beard: 'spiky', hat: 'helmet', hatColor: '#5a4a3a', hatAccent: '#d9b44a', brows: 'fierce', armor: '#4a2f22', armorAccent: '#d9b44a', extra: 'none' },
  zuoci: { bg: QUN, skin: '#ecd0ad', hair: '#d8d4cc', beard: 'long', beardColor: '#e4e0d8', hat: 'scholar', hatColor: '#4a3a5a', hatAccent: '#e9e2cf', brows: 'calm', armor: '#6a5a7a', armorAccent: '#e9e2cf', extra: 'fan' },
  // expansion 2
  zhenji: { bg: WEI, skin: '#f8dcc4', hair: '#15100c', beard: 'none', hat: 'bun', hatColor: '#a9b4cf', hatAccent: '#e9e2cf', brows: 'soft', armor: '#8db0d8', armorAccent: '#eef2f8', extra: 'earrings', lips: '#b8455a' },
  xuhuang: { bg: WEI, skin: '#dcb088', hair: '#120e0b', beard: 'full', hat: 'helmet', hatColor: '#3b4a6b', hatAccent: '#c9a13b', brows: 'fierce', armor: '#33405e', armorAccent: '#c9a13b', extra: 'none' },
  dengai: { bg: WEI, skin: '#d9ac82', hair: '#15110d', beard: 'goatee', hat: 'hood', hatColor: '#4a5878', hatAccent: '#8d97b5', brows: 'calm', armor: '#5a6a4a', armorAccent: '#a9b4cf', extra: 'none' },
  caopi: { bg: WEI, skin: '#ecc79c', hair: '#15110d', beard: 'thin', hat: 'crown', hatColor: '#c9a13b', hatAccent: '#1c2238', brows: 'calm', armor: '#1c2238', armorAccent: '#c9a13b', extra: 'none' },
  ladygan: { bg: SHU, skin: '#fae6d6', hair: '#15100c', beard: 'none', hat: 'bun', hatColor: '#e9e2cf', hatAccent: '#2f7a3d', brows: 'soft', armor: '#f0ece4', armorAccent: '#7fb36f', extra: 'earrings', lips: '#c2556a' },
  wangping: { bg: SHU, skin: '#d9ac82', hair: '#0f0c09', beard: 'thin', hat: 'helmet', hatColor: '#3a4a2e', hatAccent: '#c9a13b', brows: 'calm', armor: '#3a4a2e', armorAccent: '#c9a13b', extra: 'none' },
  zhugezhan: { bg: SHU, skin: '#f4d8b6', hair: '#1d1712', beard: 'none', hat: 'scholar', hatColor: '#2b3a4a', hatAccent: '#e9e2cf', brows: 'fierce', armor: '#c9ced6', armorAccent: '#2f6a3a', extra: 'none' },
  liushan: { bg: SHU, skin: '#f6dcc0', hair: '#1d1712', beard: 'none', hat: 'crown', hatColor: '#d9b44a', hatAccent: '#2f7a3d', brows: 'soft', armor: '#d9b44a', armorAccent: '#2f6a3a', extra: 'none' },
  lusu: { bg: WU, skin: '#f0cfa8', hair: '#17110d', beard: 'thin', hat: 'official', hatColor: '#5a1f1a', hatAccent: '#f0dca8', brows: 'soft', armor: '#efe3c8', armorAccent: '#a3322a', extra: 'none' },
  sunjian: { bg: WU, skin: '#e3b88d', hair: '#140f0b', beard: 'full', hat: 'band', hatColor: '#c73a2c', hatAccent: '#d9b44a', brows: 'fierce', armor: '#8a3a2a', armorAccent: '#d9b44a', extra: 'none' },
  taishici: { bg: WU, skin: '#e3b88d', hair: '#0e0b08', beard: 'goatee', hat: 'helmet', hatColor: '#a3322a', hatAccent: '#d9b44a', brows: 'fierce', armor: '#5a2a24', armorAccent: '#f0dca8', extra: 'none' },
  sunce: { bg: WU, skin: '#f0cfa8', hair: '#140f0b', beard: 'none', hat: 'wuCrown', hatColor: '#d9b44a', hatAccent: '#c73a2c', brows: 'fierce', armor: '#c94a38', armorAccent: '#d9b44a', extra: 'none' },
  gongsunzan: { bg: QUN, skin: '#ecc8a0', hair: '#15100c', beard: 'thin', hat: 'helmet', hatColor: '#eef0f2', hatAccent: '#8a6a3e', brows: 'calm', armor: '#e6e6e0', armorAccent: '#8a6a3e', extra: 'none' },
  pangde: { bg: QUN, skin: '#b88a62', hair: '#0e0b08', beard: 'full', hat: 'helmet', hatColor: '#2b1f17', hatAccent: '#d9dee8', brows: 'fierce', armor: '#2b1f17', armorAccent: '#d9dee8', extra: 'none' },
  caiwenji: { bg: QUN, skin: '#f8dcc4', hair: '#15100c', beard: 'none', hat: 'bun', hatColor: '#8a6a3e', hatAccent: '#e9e2cf', brows: 'soft', armor: '#cbb9a0', armorAccent: '#5a4a3a', extra: 'earrings', lips: '#b8455a' },
  yuanshu: { bg: QUN, skin: '#e9c296', hair: '#15100c', beard: 'goatee', hat: 'crown', hatColor: '#d9b44a', hatAccent: '#7a2a8a', brows: 'calm', armor: '#d9b44a', armorAccent: '#6a2a7a', extra: 'none' },
  // expansion 3
  yuejin: { bg: WEI, skin: '#dcb088', hair: '#120e0b', beard: 'goatee', hat: 'helmet', hatColor: '#4a5878', hatAccent: '#b83a2c', brows: 'fierce', armor: '#3b4a6b', armorAccent: '#d9dee8', extra: 'none' },
  caoren: { bg: WEI, skin: '#d9ac82', hair: '#15110d', beard: 'full', hat: 'helmet', hatColor: '#2a3f6b', hatAccent: '#c9a13b', brows: 'calm', armor: '#2a3f6b', armorAccent: '#c9a13b', extra: 'none' },
  zhanghe: { bg: WEI, skin: '#ecc79c', hair: '#120e0b', beard: 'thin', hat: 'feathers', hatColor: '#8d97b5', hatAccent: '#2a3f6b', brows: 'calm', armor: '#4a5878', armorAccent: '#a9b4cf', extra: 'none' },
  wangji: { bg: WEI, skin: '#f0cfa8', hair: '#1a1410', beard: 'thin', hat: 'official', hatColor: '#2a3f6b', hatAccent: '#e9e2cf', brows: 'soft', armor: '#e6e0d0', armorAccent: '#2a3f6b', extra: 'fan' },
  kuai: { bg: WEI, skin: '#ecc79c', hair: '#3a3530', beard: 'goatee', beardColor: '#5a5048', hat: 'scholar', hatColor: '#1c2238', hatAccent: '#a9b4cf', brows: 'calm', armor: '#d9dee8', armorAccent: '#33405e', extra: 'none' },
  haozhao: { bg: WEI, skin: '#d9ac82', hair: '#0f0c09', beard: 'spiky', hat: 'helmet', hatColor: '#33405e', hatAccent: '#8d97b5', brows: 'fierce', armor: '#5a6a7a', armorAccent: '#d9dee8', extra: 'none' },
  guanqiujian: { bg: WEI, skin: '#e3b88d', hair: '#120e0b', beard: 'full', hat: 'band', hatColor: '#2a3f6b', hatAccent: '#d9dee8', brows: 'fierce', armor: '#4a5878', armorAccent: '#c9a13b', extra: 'none' },
  huangyueying: { bg: SHU, skin: '#e9c296', hair: '#3a2416', beard: 'none', hat: 'bun', hatColor: '#8a6a3e', hatAccent: '#2f7a3d', brows: 'calm', armor: '#5a6a4a', armorAccent: '#c9a13b', extra: 'fan', lips: '#a8455a' },
  menghuo: { bg: SHU, skin: '#9a6a46', hair: '#0d0a08', beard: 'spiky', hat: 'feathers', hatColor: '#b83a2c', hatAccent: '#d9b44a', brows: 'fierce', armor: '#7a4a2e', armorAccent: '#d9b44a', extra: 'earrings' },
  pangtong: { bg: SHU, skin: '#c99a72', hair: '#1d1712', beard: 'spiky', hat: 'scholar', hatColor: '#3a4a2e', hatAccent: '#c9a13b', brows: 'fierce', armor: '#6a5a3e', armorAccent: '#2f6a3a', extra: 'none' },
  jiangwei: { bg: SHU, skin: '#f0cfa8', hair: '#140f0b', beard: 'thin', hat: 'helmet', hatColor: '#c9ced6', hatAccent: '#2f7a3d', brows: 'fierce', armor: '#2f6a3a', armorAccent: '#c9ced6', extra: 'none' },
  yanyan: { bg: SHU, skin: '#e4c09a', hair: '#d8d4cc', beard: 'full', beardColor: '#e4e0d8', hat: 'helmet', hatColor: '#3a4a2e', hatAccent: '#b83a2c', brows: 'fierce', armor: '#3a4a2e', armorAccent: '#c9a13b', extra: 'none' },
  chendao: { bg: SHU, skin: '#ecc59c', hair: '#140f0b', beard: 'goatee', hat: 'helmet', hatColor: '#eef0f2', hatAccent: '#2f6a3a', brows: 'calm', armor: '#e6e6e0', armorAccent: '#2f6a3a', extra: 'none' },
  xiaoqiao: { bg: WU, skin: '#fae2cc', hair: '#15100c', beard: 'none', hat: 'bun', hatColor: '#f0dca8', hatAccent: '#e07e6e', brows: 'soft', armor: '#f2b8a8', armorAccent: '#f5e6c8', extra: 'earrings', lips: '#c2354f' },
  zhangzhao: { bg: WU, skin: '#ecd0ad', hair: '#d8d4cc', beard: 'long', beardColor: '#e4e0d8', hat: 'official', hatColor: '#5a1f1a', hatAccent: '#f0dca8', brows: 'calm', armor: '#efe3c8', armorAccent: '#a3322a', extra: 'none' },
  dingfeng: { bg: WU, skin: '#d9ac82', hair: '#d8d4cc', beard: 'full', beardColor: '#e4e0d8', hat: 'band', hatColor: '#a3322a', hatAccent: '#eef0f2', brows: 'fierce', armor: '#6b2a20', armorAccent: '#eef0f2', extra: 'none' },
  luji: { bg: WU, skin: '#f5dbbe', hair: '#17110d', beard: 'none', hat: 'scholar', hatColor: '#a3322a', hatAccent: '#f0dca8', brows: 'soft', armor: '#f0dca8', armorAccent: '#c94a38', extra: 'none' },
  sunliang: { bg: WU, skin: '#f6dcc0', hair: '#140f0b', beard: 'none', hat: 'wuCrown', hatColor: '#d9b44a', hatAccent: '#a3322a', brows: 'calm', armor: '#c94a38', armorAccent: '#d9b44a', extra: 'none' },
  zhoufei: { bg: WU, skin: '#f8dcc4', hair: '#15100c', beard: 'none', hat: 'bun', hatColor: '#a3322a', hatAccent: '#d9b44a', brows: 'soft', armor: '#e07e6e', armorAccent: '#f5e6c8', extra: 'earrings', lips: '#b42a3c' },
  lukang: { bg: WU, skin: '#f0cfa8', hair: '#140f0b', beard: 'thin', hat: 'helmet', hatColor: '#a3322a', hatAccent: '#f0dca8', brows: 'calm', armor: '#8a3a2a', armorAccent: '#f0dca8', extra: 'none' },
  panfeng: { bg: WU, skin: '#b88a62', hair: '#0e0b08', beard: 'spiky', hat: 'band', hatColor: '#5a2a24', hatAccent: '#d9b44a', brows: 'fierce', armor: '#5a2a24', armorAccent: '#d9b44a', extra: 'none' },
  jiaxu: { bg: QUN, skin: '#e4c8a6', hair: '#3a3530', beard: 'thin', beardColor: '#5a5048', hat: 'official', hatColor: '#2b1f17', hatAccent: '#8a6a3e', brows: 'calm', armor: '#4a3a2c', armorAccent: '#8a6a3e', extra: 'fan' },
  kongrong: { bg: QUN, skin: '#ecd0ad', hair: '#1a1410', beard: 'long', hat: 'scholar', hatColor: '#5a4a3a', hatAccent: '#e9e2cf', brows: 'soft', armor: '#e9e2cf', armorAccent: '#8a6a3e', extra: 'none' },
  ladyzou: { bg: QUN, skin: '#fae6d6', hair: '#15100c', beard: 'none', hat: 'bun', hatColor: '#7a2a5a', hatAccent: '#d9b44a', brows: 'soft', armor: '#b85a8a', armorAccent: '#f5e6c8', extra: 'earrings', lips: '#c2354f' },
  mateng: { bg: QUN, skin: '#d9ac82', hair: '#d8d4cc', beard: 'full', beardColor: '#e4e0d8', hat: 'helmet', hatColor: '#8a6a3e', hatAccent: '#eef0f2', brows: 'fierce', armor: '#8a6a3e', armorAccent: '#eef0f2', extra: 'none' },
  jiling: { bg: QUN, skin: '#c99a72', hair: '#0e0b08', beard: 'full', hat: 'helmet', hatColor: '#4a3a2c', hatAccent: '#c9a13b', brows: 'fierce', armor: '#3b3227', armorAccent: '#c9a13b', extra: 'none' },
  tianfeng: { bg: QUN, skin: '#e9c296', hair: '#1a1410', beard: 'goatee', hat: 'scholar', hatColor: '#3b3227', hatAccent: '#e9e2cf', brows: 'fierce', armor: '#cbb9a0', armorAccent: '#3b3227', extra: 'none' },
  yuji: { bg: QUN, skin: '#ecd0ad', hair: '#d8d4cc', beard: 'long', beardColor: '#eceae4', hat: 'band', hatColor: '#e9e2cf', hatAccent: '#6a5a7a', brows: 'calm', armor: '#e9e2cf', armorAccent: '#6a5a7a', extra: 'none' },
  xuyou: { bg: QUN, skin: '#e3b88d', hair: '#15100c', beard: 'thin', hat: 'official', hatColor: '#4a3a2c', hatAccent: '#d9b44a', brows: 'fierce', armor: '#8a6a3e', armorAccent: '#f0dca8', extra: 'none' },
  luzhi: { bg: QUN, skin: '#ecd0ad', hair: '#9a948a', beard: 'long', beardColor: '#b4aea4', hat: 'official', hatColor: '#3b3227', hatAccent: '#e9e2cf', brows: 'calm', armor: '#5a4a3a', armorAccent: '#e9e2cf', extra: 'none' },
  zhangxiu: { bg: QUN, skin: '#dcb088', hair: '#0e0b08', beard: 'goatee', hat: 'helmet', hatColor: '#5a4a3a', hatAccent: '#b83a2c', brows: 'fierce', armor: '#4a2f22', armorAccent: '#d9b44a', extra: 'none' },
  diaochan: { bg: QUN, skin: '#f8dcc4', hair: '#15100c', beard: 'none', hat: 'bun', hatColor: '#d9b44a', hatAccent: '#d0457a', brows: 'soft', armor: '#e7a7bd', armorAccent: '#f5e6c8', extra: 'earrings', lips: '#c2354f' },
};

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amt)));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function armor(l: Look): string {
  return `
    <path d="M18 240 C24 196 54 176 100 172 C146 176 176 196 182 240 Z" fill="${l.armor}" stroke="${shade(l.armor, -50)}" stroke-width="2"/>
    <path d="M72 178 L100 212 L128 178" fill="none" stroke="${l.armorAccent}" stroke-width="5"/>
    <path d="M30 214 Q100 196 170 214" fill="none" stroke="${shade(l.armor, -35)}" stroke-width="2" opacity=".7"/>
    <circle cx="44" cy="200" r="9" fill="${l.armorAccent}" stroke="${shade(l.armorAccent, -50)}" stroke-width="1.5"/>
    <circle cx="156" cy="200" r="9" fill="${l.armorAccent}" stroke="${shade(l.armorAccent, -50)}" stroke-width="1.5"/>`;
}

function face(l: Look): string {
  const dark = shade(l.skin, -40);
  return `
    <rect x="86" y="146" width="28" height="32" fill="${shade(l.skin, -18)}"/>
    <ellipse cx="62" cy="114" rx="7" ry="11" fill="${l.skin}" stroke="${dark}" stroke-width="1.5"/>
    <ellipse cx="138" cy="114" rx="7" ry="11" fill="${l.skin}" stroke="${dark}" stroke-width="1.5"/>
    <path d="M64 100 C64 64 136 64 136 100 L134 124 C130 150 114 162 100 162 C86 162 70 150 66 124 Z" fill="${l.skin}" stroke="${dark}" stroke-width="2"/>
    <ellipse cx="78" cy="130" rx="7" ry="4" fill="#e0675a" opacity=".18"/>
    <ellipse cx="122" cy="130" rx="7" ry="4" fill="#e0675a" opacity=".18"/>
    <path d="M100 112 L96 132 Q100 135 104 132" fill="none" stroke="${dark}" stroke-width="2" stroke-linecap="round"/>`;
}

function eyes(l: Look): string {
  const fierce = l.brows === 'fierce';
  const soft = l.brows === 'soft';
  const browL = fierce ? 'M70 98 L94 106' : soft ? 'M72 102 Q82 96 93 101' : 'M71 101 Q82 97 94 102';
  const browR = fierce ? 'M130 98 L106 106' : soft ? 'M128 102 Q118 96 107 101' : 'M129 101 Q118 97 106 102';
  const bw = l.brows === 'soft' ? 2.5 : 5;
  const eye = (cx: number, dir: number) => `
    <path d="M${cx - 10} 113 Q${cx} ${fierce ? 105 : 107} ${cx + 10} 113 Q${cx} ${soft ? 118 : 116} ${cx - 10} 113 Z" fill="#fff" stroke="#1a120c" stroke-width="1.6"/>
    <circle cx="${cx + dir}" cy="112.5" r="3.4" fill="#1a120c"/>`;
  const lashes = soft
    ? `<path d="M71 111 l-4 -3 M129 111 l4 -3" stroke="#1a120c" stroke-width="1.5"/>`
    : '';
  return `
    <path d="${browL}" stroke="${l.hair}" stroke-width="${bw}" stroke-linecap="round" fill="none"/>
    <path d="${browR}" stroke="${l.hair}" stroke-width="${bw}" stroke-linecap="round" fill="none"/>
    ${eye(82, 1)}${eye(118, -1)}${lashes}`;
}

function mouth(l: Look): string {
  if (l.lips) return `<path d="M93 145 Q100 150 107 145 Q100 147 93 145 Z" fill="${l.lips}" stroke="${l.lips}" stroke-width="2"/>`;
  if (l.brows === 'fierce') return `<path d="M91 146 Q100 142 109 146" stroke="#4a2418" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  return `<path d="M92 144 Q100 149 108 144" stroke="#6a3020" stroke-width="2" fill="none" stroke-linecap="round"/>`;
}

function beard(l: Look): string {
  const c = l.beardColor ?? l.hair;
  switch (l.beard) {
    case 'long':
      return `
        <path d="M78 138 Q100 132 122 138 Q120 152 112 158 L108 224 Q100 238 92 224 L88 158 Q80 152 78 138 Z" fill="${c}"/>
        <path d="M100 166 L100 226 M94 170 L92 220 M106 170 L108 220" stroke="${shade(c, 40)}" stroke-width="1" opacity=".6"/>
        <path d="M84 140 Q100 134 116 140 Q110 144 100 142 Q90 144 84 140 Z" fill="${c}"/>`;
    case 'spiky':
      return `
        <path d="M66 122 L70 150 L62 156 L76 162 L72 174 L88 170 L92 182 L100 172 L108 182 L112 170 L128 174 L124 162 L138 156 L130 150 L134 122 Q126 150 100 152 Q74 150 66 122 Z" fill="${c}"/>
        <path d="M84 140 Q100 134 116 140 L114 146 Q100 142 86 146 Z" fill="${c}"/>`;
    case 'goatee':
      return `
        <path d="M84 140 Q100 134 116 140 Q112 143 100 141 Q88 143 84 140 Z" fill="${c}"/>
        <path d="M84 140 Q80 146 82 152 M116 140 Q120 146 118 152" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M94 154 Q100 152 106 154 L102 176 Q100 180 98 176 Z" fill="${c}"/>`;
    case 'full':
      return `
        <path d="M68 126 Q72 160 100 172 Q128 160 132 126 Q126 152 100 154 Q74 152 68 126 Z" fill="${c}"/>
        <path d="M84 140 Q100 134 116 140 Q110 144 100 142 Q90 144 84 140 Z" fill="${c}"/>`;
    case 'thin':
      return `
        <path d="M86 140 Q93 137 99 140 M101 140 Q107 137 114 140" stroke="${c}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <path d="M97 153 Q100 152 103 153 L101 168 Q100 170 99 168 Z" fill="${c}"/>`;
    default:
      return '';
  }
}

function hairBack(l: Look): string {
  if (l.hat === 'bun') {
    return `<path d="M58 110 C50 60 150 60 142 110 L148 170 Q140 176 132 168 L134 118 L66 118 L68 168 Q60 176 52 170 Z" fill="${l.hair}"/>`;
  }
  return `<path d="M62 112 C58 70 142 70 138 112 L136 122 L64 122 Z" fill="${l.hair}"/>`;
}

function hat(l: Look): string {
  const c = l.hatColor;
  const a = l.hatAccent;
  const d = shade(c, -50);
  switch (l.hat) {
    case 'crown':
      return `
        <path d="M66 86 Q100 70 134 86 L130 98 Q100 88 70 98 Z" fill="${l.hair}"/>
        <rect x="82" y="50" width="36" height="32" rx="4" fill="${c}" stroke="${d}" stroke-width="2"/>
        <rect x="70" y="44" width="60" height="8" rx="2" fill="${a}" stroke="${d}" stroke-width="1.5"/>
        <path d="M74 52 L70 66 M126 52 L130 66" stroke="${c}" stroke-width="2"/>
        <circle cx="70" cy="68" r="3" fill="${a}"/><circle cx="130" cy="68" r="3" fill="${a}"/>
        <circle cx="100" cy="66" r="5" fill="${a}" stroke="${d}"/>`;
    case 'hood':
      return `
        <path d="M58 116 C50 54 150 54 142 116 L136 100 C134 74 66 74 64 100 Z" fill="${c}" stroke="${d}" stroke-width="2"/>
        <path d="M64 96 Q100 80 136 96" stroke="${a}" stroke-width="3" fill="none"/>
        <circle cx="100" cy="84" r="5" fill="${a}"/>
        <path d="M142 112 Q156 150 146 176" stroke="${c}" stroke-width="8" fill="none" stroke-linecap="round"/>`;
    case 'band':
      return `
        <path d="M62 104 C56 60 144 60 138 104 L134 94 Q100 82 66 94 Z" fill="${l.hair}"/>
        <path d="M66 70 L60 56 L74 64 L78 50 L88 62 L96 48 L104 60 L114 48 L118 62 L128 52 L128 66 L140 60 L134 74 Q100 60 66 74 Z" fill="${l.hair}"/>
        <path d="M64 92 Q100 80 136 92 L136 100 Q100 88 64 100 Z" fill="${a}" stroke="${shade(a, -50)}" stroke-width="1.5"/>
        <path d="M136 96 Q150 104 154 120 M136 98 Q146 112 144 128" stroke="${a}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    case 'scholar':
      return `
        <path d="M66 92 Q100 78 134 92 L132 100 Q100 90 68 100 Z" fill="${l.hair}"/>
        <path d="M70 92 L76 48 Q100 40 124 48 L130 92 Q100 82 70 92 Z" fill="${c}" stroke="${d}" stroke-width="2"/>
        <path d="M78 58 L122 58 M76 70 L124 70 M74 82 L126 82" stroke="${shade(c, 30)}" stroke-width="2"/>
        <path d="M128 60 Q148 74 150 104 M72 60 Q52 74 50 104" stroke="${a}" stroke-width="3" fill="none"/>`;
    case 'helmet':
      return `
        <path d="M58 108 C52 52 148 52 142 108 L136 104 C136 80 64 80 64 104 Z" fill="${c}" stroke="${d}" stroke-width="2"/>
        <path d="M64 100 Q100 86 136 100 L136 106 Q100 94 64 106 Z" fill="${shade(c, -25)}"/>
        <path d="M100 58 L100 98" stroke="${d}" stroke-width="2"/>
        <path d="M96 58 Q100 20 116 22 Q104 34 104 58 Z" fill="${a}"/>
        <path d="M58 106 L54 136 L66 128 Z M142 106 L146 136 L134 128 Z" fill="${c}" stroke="${d}" stroke-width="1.5"/>`;
    case 'official':
      return `
        <path d="M64 96 Q100 82 136 96 L134 104 Q100 92 66 104 Z" fill="${l.hair}"/>
        <path d="M70 94 L74 54 Q100 46 126 54 L130 94 Q100 84 70 94 Z" fill="${c}" stroke="#000" stroke-width="2"/>
        <rect x="40" y="64" width="38" height="8" rx="4" fill="${c}"/>
        <rect x="122" y="64" width="38" height="8" rx="4" fill="${c}"/>
        <rect x="92" y="70" width="16" height="10" rx="2" fill="${a}"/>`;
    case 'wuCrown':
      return `
        <path d="M64 96 Q100 80 136 96 L134 104 Q100 92 66 104 Z" fill="${l.hair}"/>
        <path d="M68 92 L66 56 L80 70 L90 46 L100 66 L110 46 L120 70 L134 56 L132 92 Q100 82 68 92 Z" fill="${c}" stroke="${d}" stroke-width="2"/>
        <circle cx="100" cy="80" r="6" fill="${a}" stroke="${d}"/>
        <circle cx="80" cy="82" r="3" fill="${a}"/><circle cx="120" cy="82" r="3" fill="${a}"/>`;
    case 'feathers':
      return `
        <path d="M84 62 C60 10 30 -6 6 6 C34 4 58 24 76 70 Z" fill="${a}" stroke="${shade(a, -50)}" stroke-width="1.5"/>
        <path d="M116 62 C140 10 170 -6 194 6 C166 4 142 24 124 70 Z" fill="${a}" stroke="${shade(a, -50)}" stroke-width="1.5"/>
        <path d="M60 20 l6 6 M40 10 l5 7 M140 20 l-6 6 M160 10 l-5 7" stroke="#fff3" stroke-width="2"/>
        <path d="M64 100 Q100 84 136 100 L134 106 Q100 94 66 106 Z" fill="${l.hair}"/>
        <path d="M66 98 L70 62 Q100 50 130 62 L134 98 Q100 86 66 98 Z" fill="${c}" stroke="${d}" stroke-width="2"/>
        <path d="M82 66 L100 56 L118 66 L100 84 Z" fill="${l.armor}" stroke="${d}"/>
        <circle cx="100" cy="70" r="5" fill="${a}"/>`;
    case 'bun':
      return `
        <ellipse cx="100" cy="58" rx="26" ry="20" fill="${l.hair}"/>
        <path d="M64 108 C60 66 140 66 136 108 Q120 84 100 86 Q80 84 64 108 Z" fill="${l.hair}"/>
        <path d="M70 46 L132 36" stroke="${c}" stroke-width="3" stroke-linecap="round"/>
        <circle cx="134" cy="35" r="5" fill="${a}"/>
        <path d="M134 40 L138 58 M138 40 L144 54" stroke="${c}" stroke-width="1.5"/>
        <circle cx="138" cy="60" r="2.5" fill="${a}"/><circle cx="144" cy="56" r="2.5" fill="${a}"/>
        <path d="M76 58 Q70 44 82 38" stroke="${a}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  }
}

function extra(l: Look): string {
  if (l.extra === 'fan') {
    // feather fan held in front of the right shoulder
    const feathers = Array.from({ length: 7 }, (_, i) => {
      const ang = -60 + i * 20;
      return `<path d="M0 0 Q-7 -30 0 -54 Q7 -30 0 0 Z" fill="#faf7ef" stroke="#b8b0a0" stroke-width="1" transform="rotate(${ang})"/>`;
    }).join('');
    return `
      <g transform="translate(150 206)">
        <rect x="-3" y="0" width="6" height="34" fill="#8a5a2e"/>
        ${feathers}
        <circle r="6" fill="${l.armorAccent}"/>
      </g>`;
  }
  if (l.extra === 'earrings') {
    return `
      <path d="M62 124 L62 134 M138 124 L138 134" stroke="${l.hatColor}" stroke-width="1.5"/>
      <circle cx="62" cy="137" r="3.5" fill="${l.hatAccent}"/><circle cx="138" cy="137" r="3.5" fill="${l.hatAccent}"/>`;
  }
  return '';
}

let counter = 0;

/** Original game art made for this project (public/art). */
const ART_KEYS = [
  'liubei', 'guanyu', 'zhangfei', 'zhugeliang', 'zhaoyun',
  'caocao', 'simayi', 'xiahoudun', 'zhangliao', 'guojia',
  'sunquan', 'zhouyu', 'sunshangxiang', 'ganning', 'luxun',
  'lubu', 'diaochan', 'dongzhuo', 'yuanshao', 'huatuo',
  'tin', 'caiwenji', 'caopi', 'caoren', 'chendao',
  'daqiao', 'dengai', 'dianwei', 'dingfeng', 'gongsunzan',
  'guanqiujian', 'haozhao', 'huanggai', 'huangyueying', 'huangzhong',
  'huaxiong', 'jiangwei', 'jiaxu', 'jiling', 'kongrong',
  'kuai', 'ladygan', 'ladyzou', 'liushan', 'luji',
  'lukang', 'lusu', 'luzhi', 'lvmeng', 'machao',
  'mateng', 'menghuo', 'panfeng', 'pangde', 'pangtong',
  'sunce', 'sunjian', 'sunliang', 'taishici', 'tianfeng',
  'wangji', 'wangping', 'weiyan', 'xiahouyuan', 'xiaoqiao',
  'xuchu', 'xuhuang', 'xunyu', 'xuyou', 'yanliang',
  'yanyan', 'yuanshu', 'yuejin', 'yuji', 'zhanghe',
  'zhangjiao', 'zhangxiu', 'zhangzhao', 'zhenji', 'zhoufei',
  'zhoutai', 'zhugezhan', 'zhurong', 'zuoci',
  // ขุนพลเทพ (and ซุนกวนเทพ's two forms)
  'liubeigod', 'guanyugod', 'caocaogod', 'simayigod', 'sunquangod', 'sunquangod-peng',
  'zhouyugod', 'lubugod', 'diaochangod', 'zhaoyungod', 'zhugelianggod',
];
/** Our own painted portraits (public/art/<key>.jpg, 3:4). */
export const ART_PORTRAITS: Record<string, { src: string; pos: string }> = Object.fromEntries(
  ART_KEYS.map((k) => [k, { src: `${import.meta.env.BASE_URL}art/${k}.jpg`, pos: '50% 15%' }]),
);

/** A portrait for a general: our own art, else the drawn SVG. */
/**
 * The board is redrawn from scratch on every change, so each redraw makes new <img> tags.
 * Loading every portrait once up front (and keeping hold of it) means those new tags are
 * filled straight from the cache instead of flashing empty while a lazy load restarts.
 */
const held: HTMLImageElement[] = [];
export function preloadPortraits(): void {
  if (held.length) return;
  for (const m of [ART_PORTRAITS]) {
    for (const { src } of Object.values(m)) {
      const im = new Image();
      im.decoding = 'async';
      im.src = src;
      held.push(im);
    }
  }
  for (const k of ['shu', 'wei', 'wu', 'qun']) {
    const im = new Image();
    im.src = `${import.meta.env.BASE_URL}art/kingdom-${k}.png`;
    held.push(im);
  }
  for (const r of ['ruler', 'loyal', 'rebel', 'spy']) {
    const im = new Image();
    im.src = roleArt(r);
    held.push(im);
  }
}

/** Painted emblem for a role card face. */
export function roleArt(role: string): string {
  return `${import.meta.env.BASE_URL}art/role-${role}.jpg`;
}

export function portraitHtml(general: string): string {
  const art = ART_PORTRAITS[general];
  if (art) {
    return `<img class="portrait photo art" data-g="${general}" src="${art.src}" style="object-position:${art.pos}" alt="" decoding="async" draggable="false">`;
  }
  return portraitSvg(general);
}

/** Returns an <svg> string for a general (key from GENERALS). */
export function portraitSvg(general: string): string {
  const l = LOOKS[general];
  if (!l) return '';
  // Unique per call: duplicate ids break gradients when the first copy is hidden.
  const id = `pg-${general}-${counter++}`;
  const svg = `<svg class="portrait" viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">
    <defs>
      <radialGradient id="${id}" cx="50%" cy="38%" r="70%">
        <stop offset="0" stop-color="${l.bg[0]}"/><stop offset="1" stop-color="${l.bg[1]}"/>
      </radialGradient>
    </defs>
    <rect width="200" height="240" fill="url(#${id})"/>
    <circle cx="100" cy="104" r="78" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="10"/>
    ${hairBack(l)}
    ${armor(l)}
    ${face(l)}
    ${eyes(l)}
    ${mouth(l)}
    ${beard(l)}
    ${hat(l)}
    ${extra(l)}
  </svg>`;
  return svg;
}

/** Generals with moving clips (public/art/video/<key>-idle.mp4 and <key>-attack.mp4, 9:16). */
const clips = (key: string) => ({
  idle: `${import.meta.env.BASE_URL}art/video/${key}-idle.mp4`,
  attack: `${import.meta.env.BASE_URL}art/video/${key}-attack.mp4`,
});
/** ขุนพลเทพ clips (public/art/video-gods). */
const godClips = (key: string) => ({
  idle: `${import.meta.env.BASE_URL}art/video-gods/${key}-idle.mp4`,
  attack: `${import.meta.env.BASE_URL}art/video-gods/${key}-attack.mp4`,
});
/** One-off clips played in a portrait (ซุนกวนเทพ changing form). */
export const VIDEO_CLIPS: Record<string, string> = {
  'sunquangod-to-peng': `${import.meta.env.BASE_URL}art/video-gods/sunquangod-to-peng.mp4`,
  'sunquangod-to-kun': `${import.meta.env.BASE_URL}art/video-gods/sunquangod-to-kun.mp4`,
};
export const VIDEO_GENERALS: Record<string, { idle?: string; attack?: string }> = {
  liubeigod: godClips('liubeigod'),
  guanyugod: godClips('guanyugod'),
  caocaogod: godClips('caocaogod'),
  simayigod: godClips('simayigod'),
  sunquangod: godClips('sunquangod'),
  'sunquangod-peng': godClips('sunquangod-peng'),
  zhouyugod: godClips('zhouyugod'),
  lubugod: godClips('lubugod'),
  diaochangod: godClips('diaochangod'),
  zhaoyungod: godClips('zhaoyungod'),
  zhugelianggod: godClips('zhugelianggod'),
  caocao: clips('caocao'),
  ganning: clips('ganning'),
  guanyu: clips('guanyu'),
  guojia: clips('guojia'),
  liubei: clips('liubei'),
  lubu: clips('lubu'),
  luxun: clips('luxun'),
  simayi: clips('simayi'),
  sunquan: clips('sunquan'),
  xiahoudun: clips('xiahoudun'),
  zhangfei: clips('zhangfei'),
  zhangliao: clips('zhangliao'),
  tin: clips('tin'),
  zhaoyun: clips('zhaoyun'),
  zhouyu: clips('zhouyu'),
  zhugeliang: clips('zhugeliang'),
};
