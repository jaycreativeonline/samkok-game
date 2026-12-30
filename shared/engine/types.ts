export type Suit = 'spade' | 'heart' | 'club' | 'diamond';

export type CardKind =
  | 'strike'
  | 'guard'
  | 'elixir'
  | 'poison'
  | 'sabotage'
  | 'raid'
  | 'duel'
  | 'volley'
  | 'barbarian'
  | 'supply'
  | 'feast'
  | 'nullify'
  | 'alliance'
  | 'lightning'
  | 'confine'
  | 'fireRaid'
  | 'chains'
  | 'godStrip'
  | 'weapon'
  | 'armor'
  | 'horsePlus'
  | 'horseMinus';

export type EquipSlot = 'weapon' | 'armor' | 'horsePlus' | 'horseMinus' | 'weapon2';

export interface Card {
  id: number;
  def: string; // key in CARD_DEFS
  suit: Suit;
  rank: number; // 1-13
  /** บู๊ขิวเขียม's ทัพลับ: the card's real def while it lies face down as a secret army. */
  orig?: string;
}

export type Role = 'ruler' | 'loyal' | 'rebel' | 'spy';

export type Equipment = Partial<Record<EquipSlot, Card>>;

export interface Player {
  id: string;
  name: string;
  seat: number;
  general: string; // key in GENERALS
  role: Role;
  hp: number;
  maxHp: number;
  hand: Card[];
  equip: Equipment;
  /** Delayed tactics waiting in front of this player (public). */
  delayed: Card[];
  /** Sima Yi's face-down plans: usable like hand cards, but not in the hand. */
  plans: Card[];
  /** Dong Zhuo's gold. */
  gold: number;
  alive: boolean;
  isBot: boolean;
  strikesUsed: number;
  /** Extra strikes allowed this turn (skills). */
  bonusStrikes: number;
  /** Used a strike this turn (for Lu Xun). */
  struck: boolean;
  /** Zhang Fei: lost HP, so next turn gets an extra strike. */
  rageNext: boolean;
  /** Confinement: skip the play phase this turn. */
  skipPlay: boolean;
  /** Dong Zhuo gave a gift: no strikes on female generals this turn. */
  noStrikeFemale: boolean;
  /** Sun Quan's investment: who got the card. */
  invest?: string;
  /** บังทอง's chain: the two players linked until his next turn. */
  chain?: string[];
  /** Haunted by อิ๋วกิ๊ด: judges at every turn start for the rest of the game. */
  haunted?: boolean;
  /** นางเจ๋าสี: this player's next turn has no play phase. */
  noPlayNext?: boolean;
  /** Skills used this turn (cleared at the start of every turn). */
  turnUsed: string[];
  /** Skills used this round (cleared at the start of the player's own turn). */
  roundUsed: string[];
  /** Skills used this game. */
  gameUsed: string[];
  /** Poison applied this turn: the next strike deals +1. */
  poisoned?: boolean;
  /** Poison already used this turn (once per turn). */
  poisonUsed?: boolean;
  /** Skips their next draw phase (พี่ใหญ่ติน's ราชันไม่สิ้นชีพ). */
  skipDraw?: boolean;
  /** The next strike this turn deals this much more (เคาทู, อุยเอี๋ยน). */
  bonusDmg?: number;
  /** The next strike this turn ignores range (อุยเอี๋ยน). */
  freeReach?: boolean;
  /** Attack range bonus until the end of this turn (แฮหัวเอี๋ยน, ลิบอง). */
  rangeBonus?: number;
  /** ลิบอง's แสร้งป่วย: until his next turn, players further than 1 cannot strike him. */
  sick?: boolean;
  /** งันเหลียงและบุนทิว / เตียวเจียวและเตียวเหียน: who fights this turn ('yan' | 'wen' | 'hong' | 'zhao'). */
  duo?: string;
  /** จอเจ๋า's ร่างแปลง (secret: only the owner sees the generals). */
  forms?: string[];
  /** Forms he has already used up: they never come back. */
  spentForms?: string[];
  /** จอเจ๋า: the skill borrowed from a form, kept until he takes another (public). */
  borrowed?: { general: string; key: string };
  /** เล่าเสี้ยน's ราชโองการ: one more strike in this player's next turn. */
  bonusNext?: number;
  /** เบ้งเฮ็ก's ปล่อยตัว / เกียงอุย's ทัพเหนือ tokens (public). */
  tokens?: number;
  /** เกียงอุย's แสร้งสวามิภักดิ์: the first strike next turn on this player cannot be guarded. */
  feign?: { on: string; armed: boolean };
  /** ตันโต๋'s จัดทัพคุ้มกัน: the next damage to this player is 1 less (who protects them). */
  escorted?: string;
  /** ลกเจ๊ก's ปฏิทินดารา: the suit guessed, and how many cards it has paid out. */
  calendar?: { suit: Suit; n: number };
  /** Suits this player used or discarded this turn (จิวเฟย). */
  suitsUsed?: Suit[];
  /** จิวเฟย's จังหวะพิณ: the suit of the last card used this turn. */
  lastSuit?: Suit;
  /** นางเจ๋าสี's สะกดใจ: who plays this player's next play phase. */
  controlledBy?: string;
  /** เดนห้อง's ผนึกแผน: a card in this hand that cannot be used (and who sealed it). */
  sealed?: { card: number; by: string };
  /** เขาฮิว's จดหมายลับ: face-down cards in front of this player. */
  letters?: Card[];
  /** จูกัดเหลียงเทพ's ดวงดาว: cards kept apart from the hand (only the owner sees them). */
  stars?: Card[];
  /** Safe from any damage but lightning until this player's (จูกัดเหลียงเทพ's) next turn starts. */
  starShield?: string;
  /** เตียวคับ: which sword's effect is in use. */
  activeSword?: 'weapon' | 'weapon2';
  /** ม้าเท้ง's ม้ารับดาบแทน: damage is capped at 1 until his next turn. */
  horseCap?: boolean;
  /** ⛓️ โซ่ตรวน (the card): fire or lightning damage spreads to everyone else on the same chain (see links.ts). */
  chained?: boolean;
  /** 🔥⛓️ โซ่เพลิง (จิวยี่เทพ): fire damage spreads to everyone else chained. */
  fireChain?: boolean;
  /** ซุนกวนเทพ's form: 🐋 kun (defence) or 🦅 peng (attack). */
  godForm?: 'kun' | 'peng';
}

