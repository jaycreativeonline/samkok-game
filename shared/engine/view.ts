import { generalDeck, playController, roleSet, stillPicking } from './engine';
import { ironLinks, type Link } from './links';
import { hasSkill } from './generals';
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
  /** Tokens: เบ้งเฮ็ก's ปล่อยตัว, เกียงอุย's ทัพเหนือ. */
  tokens: number;
  chained?: boolean;
  fireChain?: boolean;
  godForm?: 'kun' | 'peng';
  /** จอเจ๋า: the skill he took from a form this turn (public once chosen). */
  borrowed?: { general: string; key: string };
  /** How many forms he holds (which ones only he sees). */
  formCount: number;
  /** ฮูหยิว's face-down letters lying in front of this player. */
  letterCount: number;
  /** จูกัดเหลียงเทพ: how many stars he holds (which cards only he sees), and whether they protect him this turn. */
  starCount?: number;
  starShield?: string;
  /** Who of a pair is out this turn (yan / wen, hong / zhao). */
  duo?: string;
  /** ลิบอง's แสร้งป่วย is up. */
  sick: boolean;
  /** ตันโต๋'s จัดทัพคุ้มกัน: the next damage is reduced. */
  escorted: boolean;
  /** นางเจ๋าสี plays this player's next play phase. */
  controlledBy: string | null;
  /** เตียวคับ: which sword the current strike uses. */
  activeSword?: 'weapon' | 'weapon2';
  /** Shown only for the ruler, dead players, or after the game. */
  role: Role | null;
}

export interface PublicView {
  players: PublicPlayer[];
  current: number;
  phase: GameState['phase'];
  prompt: Prompt | null;
  deckCount: number;
  /** จอเจ๋า's general deck (only while someone at the table has เวทแปลงกาย). */
  generalDeck?: number;
  discardTop: Card | null;
  log: string[];
  winner: Winner | null;
  turn: number;
  seq: number;
  fx: Fx[];
  /** ⛓️ โซ่ตรวน: the pairs bound to each other. */
  links: Link[];
  /** The host handed out the roles: each player's card turns over while the generals are picked. */
  rolesGiven?: boolean;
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
  /** โลติด's บรรยายคัมภีร์: cards laid open for everyone to pick from. */
  table: Card[];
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
  /** จอเจ๋า's forms (only he sees them). */
  forms?: string[];
  /** จูกัดเหลียงเทพ's stars (only he sees them). */
  stars?: Card[];
  /** The card of yours that เดนห้อง sealed. */
  sealed?: number | null;
  /** Your own cards among the destroy effects, by effect number (the others see card backs). */
  lost?: Record<number, Card>;
  /** While you play a bewitched player's turn (นางเจ๋าสี): whose hand `hand` is. */
  puppetOf?: string | null;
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
  forms: string[];
  stars: Card[];
  sealed: number | null;
  /** You are playing this player's turn: act with their hand. */
  puppetOf: string | null;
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
      tokens: p.tokens ?? 0,
      chained: p.chained || undefined,
      fireChain: p.fireChain || undefined,
      godForm: p.godForm,
      borrowed: p.borrowed,
      formCount: p.forms?.length ?? 0,
      letterCount: p.letters?.length ?? 0,
      starCount: p.stars?.length ?? 0,
      starShield: p.starShield,
      duo: p.duo,
      sick: !!p.sick,
      escorted: !!p.escorted,
      controlledBy: p.controlledBy ?? null,
      activeSword: p.activeSword,
      role: over || !p.alive || p.role === 'ruler' ? p.role : null,
    })),
    current: s.current,
    phase: s.phase,
    prompt: s.prompt,
    deckCount: s.deck.length,
    generalDeck: s.players.some((p) => p.alive && hasSkill(p, 'shapeshift')) ? generalDeck(s).length : undefined,
    discardTop: s.discard.length ? s.discard[s.discard.length - 1] : null,
    log: s.log,
    winner: s.winner,
    turn: s.turn,
    seq: s.seq,
    links: ironLinks(s),
    rolesGiven: s.rolesGiven,
    fx: (s.fx ?? []).map((e) => (secretFx(e) ? { ...e, card: undefined } : e)),
    roleCards: s.roleDeck?.length ?? 0,
    roleTaken: (s.roleDeck ?? []).map((r, i) => (r ? -1 : i)).filter((i) => i >= 0),
    roleSet: roleSet(s.players.length, s.spies),
    startedAt: s.startedAt ?? null,
    endedAt: s.endedAt ?? null,
    drawOrder: s.drawOrder ?? [],
    picking: stillPicking(s),
    timers: s.timers ?? DEFAULT_TIMERS,
    table: s.table ?? [],
  };
}

/** A card destroyed in a hand: only its owner may see which one it was. */
const secretFx = (e: Fx) => e.kind === 'destroy' && !e.open;

export function privateView(s: GameState, playerId: string): PrivateView {
  const p = s.players.find((x) => x.id === playerId)!;
  const myPick = s.phase === 'pick' && !p.general ? (s.picks?.[playerId] ?? []) : [];
  const cur = s.players[s.current];
  const puppet = playController(s) === playerId && cur && cur.id !== playerId ? cur : null;
  return {
    hand: puppet ? puppet.hand : p.hand,
    plans: puppet ? puppet.plans : p.plans,
    forms: p.forms ?? [],
    stars: (puppet ?? p).stars ?? [],
    sealed: p.sealed?.card ?? null,
    lost: Object.fromEntries((s.fx ?? []).filter((e) => secretFx(e) && e.to === playerId && e.card).map((e) => [e.n, e.card!])),
    puppetOf: puppet?.id ?? null,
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
  const own = pub.prompt?.asks?.[you];
  const prompt = own ? { ...own, player: you, group: pub.prompt!.group } : pub.prompt?.group?.includes(you) ? { ...pub.prompt, player: you } : pub.prompt;
  return {
    ...pub,
    fx: pub.fx?.map((e) => (priv.lost?.[e.n] ? { ...e, card: priv.lost[e.n] } : e)),
    prompt,
    players,
    you,
    hand: priv.hand ?? [],
    plans: priv.plans ?? [],
    reveal: priv.reveal ?? [],
    myRole: priv.role,
    pickOptions: priv.pickOptions ?? [],
    roleDrawn: priv.roleDrawn ?? true,
    forms: priv.forms ?? [],
    stars: priv.stars ?? [],
    sealed: priv.sealed ?? null,
    puppetOf: priv.puppetOf ?? null,
  };
}

export function playerView(s: GameState, playerId: string): PlayerView {
  return combineView(publicView(s), privateView(s, playerId), playerId);
}
