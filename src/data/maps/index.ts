import type { MapDefinition, MapId } from '../../engine/types';
import { MAP_METROS } from './metros';
import { MAP_INDIA } from './india';
import { MAP_NEOTOKYO } from './neotokyo';
import { MAP_ISLAND } from './island';
import { MAP_KMITIANS_ONLY } from '../../kmit/kmitMapConfig';
import { MAP_IPL_CRICKET } from '../../ipl/iplMapConfig';

export const MAPS: Record<MapId, MapDefinition> = {
  metros: MAP_METROS,
  india: MAP_INDIA,
  neotokyo: MAP_NEOTOKYO,
  island: MAP_ISLAND,
  'kmitians-only': MAP_KMITIANS_ONLY,
  'ipl-cricket-universe': MAP_IPL_CRICKET,
};

export const MAP_LIST: MapDefinition[] = [
  MAP_METROS,
  MAP_INDIA,
  MAP_NEOTOKYO,
  MAP_ISLAND,
  MAP_KMITIANS_ONLY,
  MAP_IPL_CRICKET,
];

export function getMapById(id: MapId): MapDefinition {
  return MAPS[id];
}