/** The element of a damage (fire and lightning spread along chains). */
export type Element = 'fire' | 'thunder';

/** Where a damage came from. */
export type Via = 'strike' | 'tactic' | 'loss' | 'skill';

export type JudgeKind = 'armor' | 'charm' | 'lightning' | 'confine' | 'taiping' | 'thunderSword' | 'jadeSeal' | 'haunt' | 'southStorm';

export interface EffectInfo {
  kind: CardKind;
  src: string;
  tgt?: string;
  /** Lightning / confine being laid down: the only time they can be nullified. */
  place?: boolean;
  /** The card used (โจโฉเทพ takes the card that hurt him). */
  cardId?: number;
  /** godStrip: which piece of gear. */
  slot?: string;
  /** โซ่ตรวน's second player. */
  tgt2?: string;
}

/** Things the engine must resolve, processed as a stack (last in, first out). */
export type Task =
  /** `judged`: delayed cards already resolved this turn (a lightning nobody can take stays put until the next one). */
  | { t: 'turnStart'; stage: number; judged?: number[] }
  | { t: 'turnEnd'; stage: number }
  /** Below an attack made in the play phase: once it resolves, the play phase ends unless more attacks are allowed. */
  | { t: 'strikeEnd'; who: string }
  | {
      t: 'need';
      who: string;
      need: 'guard' | 'strike';
      src: string;
      dmg: number;
      via: 'strike' | 'tactic';
      armorChecked: boolean;
      charmChecked?: boolean;
      trapAsked?: boolean;
      /** ซุนเกี๋ยน has been asked about ผ้าโพกหัวแดง. */
      scarfAsked?: boolean;
      /** เตียวสิ้ว's ฆ่าองครักษ์ก่อน: armor does nothing against this strike. */
      noArmor?: boolean;
      /** เสียวเกี้ยว's ซ่อนกระบี่: only a ♥ guard fends it off (no armor, no stand-ins). */
      heartOnly?: boolean;
      /** Skills already offered against this strike (เสียวเกี้ยว, โจหยิน, เตียวคับ). */
      offered?: boolean;
      /** เตียวเหียน's first strike: a hit makes the target discard a card too. */
      tag?: string;
      /** Part of a volley / barbarian (โลติด draws when it is fended off). */
      aoe?: boolean;
      /** Sun Quan's ruler skill: the helpers who may still step in (all asked at once). */
      helpers?: string[];
      helpAsk?: number;
      /** How many cards are still needed to fend this off (Lu Bu needs 2 guards). Missing = 1. */
      left?: number;
      /** Blood sword: this strike cannot be guarded. */
      unguardable?: boolean;
      /** How many answers were needed in all, to show "card 2 of 2". */
      total?: number;
      reason: string;
      /** The cards used as the strike (Diaochan may take them). */
      cards?: number[];
      /** The guard cards used to block (Zhao Yun may take them). */
      used?: number[];
      blocked?: boolean;
      cancelled?: boolean;
      /** Answered ahead of time, when everyone hit was asked at once: one entry per answer ([] = no card). */
      pre?: number[][];
      /** Fire / lightning strike. */
      el?: Element;
      /** The tactic card behind this (โจโฉเทพ takes it). */
      card?: number;
    }
  /** duel: the loss of a duel (ไทสูจู้'s วีรชนกตัญญู). */
  | { t: 'damage'; src: string | null; tgt: string; n: number; via: Via; asked?: boolean; cancelled?: boolean; duel?: boolean; noArmor?: boolean; tag?: string; el?: Element; cards?: number[] }
  | { t: 'afterDamage'; src: string | null; tgt: string; n: number; via: Via; stage: number; duel?: boolean; tag?: string; el?: Element; cards?: number[] }
  /** noSave: เบ้งเฮ็ก without tokens can't be saved at all. */
  | { t: 'dying'; who: string; src: string | null; stage: number; noSave?: boolean; waiting?: string[]; ask?: number }
  /** A strike made once the current task underneath resolves (เตียวคับ's counter after parrying). */
  | { t: 'later'; src: string; tgt: string; note: string; cards?: Card[]; el?: Element; pre?: number[][] }
  /** paid: strikes already thrown in this go (ฮัวหยง has to throw 2 each time). */
  | { t: 'duel'; src: string; tgt: string; turnOf: string; paid?: number; bait?: string; card?: number; /** ลิโป้เทพ's own challenge: src may pay with rage */ rage?: boolean }
  | { t: 'effect'; eff: EffectInfo; card?: Card; cancelled?: boolean; pre?: number[][] }
  /** Several players hit at once (volley, barbarian, strikes on many): all are asked for their guard / strike at the
   *  same time; the answers are used in turn order. two: the strikes take two guards each. */
  | { t: 'aoeAsk'; kind: 'volley' | 'barbarian' | 'sweep' | 'strikes'; src: string; targets: string[]; answers: Record<string, number[][]>; waiting?: string[]; ask?: number; again?: Record<string, number>; note?: string; two?: boolean }
  /** Ask everyone holding a nullify whether to cancel the effect underneath. */
  /** `skip`: whoever played the last thing on the window (the tactic's user, then each nullifier) is not asked to cancel it. */
  | { t: 'window'; eff: EffectInfo; label: string; idx: number; cancelled: boolean; skip?: string; waiting?: string[]; ask?: number }
  /** about: who the judgment is aimed at (เตียวก๊ก's ไท่ผิงเต้า). */
  | { t: 'judge'; who: string; kind: JudgeKind; card: Card | null; asked: boolean; delayed?: Card; tapped?: boolean; again?: boolean; about?: string; by?: string; fated?: boolean; omen?: boolean }
  /** ask: set once it is put to its player together with other players' questions. pre: their answer, kept until everyone has answered. retry: someone else got the card first. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  | { t: 'choice'; key: string; who: string; data: any; ask?: number; pre?: { cardIds?: number[]; id?: string }; retry?: boolean };

export type PromptKind = 'guard' | 'strike' | 'elixir' | 'nullify' | 'discard' | 'pick' | 'choose' | 'cards' | 'role';

/** Where a 'cards' prompt picks from. */
export type CardZone = 'hand' | 'usable' | 'equipAll' | 'equipped' | 'plans' | 'reveal' | 'list' | 'stars';

