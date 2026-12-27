import type { HexKey } from './types';

export interface AxialCoord {
  q: number;
  r: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Standard base hex radius in world pixels at zoom = 1. */
export const HEX_SIZE = 42;

const SQRT3 = Math.sqrt(3);

/**
 * Pointy-top axial directions (0..5), ordered clockwise starting East.
 * Edge `i` lies between corner `(i + 5) % 6` and corner `i` — wait, let's keep
 * exact corner-to-edge alignment explicit via EDGE_CORNER_PAIRS below.
 */
export const HEX_DIRECTIONS: readonly AxialCoord[] = [
  { q: 1, r: 0 }, // 0: E
  { q: 0, r: 1 }, // 1: SE
  { q: -1, r: 1 }, // 2: SW
  { q: -1, r: 0 }, // 3: W
  { q: 0, r: -1 }, // 4: NW
  { q: 1, r: -1 }, // 5: NE
];

/**
 * For pointy-top hex corners starting at angle -30 deg (NE=0, E=1? Let's compute):
 * Corner k angle = 60 * k - 30 degrees (in standard canvas Y-down coordinates):
 *   k = 0: -30° (upper-right)
 *   k = 1:  30° (lower-right)
 *   k = 2:  90° (bottom)
 *   k = 3: 150° (lower-left)
 *   k = 4: 210° (upper-left)
 *   k = 5: 270° (top)
 * Therefore, edge facing direction d connects:
 *   d = 0 (E,  0°)   -> corners 0, 1
 *   d = 1 (SE, 60°)  -> corners 1, 2
 *   d = 2 (SW, 120°) -> corners 2, 3
 *   d = 3 (W,  180°) -> corners 3, 4
 *   d = 4 (NW, 240°) -> corners 4, 5
 *   d = 5 (NE, 300°) -> corners 5, 0
 */
export const EDGE_CORNER_PAIRS: readonly (readonly [number, number])[] = [
  [0, 1], // 0: E
  [1, 2], // 1: SE
  [2, 3], // 2: SW
  [3, 4], // 3: W
  [4, 5], // 4: NW
  [5, 0], // 5: NE
];

export const UNIT_CORNERS: readonly Point[] = Array.from({ length: 6 }, (_, i) => {
  const angleRad = ((60 * i - 30) * Math.PI) / 180;
  return { x: Math.cos(angleRad), y: Math.sin(angleRad) };
});

export function hexKey(q: number, r: number): HexKey {
  return `${q},${r}`;
}

export function parseHexKey(key: HexKey): AxialCoord {
  const [qStr, rStr] = key.split(',');
  return { q: Number(qStr), r: Number(rStr) };
}

/** Converts pointy-top axial (q, r) to world pixel coordinates. */
export function axialToPixel(q: number, r: number, size: number = HEX_SIZE): Point {
  return {
    x: size * (SQRT3 * q + (SQRT3 / 2) * r),
    y: size * ((3 / 2) * r),
  };
}

/** Converts world pixel coordinates to the nearest pointy-top axial (q, r). */
export function pixelToAxial(x: number, y: number, size: number = HEX_SIZE): AxialCoord {
  const q = ((SQRT3 / 3) * x - (1 / 3) * y) / size;
  const r = ((2 / 3) * y) / size;
  return axialRound(q, r);
}

export function axialRound(q: number, r: number): AxialCoord {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);

  const qDiff = Math.abs(rq - q);
  const rDiff = Math.abs(rr - r);
  const sDiff = Math.abs(rs - s);

  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  }
  return { q: rq, r: rr };
}

export function getNeighborCoord(q: number, r: number, direction: number): AxialCoord {
  const dir = HEX_DIRECTIONS[((direction % 6) + 6) % 6];
  return { q: q + dir.q, r: r + dir.r };
}

export function getOppositeDirection(direction: number): number {
  return (direction + 3) % 6;
}

export function getNeighborCoords(q: number, r: number): AxialCoord[] {
  return HEX_DIRECTIONS.map((d) => ({ q: q + d.q, r: r + d.r }));
}

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

/** Returns all axial coordinates within `radius` steps (inclusive) of center. */
export function getHexesInRadius(centerQ: number, centerR: number, radius: number): AxialCoord[] {
  const results: AxialCoord[] = [];
  for (let dq = -radius; dq <= radius; dq++) {
    const rMin = Math.max(-radius, -dq - radius);
    const rMax = Math.min(radius, -dq + radius);
    for (let dr = rMin; dr <= rMax; dr++) {
      results.push({ q: centerQ + dq, r: centerR + dr });
    }
  }
  return results;
}

/** Convert odd-r offset (col, row) to axial (q, r) for clean rectangular map bounds. */
export function offsetToAxial(col: number, row: number): AxialCoord {
  const q = col - (row - (row & 1)) / 2;
  const r = row;
  return { q, r };
}

export function getHexCorners(centerX: number, centerY: number, size: number = HEX_SIZE): Point[] {
  return UNIT_CORNERS.map((u) => ({
    x: centerX + u.x * size,
    y: centerY + u.y * size,
  }));
}

/** Determine which edge index (0..5) of a hex is closest to a world point. */
export function getNearestEdge(centerX: number, centerY: number, worldX: number, worldY: number): number {
  const dx = worldX - centerX;
  const dy = worldY - centerY;
  let angle = Math.atan2(dy, dx); // -PI..PI, 0 = East
  if (angle < 0) angle += Math.PI * 2;
  // Direction 0 is 0 deg, 1 is 60 deg, ..., 5 is 300 deg
  const sector = Math.round(angle / (Math.PI / 3)) % 6;
  return sector;
}
