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
}

export interface PlayerView extends PublicView {
  you: string;
  hand: Card[];
  myRole: Role;
}

export function publicView(s: GameState): PublicView {
  const over = s.phase === 'over';
  return {
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      general: p.general,
      hp: p.hp,
      maxHp: p.maxHp,
      handCount: p.hand.length,
      cardCount: p.hand.length + Object.keys(p.equip).length,
      equip: p.equip,
      alive: p.alive,
      isBot: p.isBot,
      strikesUsed: p.strikesUsed,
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
  return { hand: p.hand, role: p.role };
}

export function combineView(pub: PublicView, priv: PrivateView, you: string): PlayerView {
  return { ...pub, you, hand: priv.hand, myRole: priv.role };
}

export function playerView(s: GameState, playerId: string): PlayerView {
  return combineView(publicView(s), privateView(s, playerId), playerId);
}