export interface Prompt {
  player: string;
  kind: PromptKind;
  reason: string;
  /** For a dying prompt: who is dying. For a helper's guard: who is protected. */
  about?: string;
  /** discard / cards: how many cards to choose. */
  count?: number;
  /** cards: passing (choosing none) is allowed. */
  optional?: boolean;
  zone?: CardZone;
  filter?: import('./cards').CardFilter;
  /** cards with zone 'list': the cards to choose from (public). */
  list?: Card[];
  /** choose: the buttons. */
  options?: { id: string; label: string; card?: Card }[];
  /** choose: the options are face-down cards, drawn as card backs (those with a `card`, worn gear, face up). */
  backs?: boolean;
  /** nullify: everyone who may still answer is asked at once; the first nullify played wins.
   *  guard / strike against a volley or barbarian: everyone hit answers at once, each for themselves. */
  group?: string[];
  /** With a group whose members are asked different things: each one's own question (the fields above repeat the first). */
  asks?: Record<string, Prompt>;
  /** Cards already promised to the first half of this question (a strike that takes two guards). */
  taken?: number[];
  /** Which round of asking this is, so an answer to an older question is refused. */
  ask?: number;
  /** Asks whether to change the result of the judgment on show: the only thing that may come between a judgment and its result. */
  judging?: boolean;
  /** choose: a human draws this themselves by tapping the deck (draw phase / own judgment). */
  tap?: 'draw' | 'judge';
  /** guard: may instead answer with this many cards of any kind (Zhang Fei). */
  alt?: { count: number; label: string };
  /** strike: may instead pay with a token (ลิโป้เทพ), by answering with pay and no card. */
  pay?: { label: string };
  /** guard: any red card (ไต้เกี้ยว's สะพานต้นหลิว) or any ♣ card (เจินจี's ระบำริมน้ำ) will do as well. */
  guardAlso?: 'red' | 'club';
  /** guard: only a ♥ guard will do (เสียวเกี้ยว's ซ่อนกระบี่). */
  heartOnly?: boolean;
}

