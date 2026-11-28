import type { KmitChaosCategory, KmitChaosTone } from '../kmit/kmitChaosEvents';
import type { KmitChaosState } from '../kmit/kmitChaosEngine';
import type { IplEventCategory, IplEventTone } from '../ipl/iplEvents';
import type { IplUniverseState } from '../ipl/iplEventEngine';

export type MapId = 'metros' | 'india' | 'neotokyo' | 'island' | 'kmitians-only' | 'ipl-cricket-universe';

export type TokenId =
  | 'car'
  | 'hat'
  | 'ship'
  | 'rocket'
  | 'crown'
  | 'boot'
  | 'thimble'
  | 'robot';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type SlotKind = 'human' | 'bot' | 'empty';
export type BotSpeed = 'normal' | 'fast' | 'instant';
export type TurnOrderMode = 'random' | 'highestRoll';

export type TileKind =
  | 'start'
  | 'property'
  | 'transport'
  | 'utility'
  | 'tax'
  | 'card'
  | 'jail'
  | 'goToJail'
  | 'freeParking'
  | 'hack';

export type DeckId = 'chance' | 'chest';

export type TierId = 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'T8';

export type PatternId =
  | 'stripes'
  | 'dots'
  | 'checks'
  | 'waves'
  | 'zigzag'
  | 'grid'
  | 'diamonds'
  | 'solid';

export interface Tile {
  index: number;
  kind: TileKind;
  name: string;
  tier?: TierId;
  group?: string;
  price?: number;
  amount?: number;
  deck?: DeckId;
  flags?: string[];
  isLastInTier?: boolean;
}

export interface GroupDef {
  id: string;
  name: string;
  color: string;
  pattern: PatternId;
  tier: TierId;
  tileIndices: number[];
}

export interface BoardThemeConfig {
  frameBg: string;
  boardBg: string;
  tileBg: string;
  centerBg: string;
  borderColor: string;
  accentColor: string;
}

export interface BoardLayoutConfig {
  gridSize: number;
  cornerRatio: number;
  edgeTileRatio: number;
  tileFontScale: number;
  maxLabelLines: 1 | 2 | 3;
  boardPaddingPx: number;
  colorBandPct: number;
  boardTheme: BoardThemeConfig;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  shortName: string;
  subtitle: string;
  mechanicSummary: string;
  tileCount: number;
  sideInteriorCount: number;
  currency: string;
  defaultStartingCash: number;
  defaultSalary: number;
  defaultRoundLimit: number | null;
  structureNames: { small: string; smallPlural: string; large: string };
  jailName: string;
  chanceDeckName: string;
  chestDeckName: string;
  tiles: Tile[];
  groups: GroupDef[];
  decks: DeckId[];
  mechanics: MapId;
  layoutConfig: BoardLayoutConfig;
}

export interface HouseRules {
  freeParkingJackpot: boolean;
  doubleRentFullSet: boolean;
  auctions: boolean;
  startingCash: number;
  turnTimerSeconds: number | null; // null = Off, 30, 60, 90
  limitedSupply: boolean;
  roundLimit: number | null; // null = Off, 30, 50
  salary: number;
}

export interface PlayerSlotConfig {
  id: string;
  name: string;
  kind: SlotKind;
  difficulty: Difficulty;
  token: TokenId;
  color: string;
}

export interface MatchConfig {
  mapId: MapId;
  seed: number;
  turnOrder: TurnOrderMode;
  houseRules: HouseRules;
  slots: PlayerSlotConfig[];
}

export interface HeldCard {
  id: string;
  kind: 'gooj' | 'firewall';
  deck: DeckId;
  label: string;
}

export interface PlayerState {
  id: string;
  index: number;
  name: string;
  kind: 'human' | 'bot';
  difficulty?: Difficulty;
  takenOverByBot?: boolean;
  consecutiveTimeouts: number;
  token: TokenId;
  color: string;
  cash: number;
  position: number;
  jail: { in: boolean; tries: number };
  cards: HeldCard[];
  bankrupt: boolean;
  leftGame?: boolean;
  usedFastTravelThisTurn?: boolean;
  stats: {
    rentCollected: number;
    rentPaid: number;
    turnsTaken: number;
    bankruptciesCaused: number;
  };
}

export interface OwnedTile {
  owner: string | null;
  level: 0 | 1 | 2 | 3 | 4 | 5;
  mortgaged: boolean;
}

export type Phase =
  | 'TURN_START'
  | 'AWAIT_ROLL'
  | 'RESOLVE_TILE'
  | 'AWAIT_BUY_DECISION'
  | 'AUCTION'
  | 'CARD_CHOICE'
  | 'HACK_CHOICE'
  | 'TRADE_RESPONSE'
  | 'DEBT'
  | 'POST_ACTION'
  | 'GAME_OVER';

export interface DebtState {
  debtor: string;
  creditor: string | 'BANK';
  amount: number;
  reason: string;
  returnPhase: Phase;
  pendingBankQueue?: number[];
  multiCreditors?: Array<{ playerId: string; amount: number }>;
  pendingMoveSteps?: number;
}

