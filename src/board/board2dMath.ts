import type { BoardLayoutConfig, MapDefinition } from '../engine/types';

export type BoardSide = 0 | 1 | 2 | 3; // 0=bottom, 1=left, 2=top, 3=right

export interface GridTilePlacement {
  index: number;
  row: number; // 1-indexed CSS Grid row
  col: number; // 1-indexed CSS Grid col
  side: BoardSide;
  isCorner: boolean;
}

export function getEffectiveRatios(
  map: Pick<MapDefinition, 'sideInteriorCount' | 'tileCount'> & { layoutConfig?: Partial<BoardLayoutConfig> }
): { cornerRatio: number; edgeRatio: number } {
  return {
    cornerRatio: map.layoutConfig?.cornerRatio ?? 1.5,
    edgeRatio: map.layoutConfig?.edgeTileRatio ?? 1.0,
  };
}

/**
 * Computes exact CSS Grid (row, col) placement for every tile on a square
 * Monopoly board using the map's own side count / layoutConfig.
 */
export function getTileGridPlacement(
  index: number,
  map: Pick<MapDefinition, 'sideInteriorCount' | 'tileCount'> & { layoutConfig?: Partial<BoardLayoutConfig> }
): GridTilePlacement {
  const n = map.sideInteriorCount;
  const g = map.layoutConfig?.gridSize ?? n + 2;
  const stride = n + 1;
  const idx = ((index % map.tileCount) + map.tileCount) % map.tileCount;
  const side = Math.floor(idx / stride) as BoardSide;
  const offset = idx % stride;

  if (offset === 0) {
    if (side === 0) return { index: idx, row: g, col: g, side: 0, isCorner: true }; // GO (bottom-right)
    if (side === 1) return { index: idx, row: g, col: 1, side: 1, isCorner: true }; // Jail (bottom-left)
    if (side === 2) return { index: idx, row: 1, col: 1, side: 2, isCorner: true }; // Free Parking (top-left)
    return { index: idx, row: 1, col: g, side: 3, isCorner: true }; // Go To Jail (top-right)
  }

  const k = offset; // 1..n
  if (side === 0) return { index: idx, row: g, col: g - k, side: 0, isCorner: false };
  if (side === 1) return { index: idx, row: g - k, col: 1, side: 1, isCorner: false };
  if (side === 2) return { index: idx, row: 1, col: 1 + k, side: 2, isCorner: false };
  return { index: idx, row: 1 + k, col: g, side: 3, isCorner: false };
}

/**
 * Returns percentage (0..100) coordinates matching the map's own
 * `${cornerRatio}fr repeat(N, ${edgeRatio}fr) ${cornerRatio}fr` CSS Grid tracks.
 */
export function getTokenPercentPosition(
  tileIndex: number,
  slotIndex: number,
  totalOnTile: number,
  inJail: boolean,
  isJailTile: boolean,
  map: Pick<MapDefinition, 'sideInteriorCount' | 'tileCount'> & { layoutConfig?: Partial<BoardLayoutConfig> }
): { leftPct: number; topPct: number } {
  const n = map.sideInteriorCount;
  const { cornerRatio: c, edgeRatio: e } = getEffectiveRatios(map);
  const u = c * 2 + n * e; // total board units
  const stride = n + 1;
  const idx = ((tileIndex % map.tileCount) + map.tileCount) % map.tileCount;
  const side = Math.floor(idx / stride) as BoardSide;
  const offset = idx % stride;
  const isCorner = offset === 0;

  let cx = 0;
  let cy = 0;

  if (isCorner) {
    if (side === 0) {
      cx = u - c / 2;
      cy = u - c / 2;
    } else if (side === 1) {
      cx = c / 2;
      cy = u - c / 2;
    } else if (side === 2) {
      cx = c / 2;
      cy = c / 2;
    } else {
      cx = u - c / 2;
      cy = c / 2;
    }
  } else {
    const k = offset - 1; // 0..n-1
    if (side === 0) {
      cx = u - c - e / 2 - k * e;
      cy = u - c / 2;
    } else if (side === 1) {
      cx = c / 2;
      cy = u - c - e / 2 - k * e;
    } else if (side === 2) {
      cx = c + e / 2 + k * e;
      cy = c / 2;
    } else {
      cx = u - c / 2;
      cy = c + e / 2 + k * e;
    }
  }

  let dx = 0;
  let dy = 0;

  if (isJailTile) {
    if (inJail) {
      const col = slotIndex % 3;
      const row = Math.floor(slotIndex / 3);
      dx = totalOnTile <= 1 ? 0.16 : -0.02 + col * 0.22;
      dy = totalOnTile <= 1 ? -0.16 : -0.34 + row * 0.24;
    } else {
      const visiting: [number, number][] = [
        [-0.48, -0.36],
        [-0.48, 0.0],
        [-0.48, 0.36],
        [-0.14, 0.48],
        [0.20, 0.48],
        [0.48, 0.48],
        [-0.48, -0.18],
        [0.02, 0.48],
      ];
      [dx, dy] = visiting[slotIndex % visiting.length];
    }
  } else if (isCorner) {
    if (totalOnTile > 1) {
      const col = slotIndex % 4;
      const row = Math.floor(slotIndex / 4);
      dx = -0.42 + col * 0.28;
      dy = -0.22 + row * 0.44;
    }
  } else {
    // Center tokens neatly in the dedicated middle zone between title and price
    const midBias = 0.08;
    if (side === 0) dy += midBias;
    else if (side === 1) dx -= midBias;
    else if (side === 2) dy -= midBias;
    else dx += midBias;

    if (totalOnTile > 1) {
      const spreadX = [-0.24, 0.24, -0.24, 0.24, 0, -0.24, 0.24, 0];
      const spreadY = [-0.18, -0.18, 0.18, 0.18, 0, -0.32, -0.32, 0.32];
      const ox = spreadX[slotIndex % 8];
      const oy = spreadY[slotIndex % 8];
      if (side === 0 || side === 2) {
        dx += ox * 0.85;
        dy += oy * 1.05;
      } else {
        dx += oy * 1.05;
        dy += ox * 0.85;
      }
    }
  }

  return {
    leftPct: ((cx + dx) / u) * 100,
    topPct: ((cy + dy) / u) * 100,
  };
}