export type Winner = 'ruler' | 'rebel' | 'spy';

export interface Timers {
  ask: number;
  tap: number;
}

export const DEFAULT_TIMERS: Timers = { ask: 10, tap: 5 };
export const TIMER_LIMITS = { ask: [5, 60], tap: [3, 30] } as const;

/** Whole seconds within the allowed range, or the default. */
export function cleanTimers(t: Partial<Record<keyof Timers, unknown>> | null | undefined): Timers {
  const one = (k: keyof Timers) => {
    const raw = t?.[k];
    const n = raw === '' || raw == null ? NaN : Number(raw);
    const [lo, hi] = TIMER_LIMITS[k];
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : DEFAULT_TIMERS[k];
  };
  return { ask: one('ask'), tap: one('tap') };
}

export interface GameState {
  version: 2;
  rng: number;
  deck: Card[];
  discard: Card[];
  players: Player[];
  current: number; // index into players
  phase: 'role' | 'pick' | 'play' | 'over';
  /** Role cards still face down on the table during the 'role' phase (hidden from views). */
  roleDeck?: (Role | null)[];
  /** Who still has to draw a role card, in drawing order. */
  drawOrder?: string[];
  /** Whether generals are picked once the roles are drawn. */
  pickGenerals?: boolean;
  /** Generals not yet taken (used while picking). */
  pool: string[];
  /** Unused since everyone picks at once (kept so older saved games still load). */
  pickOptions: string[];
  /** Counter for nullify rounds (see Prompt.ask). */
  askN?: number;
  /** While picking: each player's own options, secret to them. Nobody shares an option. */
  picks?: Record<string, string[]>;
  stack: Task[];
  prompt: Prompt | null;
  /** Cards turned face up for everyone to pick from (โลติด's บรรยายคัมภีร์). */
  table?: Card[];
  /** Cards shown to one player only (Diaochan looking at a hand). */
  reveal: { player: string; cards: Card[] } | null;
  log: string[];
  /** Recent visual effects for clients to animate (numbered so each plays once). */
  fx?: Fx[];
  fxN?: number;
  /** The host handed out the roles: nobody drew a role card. */
  rolesGiven?: boolean;
  /** ⛓️ โซ่ตรวน: the pairs bound to each other. */
  links?: [string, string][];
  /** 2 when the game is played with two spies (missing = one). */
  spies?: number;
  /** Seconds a player gets to answer a question (guard, nullify…) and to tap the deck. */
  timers?: Timers;
  /** Wall-clock times (ms) stamped by whoever hosts the game, for the game clock. */
  startedAt?: number;
  endedAt?: number;
  winner: Winner | null;
  turn: number;
  seq: number;
  /** Who attacked or helped whom so far (all public), for the bots: deeds[doer][target]. Older games have none. */
  deeds?: Record<string, Record<string, [number, number, number, number]>>;
}

