import type { GameEvent, GameState, Tile } from '../types';

export interface RentModifyContext {
  state: GameState;
  tile: Tile;
  payerId: string;
  ownerId: string;
  baseRent: number;
}

export interface RentModifyResult {
  rent: number;
  siphonTo?: string;
  siphonAmount?: number;
  note?: string;
  consumeSiphonId?: string;
}

export interface LandContext {
  state: GameState;
  playerId: string;
  tile: Tile;
  events: GameEvent[];
}

export interface BuyContext {
  state: GameState;
  playerId: string;
  tile: Tile;
  events: GameEvent[];
}

export interface RoundEndContext {
  state: GameState;
  events: GameEvent[];
}

export interface MapMechanics {
  modifyRent(ctx: RentModifyContext): RentModifyResult;
  onLand(ctx: LandContext): { interceptPhase?: 'HACK_CHOICE' | 'POST_ACTION' | 'DEBT' };
  onBuy?(ctx: BuyContext): void;
  onRoundEnd(ctx: RoundEndContext): void;
}
