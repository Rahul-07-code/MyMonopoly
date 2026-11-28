import type { MapId } from '../types';
import type { MapMechanics } from './types';
import { metrosMechanics } from './metros';
import { indiaMechanics } from './india';
import { neotokyoMechanics } from './neotokyo';
import { islandMechanics } from './island';
import { kmitMechanics } from './kmit';

const REGISTRY: Record<MapId, MapMechanics> = {
  metros: metrosMechanics,
  india: indiaMechanics,
  neotokyo: neotokyoMechanics,
  island: islandMechanics,
  'kmitians-only': kmitMechanics,
};

export function getMapMechanics(id: MapId): MapMechanics {
  return REGISTRY[id];
}
