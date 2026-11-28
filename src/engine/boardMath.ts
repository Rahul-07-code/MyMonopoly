import type { MapDefinition } from './types';

export interface TileTransform {
  index: number;
  x: number;
  z: number;
  yaw: number;
  width: number;
  depth: number;
  isCorner: boolean;
  side: 0 | 1 | 2 | 3; // 0=bottom, 1=left, 2=top, 3=right
  innerDirX: number;
  innerDirZ: number;
}

export interface BoardDimensions {
  outerSize: number;
  innerSize: number;
  halfOuter: number;
  halfInner: number;
  tileWidth: number;
  tileDepth: number;
  cornerSize: number;
  sideStride: number;
}

const TILE_W = 1.0;
const TILE_D = 1.5;
const CORNER = 1.5;

export function getBoardDimensions(map: Pick<MapDefinition, 'sideInteriorCount'>): BoardDimensions {
  const n = map.sideInteriorCount;
  const innerSize = n * TILE_W;
  const outerSize = innerSize + CORNER * 2;
  return {
    outerSize,
    innerSize,
    halfOuter: outerSize / 2,
    halfInner: innerSize / 2,
    tileWidth: TILE_W,
    tileDepth: TILE_D,
    cornerSize: CORNER,
    sideStride: n + 1,
  };
}

/**
 * Pure function tileTransform(index, map) (Section 9.1):
 * - Interior tile: 1.0 wide x 1.5 deep; Corner: 1.5 x 1.5
 * - START (index 0) sits at bottom-right (+X, +Z)
 * - Play runs counter-clockwise? Wait: standard tabletop bottom-right going left along bottom,
 *   up along left, right along top, down along right is clockwise from above (or counter-clockwise
 *   in screen coordinates when START is bottom-right: bottom-right -> bottom-left -> top-left -> top-right).
 *   Let's check:
 *   Index 0: Bottom-Right corner (+half, +half)
 *   Index 1..N: Bottom edge moving from right (+X) to left (-X), facing inward (-Z)
 *   Index N+1: Bottom-Left corner (-half, +half) — Jail
 *   Index N+2..2N+1: Left edge moving from bottom (+Z) to top (-Z), facing inward (+X)
 *   Index 2N+2: Top-Left corner (-half, -half) — Free Parking
 *   Index 2N+3..3N+2: Top edge moving from left (-X) to right (+X), facing inward (+Z)
 *   Index 3N+3: Top-Right corner (+half, -half) — Go To Jail
 *   Index 3N+4..4N+3: Right edge moving from top (-Z) to bottom (+Z), facing inward (-X)
 */
export function tileTransform(
  index: number,
  map: Pick<MapDefinition, 'sideInteriorCount' | 'tileCount'>
): TileTransform {
  const n = map.sideInteriorCount;
  const stride = n + 1;
  const idx = ((index % map.tileCount) + map.tileCount) % map.tileCount;
  const dim = getBoardDimensions(map);
  const edgeCenter = dim.halfInner + CORNER / 2;

  const side = Math.floor(idx / stride) as 0 | 1 | 2 | 3;
  const offset = idx % stride;

  if (offset === 0) {
    // Corners
    if (side === 0) {
      // Bottom-right (START)
      return {
        index: idx,
        x: edgeCenter,
        z: edgeCenter,
        yaw: 0,
        width: CORNER,
        depth: CORNER,
        isCorner: true,
        side: 0,
        innerDirX: -0.707,
        innerDirZ: -0.707,
      };
    }
    if (side === 1) {
      // Bottom-left (Jail)
      return {
        index: idx,
        x: -edgeCenter,
        z: edgeCenter,
        yaw: -Math.PI / 2,
        width: CORNER,
        depth: CORNER,
        isCorner: true,
        side: 1,
        innerDirX: 0.707,
        innerDirZ: -0.707,
      };
    }
    if (side === 2) {
      // Top-left (Free Parking)
      return {
        index: idx,
        x: -edgeCenter,
        z: -edgeCenter,
        yaw: Math.PI,
        width: CORNER,
        depth: CORNER,
        isCorner: true,
        side: 2,
        innerDirX: 0.707,
        innerDirZ: 0.707,
      };
    }
    // Top-right (Go To Jail)
    return {
      index: idx,
      x: edgeCenter,
      z: -edgeCenter,
      yaw: Math.PI / 2,
      width: CORNER,
      depth: CORNER,
      isCorner: true,
      side: 3,
      innerDirX: -0.707,
      innerDirZ: 0.707,
    };
  }

  // Interior tiles (offset 1..n)
  const k = offset - 1; // 0..n-1
  const spanCoord = dim.halfInner - TILE_W / 2 - k * TILE_W;

  if (side === 0) {
    // Bottom side: right to left
    return {
      index: idx,
      x: spanCoord,
      z: edgeCenter,
      yaw: 0,
      width: TILE_W,
      depth: TILE_D,
      isCorner: false,
      side: 0,
      innerDirX: 0,
      innerDirZ: -1,
    };
  }
  if (side === 1) {
    // Left side: bottom to top
    return {
      index: idx,
      x: -edgeCenter,
      z: spanCoord,
      yaw: -Math.PI / 2,
      width: TILE_W,
      depth: TILE_D,
      isCorner: false,
      side: 1,
      innerDirX: 1,
      innerDirZ: 0,
    };
  }
  if (side === 2) {
    // Top side: left to right
    return {
      index: idx,
      x: -spanCoord,
      z: -edgeCenter,
      yaw: Math.PI,
      width: TILE_W,
      depth: TILE_D,
      isCorner: false,
      side: 2,
      innerDirX: 0,
      innerDirZ: 1,
    };
  }
  // Right side: top to bottom
  return {
    index: idx,
    x: edgeCenter,
    z: -spanCoord,
    yaw: Math.PI / 2,
    width: TILE_W,
    depth: TILE_D,
    isCorner: false,
    side: 3,
    innerDirX: -1,
    innerDirZ: 0,
  };
}

