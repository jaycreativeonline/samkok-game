import type { GameState, Role, Winner } from './types';

/** One finished game, kept for the statistics page. */
export interface GameRecord {
  id: string;
  mode: 'online' | 'solo';
  /** When the game began and ended (ms since 1970). */
  startedAt: number;
  endedAt: number;
  /** How long it took, in ms. */
  ms: number;
  turns: number;
  winner: Winner;
  players: RecordPlayer[];
}

export interface RecordPlayer {
  id: string;
  name: string;
  isBot: boolean;
  role: Role;
  general: string;
  /** Still alive when the game ended. */
  alive: boolean;
  won: boolean;
}

/** Whether a player won. A spy plays alone: of two spies only the last one standing wins. */
export function sideWon(winner: Winner | null, role: Role | null | undefined, alive: boolean): boolean {
  return (winner === 'ruler' && (role === 'ruler' || role === 'loyal')) || (winner === 'rebel' && role === 'rebel') || (winner === 'spy' && role === 'spy' && alive);
}

/** The record of a finished game (null while it is still going). */
export function gameRecord(s: GameState, id: string, mode: GameRecord['mode'], now = Date.now()): GameRecord | null {
  if (s.phase !== 'over' || !s.winner) return null;
  const endedAt = s.endedAt ?? now;
  const startedAt = s.startedAt ?? endedAt;
  return {
    id,
    mode,
    startedAt,
    endedAt,
    ms: Math.max(0, endedAt - startedAt),
    turns: s.turn,
    winner: s.winner,
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      role: p.role,
      general: p.general,
      alive: p.alive,
      won: sideWon(s.winner, p.role, p.alive),
    })),
  };
}
