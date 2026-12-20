import { ROLE_SETS, stillPicking } from './engine';
import type { Card, Equipment, Fx, GameState, Prompt, Role, Timers, Winner } from './types';
import { DEFAULT_TIMERS } from './types';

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
  delayed: Card[];
  planCount: number;
  gold: number;
  alive: boolean;
  isBot: boolean;
  strikesUsed: number;
  bonusStrikes: number;
  noStrikeFemale: boolean;
  turnUsed: string[];
  roundUsed: string[];
  gameUsed: string[];
  poisoned: boolean;
  poisonUsed: boolean;
  bonusDmg?: number;
  freeReach?: boolean;
  rangeBonus?: number;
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
  fx: Fx[];
  /** Role cards still face down (only during the 'role' phase). */
  roleCards: number;
  /** Which of those places have already been taken (everyone draws at once). */
  roleTaken: number[];
  /** The roles in this game, to show what is in the pile. */
  roleSet: Role[];
  startedAt: number | null;
  endedAt: number | null;
  /** Who still has to draw, in order. */
  drawOrder: string[];
  /** While picking generals: who has not chosen yet. */
  picking: string[];
  /** Answer and tap-the-deck clocks, in seconds. */
  timers: Timers;
}

export interface PrivateView {
  hand: Card[];
  /** Sima Yi's plans (face down to everyone else). */
  plans: Card[];
  /** Cards only you are being shown (Diaochan's spy). */
  reveal: Card[];
  role: Role;
  /** Generals you may choose from, while it's your turn to pick. */
  pickOptions: string[];
  /** Your own general, even while others' picks are still hidden. */
  general: string;
  roleDrawn?: boolean;
}

export interface PlayerView extends PublicView {
  you: string;
  hand: Card[];
  plans: Card[];
  reveal: Card[];
  myRole: Role;
  pickOptions: string[];
  /** Whether you have drawn your role yet. */
  roleDrawn: boolean;
}

export function publicView(s: GameState): PublicView {
  const over = s.phase === 'over';
  const picking = s.phase === 'pick';
  return {
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      // While picking, every choice stays hidden until all have chosen.
      general: picking ? '' : p.general,
      hp: p.hp,
      maxHp: p.maxHp,
      handCount: p.hand.length,
      cardCount: p.hand.length + Object.keys(p.equip).length,
      equip: p.equip,
      delayed: p.delayed,
      planCount: p.plans.length,
      gold: p.gold,
      alive: p.alive,
      isBot: p.isBot,
      strikesUsed: p.strikesUsed,
      bonusStrikes: p.bonusStrikes,
      noStrikeFemale: p.noStrikeFemale,
      turnUsed: p.turnUsed,
      roundUsed: p.roundUsed,
      gameUsed: p.gameUsed,
      poisoned: !!p.poisoned,
      poisonUsed: !!p.poisonUsed,
      bonusDmg: p.bonusDmg ?? 0,
      freeReach: !!p.freeReach,
      rangeBonus: p.rangeBonus ?? 0,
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
    fx: s.fx ?? [],
    heat: s.heat,
    roleCards: s.roleDeck?.length ?? 0,
    roleTaken: (s.roleDeck ?? []).map((r, i) => (r ? -1 : i)).filter((i) => i >= 0),
    roleSet: ROLE_SETS[s.players.length] ?? [],
    startedAt: s.startedAt ?? null,
    endedAt: s.endedAt ?? null,
    drawOrder: s.drawOrder ?? [],
    picking: stillPicking(s),
    timers: s.timers ?? DEFAULT_TIMERS,
  };
}

export function privateView(s: GameState, playerId: string): PrivateView {
  const p = s.players.find((x) => x.id === playerId)!;
  const myPick = s.phase === 'pick' && !p.general ? (s.picks?.[playerId] ?? []) : [];
  return {
    hand: p.hand,
    plans: p.plans,
    reveal: s.reveal?.player === playerId ? s.reveal.cards : [],
    role: p.role,
    roleDrawn: s.phase !== 'role' || !s.drawOrder!.includes(playerId),
    pickOptions: myPick,
    general: p.general,
  };
}

export function combineView(pub: PublicView, priv: PrivateView, you: string): PlayerView {
  const players = pub.players.map((p) => (p.id === you && !p.general ? { ...p, general: priv.general } : p));
  // a question put to several players at once reads as your own question if you are one of them
  const prompt = pub.prompt?.group?.includes(you) ? { ...pub.prompt, player: you } : pub.prompt;
  return {
    ...pub,
    prompt,
    players,
    you,
    hand: priv.hand ?? [],
    plans: priv.plans ?? [],
    reveal: priv.reveal ?? [],
    myRole: priv.role,
    pickOptions: priv.pickOptions ?? [],
    roleDrawn: priv.roleDrawn ?? true,
  };
}

export function playerView(s: GameState, playerId: string): PlayerView {
  return combineView(publicView(s), privateView(s, playerId), playerId);
}
