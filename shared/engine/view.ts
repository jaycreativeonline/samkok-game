import type { Card, Equipment, GameState, Prompt, Role, Winner } from './types';

export interface PublicPlayer {
  id: string;
  name: string;
  seat: number;
  general: string;
  hp: number;
  maxHp: number;
  handCount: number;
  cardCount: number;
  equip: Equipment;
  alive: boolean;
  isBot: boolean;
  strikesUsed: number;
  poisoned: boolean;
  poisonUsed: boolean;
  /** Shown only for the ruler, dead players, or after the game. */
  role: Role | null;
}

export interface PublicView {
  players: PublicPlayer[];
  current: number;
  phase: GameState['phase'];
  prompt: Prompt | null;
  deckCount: number;
  discardTop: Card | null;
  log: string[];
  winner: Winner | null;
  turn: number;
  seq: number;
  heat: Record<string, number>;
}

export interface PrivateView {
  hand: Card[];
  role: Role;
  /** Generals you may choose from, while it's your turn to pick. */
  pickOptions: string[];
  /** Your own general, even while others' picks are still hidden. */
  general: string;
}

export interface PlayerView extends PublicView {
  you: string;
  hand: Card[];
  myRole: Role;
  pickOptions: string[];
}

export function publicView(s: GameState): PublicView {
  const over = s.phase === 'over';
  const picking = s.phase === 'pick';
  return {
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      // While picking, only the ruler's choice is public.
      general: picking && p.role !== 'ruler' ? '' : p.general,
      hp: p.hp,
      maxHp: p.maxHp,
      handCount: p.hand.length,
      cardCount: p.hand.length + Object.keys(p.equip).length,
      equip: p.equip,
      alive: p.alive,
      isBot: p.isBot,
      strikesUsed: p.strikesUsed,
      poisoned: !!p.poisoned,
      poisonUsed: !!p.poisonUsed,
      role: over || !p.alive || p.role === 'ruler' ? p.role : null,
    })),
    current: s.current,
    phase: s.phase,
    prompt: s.prompt,
    deckCount: s.deck.length,
    discardTop: s.discard.length ? s.discard[s.discard.length - 1] : null,
    log: s.log,
    winner: s.winner,
    turn: s.turn,
    seq: s.seq,
    heat: s.heat,
  };
}

export function privateView(s: GameState, playerId: string): PrivateView {
  const p = s.players.find((x) => x.id === playerId)!;
  const myPick = s.prompt?.kind === 'pick' && s.prompt.player === playerId;
  return { hand: p.hand, role: p.role, pickOptions: myPick ? s.pickOptions : [], general: p.general };
}

export function combineView(pub: PublicView, priv: PrivateView, you: string): PlayerView {
  const players = pub.players.map((p) => (p.id === you && !p.general ? { ...p, general: priv.general } : p));
  return { ...pub, players, you, hand: priv.hand, myRole: priv.role, pickOptions: priv.pickOptions ?? [] };
}

export function playerView(s: GameState, playerId: string): PlayerView {
  return combineView(publicView(s), privateView(s, playerId), playerId);
}