export interface AuctionState {
  tileIndex: number;
  highestBid: number;
  highestBidder: string | null;
  passedPlayers: string[];
  activeBidders: string[];
  minIncrement: number;
  returnPhase: Phase;
  remainingQueue?: number[];
}

export type TradeOfferStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired';

export interface TradeOffer {
  id: string;
  version: number;
  from: string;
  to: string;
  offerTiles: number[];
  offerCash: number;
  offerCards: string[];
  requestTiles: number[];
  requestCash: number;
  requestCards: string[];
  counterCount: number;
  status: TradeOfferStatus;
  createdSeq: number;
  createdRound: number;
  createdTurn: number;
  resolvedSeq?: number;
  reason?: string;
  returnPhase?: Phase;
}

export type TradeOfferInput = Omit<
  TradeOffer,
  'id' | 'version' | 'counterCount' | 'status' | 'createdSeq' | 'createdRound' | 'createdTurn' | 'resolvedSeq' | 'reason' | 'returnPhase'
>;

export interface CardChoiceState {
  playerId: string;
  cardId: string;
  kind: 'islandHop' | 'freeLevel';
  options: number[];
  returnPhase: Phase;
}

export interface HackChoiceState {
  playerId: string;
  fee: number;
  returnPhase: Phase;
}

export interface PendingState {
  debt?: DebtState;
  auction?: AuctionState;
  trade?: TradeOffer;
  cardChoice?: CardChoiceState;
  hackChoice?: HackChoiceState;
}

export interface DeckState {
  chance: string[];
  chest: string[];
  chanceDiscard: string[];
  chestDiscard: string[];
}

export type ActiveModifier =
  | {
      id: string;
      kind: 'startup_boom';
      groupId: string;
      roundsLeft: number;
    }
  | {
      id: string;
      kind: 'monsoon_tax';
      roundsLeft: number;
    }
  | {
      id: string;
      kind: 'hack_freeze';
      hackerId: string;
      targetId: string;
      scope: string | number;
      roundsLeft: number;
    }
  | {
      id: string;
      kind: 'hack_siphon';
      hackerId: string;
      targetId: string;
      roundsLeft: number;
    }
  | {
      id: string;
      kind: 'peak_season';
      groupId: string;
      roundsLeft: number;
    };

export interface ZoneLandingRecord {
  round: number;
  playerId: string;
  crowdMultiplier: number;
}

export type LogCategory =
  | 'rent'
  | 'tax'
  | 'card'
  | 'trade'
  | 'auction'
  | 'build'
  | 'mortgage'
  | 'salary'
  | 'event'
  | 'system'
  | 'hack'
  | 'jail';

export interface LogEntry {
  id: number;
  round: number;
  turn: number;
  from: string;
  to: string;
  amount: number;
  category: LogCategory;
  message: string;
}

export interface GameState {
  version: 1;
  map: MapId;
  config: MatchConfig;
  players: PlayerState[];
  tiles: Record<number, OwnedTile>;
  turn: {
    player: string;
    phase: Phase;
    doubles: number;
    round: number;
    turnNumber: number;
    lastRoll: [number, number] | null;
    rolledThisTurn: boolean;
    extraRollPending: boolean;
  };
  pending: PendingState;
  queuedTrades: TradeOffer[];
  /** Independent turn-free pending trade offers */
  activeTrades: TradeOffer[];
  /** Complete resolved trade ledger (accepted, rejected, cancelled, expired) */
  tradeHistory: TradeOffer[];
  tradeSeq: number;
  pool: number;
  decks: DeckState;
  modifiers: ActiveModifier[];
  zoneLandings: Record<string, ZoneLandingRecord[]>;
  supply: { houses: number; hotels: number };
  rng: number;
  log: LogEntry[];
  nextLogId: number;
  lastOwnershipChangeRound: number;
  lastBotTradeRound: Record<string, number>;
  winnerId: string | null;
  winReason: 'last_standing' | 'round_limit' | 'stalemate' | null;
  initialTurnRolls?: Record<string, number>;
  /** Isolated KMITIANS-ONLY chaos engine state; undefined on all original maps */
  kmitChaos?: KmitChaosState;
  /** Isolated IPL Cricket Universe event state; undefined on all other maps */
  iplState?: IplUniverseState;
}

export type CardEffect =
  | { type: 'gain'; amount: number; boomBonus?: number }
  | { type: 'pay'; amount: number }
  | { type: 'payEach'; amount: number }
  | { type: 'collectEach'; amount: number; zoneOnly?: boolean }
  | { type: 'moveTo'; tileIndex: number; collectSalary: boolean }
  | { type: 'moveToHighest'; collectSalary: boolean }
  | { type: 'moveToFirstTransport'; collectSalary: boolean }
  | { type: 'moveToFreeParking' }
  | { type: 'moveBack'; steps: number }
  | { type: 'moveNearest'; kind: 'transport' | 'utility'; multiplier?: number; freeRent?: boolean }
  | { type: 'goToJail' }
  | { type: 'repairs'; perLevel: number; perHotel: number }
  | { type: 'scaled'; metric: 'cashPctGain' | 'cashPctPay' | 'transportsPay' | 'largestGroupGain' | 'monsoonGain' | 'ownedPropsGain' | 'neonPay' | 'neonGain' | 'zoneCrowdGain'; factor: number; min?: number; max?: number }
  | { type: 'hold'; kind: 'gooj' | 'firewall' }
  | { type: 'freeLevel'; fallbackCash: number }
  | { type: 'freeHack'; fallbackCash: number }
  | { type: 'islandHop'; maxSteps: number };

