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
  | 'weapon'
  | 'armor'
  | 'horsePlus'
  | 'horseMinus';

export type EquipSlot = 'weapon' | 'armor' | 'horsePlus' | 'horseMinus';

export interface Card {
  id: number;
  def: string; // key in CARD_DEFS
  suit: Suit;
  rank: number; // 1-13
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
  alive: boolean;
  isBot: boolean;
  strikesUsed: number;
  /** Lu Bu's mounted re-strike already used this turn. */
  chargeUsed?: boolean;
  /** Poison applied this turn: the next strike deals +1. */
  poisoned?: boolean;
  /** Poison already used this turn (once per turn). */
  poisonUsed?: boolean;
}

/** Things the engine must resolve, processed as a stack (last in, first out). */
export type Task =
  | {
      t: 'need';
      who: string;
      need: 'guard' | 'strike';
      src: string;
      dmg: number;
      fromStrike: boolean;
      armorChecked: boolean;
      /** How many cards are still needed to fend this off (Lu Bu needs 2 guards). Missing = 1. */
      left?: number;
      reason: string;
    }
  | { t: 'damage'; src: string | null; tgt: string; n: number }
  | { t: 'afterDamage'; tgt: string; n: number }
  | { t: 'dying'; who: string; src: string | null; idx: number }
  | { t: 'duel'; src: string; tgt: string; turnOf: string };

export type PromptKind = 'guard' | 'strike' | 'elixir' | 'discard' | 'pick';

export interface Prompt {
  player: string;
  kind: PromptKind;
  count?: number; // for discard
  reason: string;
  /** For a dying prompt: who is dying. */
  about?: string;
}

export type Winner = 'ruler' | 'rebel' | 'spy';

export interface GameState {
  version: 1;
  rng: number;
  deck: Card[];
  discard: Card[];
  players: Player[];
  current: number; // index into players
  phase: 'pick' | 'play' | 'discard' | 'over';
  /** Generals not yet taken (used while picking). */
  pool: string[];
  /** The choices offered to the player currently picking (secret: only they see it). */
  pickOptions: string[];
  stack: Task[];
  prompt: Prompt | null;
  log: string[];
  winner: Winner | null;
  turn: number;
  seq: number;
  /** Public "hostility towards the ruler" estimate, used by bots. >0 looks rebel, <0 looks loyal. */
  heat: Record<string, number>;
}

export type Action =
  | { type: 'play'; cardId: number; target?: string }
  | { type: 'endPlay' }
  /** Choose a general from the offered options during the 'pick' phase. */
  | { type: 'pick'; general: string }
  /** Answer the current prompt. Empty list = pass (not allowed for discard). */
  | { type: 'respond'; cardIds: number[] };

export interface SeatInfo {
  id: string;
  name: string;
  isBot: boolean;
}