/**
 * Returns deterministic non-overlapping world (x, z) for a token by playerIndex (0..7)
 * on any tile, with distinct Jail (in-jail vs just-visiting) zones (FR-3D-09).
 */
export function tokenSlotPosition(
  tileIndex: number,
  playerIndex: number,
  inJail: boolean,
  isJailTile: boolean,
  map: Pick<MapDefinition, 'sideInteriorCount' | 'tileCount'>
): { x: number; z: number } {
  const tf = tileTransform(tileIndex, map);
  const slot = playerIndex % 8;

  // Local coordinates before yaw rotation: local X along tile width, local Z toward outer edge (+) / inner edge (-)
  let lx = 0;
  let lz = 0;

  if (isJailTile) {
    if (inJail) {
      // Inner-right cell box of the jail corner
      const col = slot % 4;
      const row = Math.floor(slot / 4);
      lx = -0.15 + col * 0.24;
      lz = -0.42 + row * 0.28;
    } else {
      // Just visiting L-shaped outer walkway (bottom and left)
      const visitingCoords: [number, number][] = [
        [-0.52, -0.45],
        [-0.52, -0.15],
        [-0.52, 0.15],
        [-0.52, 0.48],
        [-0.22, 0.52],
        [0.06, 0.52],
        [0.32, 0.52],
        [0.54, 0.52],
      ];
      [lx, lz] = visitingCoords[slot];
    }
  } else if (tf.isCorner) {
    // 4x2 grid nicely inside 1.5x1.5 corner
    const col = slot % 4;
    const row = Math.floor(slot / 4);
    lx = -0.42 + col * 0.28;
    lz = -0.22 + row * 0.44;
  } else {
    // Interior tile 1.0 wide x 1.5 deep: keep buildings along inner band (lz ~ -0.58)
    // Place tokens in a 4x2 grid in the lower/middle portion (lz in [-0.15, +0.50])
    const col = slot % 4;
    const row = Math.floor(slot / 4);
    lx = -0.34 + col * 0.225;
    lz = 0.04 + row * 0.36;
  }

  const cos = Math.cos(tf.yaw);
  const sin = Math.sin(tf.yaw);
  const wx = tf.x + lx * cos + lz * sin;
  const wz = tf.z - lx * sin + lz * cos;
  return { x: wx, z: wz };
}

/**
 * Returns local-to-world position for building level slots (1..4 small units or 1 large unit)
 * along the inner color-band edge of an interior property tile.
 */
export function buildingSlotPosition(
  tileIndex: number,
  slotIndex: number,
  isHotel: boolean,
  map: Pick<MapDefinition, 'sideInteriorCount' | 'tileCount'>
): { x: number; z: number; yaw: number } {
  const tf = tileTransform(tileIndex, map);
  const lz = -0.56;
  const lx = isHotel ? 0 : -0.33 + slotIndex * 0.22;

  const cos = Math.cos(tf.yaw);
  const sin = Math.sin(tf.yaw);
  return {
    x: tf.x + lx * cos + lz * sin,
    z: tf.z - lx * sin + lz * cos,
    yaw: tf.yaw,
  };
}