export interface CardDef {
  id: string;
  deck: DeckId;
  title: string;
  text: string;
  effect: CardEffect;
  maps?: MapId[];
}

export type Action =
  | { type: 'ROLL' }
  | { type: 'BUY' }
  | { type: 'DECLINE' }
  | { type: 'END_TURN' }
  | { type: 'TIMEOUT' }
  | { type: 'BID'; player: string; amount: number }
  | { type: 'PASS_BID'; player: string }
  | { type: 'RESOLVE_AUCTION' }
  | { type: 'BUILD'; tile: number }
  | { type: 'SELL'; tile: number }
  | { type: 'MORTGAGE'; tile: number; playerId?: string }
  | { type: 'UNMORTGAGE'; tile: number; playerId?: string }
  | { type: 'PROPOSE_TRADE'; offer: TradeOfferInput }
  | {
      type: 'RESPOND_TRADE';
      tradeId?: string;
      expectedVersion?: number;
      actorId?: string;
      accept: boolean;
      unmortgageTiles?: number[];
      counter?: TradeOfferInput;
    }
  | { type: 'CANCEL_TRADE'; tradeId?: string; actorId?: string }
  | { type: 'PAY_JAIL' }
  | { type: 'USE_CARD'; cardId: string }
  | { type: 'FAST_TRAVEL'; to: number }
  | { type: 'HACK'; target: string; mode: 'freeze' | 'siphon'; scope: number | string }
  | { type: 'DECLINE_HACK' }
  | { type: 'CHOOSE_CARD_OPTION'; tileIndex: number }
  | { type: 'PAY_DEBT' }
  | { type: 'BANKRUPT'; unmortgageTiles?: number[] }
  | { type: 'TAKE_BACK_CONTROL'; playerId: string }
  | { type: 'LEAVE_GAME'; playerId: string };

export type GameEvent =
  | { type: 'DiceRolled'; playerId: string; dice: [number, number]; isDoubles: boolean }
  | { type: 'TokenMoved'; playerId: string; from: number; to: number; path: number[]; teleport: boolean; passedStart: boolean }
  | { type: 'MoneyMoved'; from: string; to: string; amount: number; reason: string; category: LogCategory }
  | { type: 'TileBought'; playerId: string; tileIndex: number; price: number }
  | { type: 'StructureChanged'; playerId: string; tileIndex: number; oldLevel: number; newLevel: number }
  | { type: 'MortgageChanged'; playerId: string; tileIndex: number; mortgaged: boolean }
  | { type: 'CardDrawn'; playerId: string; deck: DeckId; cardId: string; title: string; text: string }
  | { type: 'EventStarted'; kind: string; title: string; description: string; roundsLeft: number }
  | { type: 'HackApplied'; hackerId: string; targetId: string; mode: 'freeze' | 'siphon'; scope: string | number; blockedByFirewall: boolean }
  | { type: 'JailChanged'; playerId: string; inJail: boolean; reason: string }
  | { type: 'AuctionStarted'; tileIndex: number }
  | { type: 'AuctionBid'; playerId: string; amount: number }
  | { type: 'AuctionEnded'; tileIndex: number; winnerId: string | null; price: number }
  | { type: 'TradeProposed'; tradeId: string; from: string; to: string }
  | { type: 'TradeCountered'; tradeId: string; from: string; to: string }
  | { type: 'TradeDeclined'; tradeId: string; from: string; to: string }
  | { type: 'TradeCancelled'; tradeId: string; from: string; to: string; reason?: string }
  | { type: 'TradeCompleted'; tradeId?: string; from: string; to: string }
  | { type: 'DebtEntered'; debtor: string; creditor: string; amount: number; reason: string }
  | { type: 'PlayerBankrupt'; playerId: string; creditor: string }
  | { type: 'PlayerLeft'; playerId: string }
  | { type: 'TurnChanged'; playerId: string; round: number }
  | {
      type: 'ChaosTriggered';
      id: string;
      eventId: string;
      category: KmitChaosCategory;
      tone: KmitChaosTone;
      headline: string;
      title: string;
      description: string;
      effectSummary: string;
      targetPlayerId: string;
    }
  | {
      type: 'IplEventTriggered';
      id: string;
      eventId: string;
      category: IplEventCategory;
      tone: IplEventTone;
      headline: string;
      title: string;
      description: string;
      effectSummary: string;
      targetPlayerId: string;
    }
  | { type: 'GameWon'; winnerId: string; reason: string }
  | { type: 'Error'; message: string };

export interface ActionResult {
  state: GameState;
  events: GameEvent[];
}