export type Action =
  | { type: 'play'; cardId: number; target?: string }
  | { type: 'endPlay' }
  /** Choose a general from the offered options during the 'pick' phase. */
  | { type: 'pick'; general: string }
  /** Take one of the face-down role cards during the 'role' phase. */
  | { type: 'drawRole'; index: number }
  /** Answer the current prompt with cards. Empty list = pass (where allowed). */
  | { type: 'respond'; cardIds: number[]; pay?: boolean; ask?: number }
  /** Answer a 'choose' prompt. */
  | { type: 'choose'; id: string; ask?: number }
  /** Use an active skill in your play phase. */
  | { type: 'skill'; key: string; cardIds: number[]; target?: string };

export interface SeatInfo {
  id: string;
  name: string;
  isBot: boolean;
}

export type FxKind = 'draw' | 'steal' | 'strike' | 'guard' | 'damage' | 'heal' | 'die' | 'tactic' | 'nullify' | 'judge' | 'move' | 'gear' | 'forms' | 'formSpent' | 'formsBurn' | 'destroy';

export interface Fx {
  n: number;
  kind: FxKind;
  /** The player the effect lands on. */
  to: string;
  from?: string;
  /** Card name, amount, etc. */
  label?: string;
  good?: boolean;
  /** The card turned over (judgements): shown to everyone. A destroyed card is shown to its owner only, unless it is `open`. */
  card?: Card;
  /** destroy: the card lay face up already (gear), so everyone sees it. */
  open?: boolean;
  /** destroy: the card burns away instead of shattering. */
  burn?: boolean;
  /** Which tactic was used (tactic), or which delayed card moved (move): picks the animation. */
  tactic?: CardKind;
  /** The weapon or armor at work (card def key): strikes, guards and gear effects look and sound like it. */
  gear?: string;
  /** A clip to play in the player's portrait (e.g. ซุนกวนเทพ changing form). */
  clip?: string;
  /** Fire or thunder: a fire or thunder strike, or damage of that element. */
  el?: Element;
}
