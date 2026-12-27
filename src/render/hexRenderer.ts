import { RESOURCE_MAP, TERRAIN_MAP } from '../game/catalog';
import { DEFAULT_RULESET } from '../game/ruleset';
import {
  EDGE_CORNER_PAIRS,
  HEX_SIZE,
  axialToPixel,
  getHexCorners,
  getHexesInRadius,
  getNeighborCoord,
  hexKey,
} from '../game/hexMath';
import { computeTileYields } from '../game/mapStore';
import type {
  CameraState,
  EditorTool,
  HexKey,
  HexMapData,
  HexTile,
  MapMode,
  OverlayState,
  RealmOwner,
  StructureType,
} from '../game/types';

export interface RenderOptions {
  map: HexMapData;
  camera: CameraState;
  overlays: OverlayState;
  mapMode: MapMode;
  activeDynastyId: string;
  selectedKey: HexKey | null;
  hoverKey: HexKey | null;
  hoverEdge: number | null;
  activeTool: EditorTool;
  brushRadius: number;
  width: number;
  height: number;
}

function drawCanvasCrest(
  ctx: CanvasRenderingContext2D,
  dynastyId: string,
  color: string,
  borderColor: string,
  x: number,
  y: number,
  scale = 0.52,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Shield path centered near (0,0)
  ctx.beginPath();
  ctx.moveTo(-14, -18);
  ctx.lineTo(14, -18);
  ctx.lineTo(14, 2);
  ctx.quadraticCurveTo(14, 14, 0, 20);
  ctx.quadraticCurveTo(-14, 14, -14, 2);
  ctx.closePath();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(-16, -20, 32, 42);

  const id = dynastyId.toLowerCase();
  ctx.fillStyle = '#f4ebd0';
  ctx.strokeStyle = '#1b1a16';
  ctx.lineWidth = 1.2;

  if (id.includes('valen')) {
    ctx.fillStyle = 'rgba(20,16,20,0.5)';
    ctx.beginPath();
    ctx.moveTo(-16, 10);
    ctx.lineTo(0, -6);
    ctx.lineTo(16, 10);
    ctx.lineTo(16, 22);
    ctx.lineTo(-16, 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4ebd0';
    ctx.fillRect(-6, -5, 12, 12);
    ctx.fillRect(-8, -10, 4, 7);
    ctx.fillRect(4, -10, 4, 7);
  } else if (id.includes('solis') || id.includes('solari')) {
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    ctx.arc(0, -1, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff5cc';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 8, -1 + Math.sin(a) * 8);
      ctx.lineTo(Math.cos(a) * 12, -1 + Math.sin(a) * 12);
      ctx.stroke();
    }
  } else if (id.includes('ironmarch')) {
    ctx.strokeStyle = '#e2edf8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-8, 9);
    ctx.lineTo(8, -9);
    ctx.moveTo(8, 9);
    ctx.lineTo(-8, -9);
    ctx.stroke();
  } else if (id.includes('emerald') || id.includes('voss')) {
    ctx.strokeStyle = '#eefaf2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 9);
    ctx.moveTo(-6, -3);
    ctx.lineTo(6, -3);
    ctx.arc(0, 2, 7, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#f0d9ff';
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.quadraticCurveTo(8, -1, 5, 7);
    ctx.quadraticCurveTo(0, 12, -5, 7);
    ctx.quadraticCurveTo(-8, -1, 0, -11);
    ctx.fill();
  }

  ctx.restore();

  // Metallic shield outline
  ctx.beginPath();
  ctx.moveTo(-14, -18);
  ctx.lineTo(14, -18);
  ctx.lineTo(14, 2);
  ctx.quadraticCurveTo(14, 14, 0, 20);
  ctx.quadraticCurveTo(-14, 14, -14, 2);
  ctx.closePath();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2.8;
  ctx.stroke();

  ctx.restore();
}

function traceHex(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  const corners = getHexCorners(cx, cy, size);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 6; i++) {
    ctx.lineTo(corners[i].x, corners[i].y);
  }
  ctx.closePath();
}

function drawTerrainDetail(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  cx: number,
  cy: number,
  size: number,
  zoom: number,
): void {
  if (zoom < 0.35) return;
  const seed = Math.abs((tile.q * 73856093) ^ (tile.r * 19349663));
  const def = TERRAIN_MAP[tile.terrain];

  ctx.save();
  ctx.translate(cx, cy);
  const s = size * 0.55;

  switch (tile.terrain) {
    case 'deep_water': {
      ctx.strokeStyle = 'rgba(130, 185, 224, 0.16)';
      ctx.lineWidth = Math.max(1, 1.2 / zoom);
      const oy = ((seed % 7) - 3) * 1.4;
      ctx.beginPath();
      ctx.moveTo(-s * 0.65, oy - 3);
      ctx.quadraticCurveTo(-s * 0.32, oy - 7, 0, oy - 3);
      ctx.quadraticCurveTo(s * 0.32, oy + 1, s * 0.65, oy - 3);
      ctx.stroke();
      break;
    }
    case 'coast': {
      ctx.strokeStyle = 'rgba(180, 228, 248, 0.22)';
      ctx.lineWidth = Math.max(1, 1.1 / zoom);
      ctx.beginPath();
      ctx.moveTo(-s * 0.5, 4);
      ctx.quadraticCurveTo(0, -1, s * 0.5, 4);
      ctx.stroke();
      break;
    }
    case 'forest': {
      const trees = [
        { x: -10, y: -4, h: 12 },
        { x: 9, y: -6, h: 13 },
        { x: 0, y: 8, h: 12 },
        { x: -11, y: 9, h: 10 },
        { x: 11, y: 7, h: 10 },
      ];
      for (const tr of trees) {
        if (tile.structure !== 'none' && Math.hypot(tr.x, tr.y) < 11) continue;
        ctx.fillStyle = '#1f3b21';
        ctx.beginPath();
        ctx.moveTo(tr.x, tr.y - tr.h * 0.65);
        ctx.lineTo(tr.x - tr.h * 0.42, tr.y + tr.h * 0.32);
        ctx.lineTo(tr.x + tr.h * 0.42, tr.y + tr.h * 0.32);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = def.accentColor;
        ctx.beginPath();
        ctx.moveTo(tr.x, tr.y - tr.h * 0.65);
        ctx.lineTo(tr.x - tr.h * 0.16, tr.y + tr.h * 0.22);
        ctx.lineTo(tr.x + tr.h * 0.28, tr.y + tr.h * 0.22);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'hills': {
      ctx.strokeStyle = 'rgba(235, 224, 180, 0.35)';
      ctx.fillStyle = 'rgba(70, 62, 42, 0.28)';
      ctx.lineWidth = 1.4;
      const hills = [
        { x: -9, y: 5, r: 9 },
        { x: 8, y: 3, r: 10 },
        { x: 0, y: -4, r: 9 },
      ];
      for (const h of hills) {
        if (tile.structure !== 'none' && Math.hypot(h.x, h.y) < 9) continue;
        ctx.beginPath();
        ctx.arc(h.x, h.y + 4, h.r, Math.PI * 1.12, Math.PI * 1.88);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'mountain': {
      const peaks = [
        { x: -9, y: 8, w: 14, h: 20 },
        { x: 9, y: 9, w: 13, h: 17 },
        { x: 0, y: 11, w: 18, h: 27 },
      ];
      for (const p of peaks) {
        // Dark shadow slope
        ctx.fillStyle = '#484c54';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - p.h);
        ctx.lineTo(p.x - p.w, p.y);
        ctx.lineTo(p.x, p.y);
        ctx.closePath();
        ctx.fill();
        // Lit slope
        ctx.fillStyle = '#7e838c';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - p.h);
        ctx.lineTo(p.x + p.w, p.y);
        ctx.lineTo(p.x, p.y);
        ctx.closePath();
        ctx.fill();
        // Snow cap
        ctx.fillStyle = '#edf2f7';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - p.h);
        ctx.lineTo(p.x - p.w * 0.38, p.y - p.h * 0.58);
        ctx.lineTo(p.x - p.w * 0.1, p.y - p.h * 0.5);
        ctx.lineTo(p.x + p.w * 0.14, p.y - p.h * 0.62);
        ctx.lineTo(p.x + p.w * 0.36, p.y - p.h * 0.56);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'desert': {
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.32)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, -4);
      ctx.quadraticCurveTo(-s * 0.2, -10, s * 0.2, -3);
      ctx.quadraticCurveTo(s * 0.5, 2, s * 0.75, -2);
      ctx.moveTo(-s * 0.6, 10);
      ctx.quadraticCurveTo(0, 4, s * 0.65, 11);
      ctx.stroke();
      break;
    }
    case 'marsh': {
      ctx.fillStyle = 'rgba(32, 74, 84, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-5, 6, 9, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(9, -6, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 160, 112, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-11, 2);
      ctx.lineTo(-12, -5);
      ctx.moveTo(-8, 3);
      ctx.lineTo(-7, -4);
      ctx.moveTo(8, 9);
      ctx.lineTo(9, 2);
      ctx.stroke();
      break;
    }
    case 'grassland':
    case 'plains': {
      if (tile.structure !== 'none') break;
      ctx.strokeStyle =
        tile.terrain === 'grassland' ? 'rgba(190, 230, 130, 0.35)' : 'rgba(235, 222, 130, 0.35)';
      ctx.lineWidth = 1.3;
      const ox = ((seed % 5) - 2) * 3;
      const oy = (((seed >> 3) % 5) - 2) * 2.5;
      ctx.beginPath();
      ctx.moveTo(ox - 5, oy + 4);
      ctx.lineTo(ox - 7, oy - 2);
      ctx.moveTo(ox - 2, oy + 4);
      ctx.lineTo(ox - 2, oy - 3);
      ctx.moveTo(ox + 1, oy + 4);
      ctx.lineTo(ox + 3, oy - 1);
      ctx.stroke();
      break;
    }
    case 'snow': {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.beginPath();
      ctx.arc(-8, -5, 3, 0, Math.PI * 2);
      ctx.arc(9, 5, 2.5, 0, Math.PI * 2);
      ctx.arc(2, -10, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

function drawStructureIcon(
  ctx: CanvasRenderingContext2D,
  structure: StructureType,
  cx: number,
  cy: number,
  scale: number,
): void {
  if (structure === 'none') return;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Soft ground medallion so icons read clearly over every biome
  ctx.fillStyle = 'rgba(12, 16, 22, 0.56)';
  ctx.beginPath();
  ctx.arc(0, 1, 14.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(224, 194, 118, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (structure) {
    case 'castle': {
      ctx.fillStyle = '#d3d8e0';
      ctx.strokeStyle = '#1b212a';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-8, -2, 16, 10);
      ctx.strokeRect(-8, -2, 16, 10);
      // Towers
      ctx.fillRect(-10, -8, 5, 16);
      ctx.strokeRect(-10, -8, 5, 16);
      ctx.fillRect(5, -8, 5, 16);
      ctx.strokeRect(5, -8, 5, 16);
      // Keep roof
      ctx.fillStyle = '#b44334';
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(0, -11);
      ctx.lineTo(4, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gate
      ctx.fillStyle = '#252a32';
      ctx.fillRect(-2.5, 2.5, 5, 5.5);
      break;
    }
    case 'city': {
      ctx.fillStyle = '#dfd0ab';
      ctx.strokeStyle = '#232018';
      ctx.lineWidth = 1.1;
      ctx.fillRect(-9, -3, 6, 10);
      ctx.strokeRect(-9, -3, 6, 10);
      ctx.fillRect(-3, -9, 7, 16);
      ctx.strokeRect(-3, -9, 7, 16);
      ctx.fillRect(4, -2, 5, 9);
      ctx.strokeRect(4, -2, 5, 9);
      ctx.fillStyle = '#b8543d';
      ctx.beginPath();
      ctx.moveTo(-10, -3);
      ctx.lineTo(-6, -8);
      ctx.lineTo(-2, -3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-4, -9);
      ctx.lineTo(0.5, -13);
      ctx.lineTo(5, -9);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'village': {
      ctx.fillStyle = '#c9a67d';
      ctx.strokeStyle = '#241b12';
      ctx.lineWidth = 1.1;
      ctx.fillRect(-8, 1, 7, 6);
      ctx.strokeRect(-8, 1, 7, 6);
      ctx.fillRect(1, -1, 7, 8);
      ctx.strokeRect(1, -1, 7, 8);
      ctx.fillStyle = '#8c4b32';
      ctx.beginPath();
      ctx.moveTo(-9, 1);
      ctx.lineTo(-4.5, -4);
      ctx.lineTo(0, 1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(4.5, -6);
      ctx.lineTo(9, -1);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'farm': {
      // Field rows
      ctx.strokeStyle = '#d9b54a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-9, 5);
      ctx.lineTo(9, 5);
      ctx.moveTo(-8, 8);
      ctx.lineTo(8, 8);
      ctx.stroke();
      // Barn/windmill
      ctx.fillStyle = '#efe2c0';
      ctx.strokeStyle = '#2b2416';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-4, 3);
      ctx.lineTo(-2, -6);
      ctx.lineTo(2, -6);
      ctx.lineTo(4, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Blades
      ctx.strokeStyle = '#e6c26e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.lineTo(6, -2);
      ctx.moveTo(6, -10);
      ctx.lineTo(-6, -2);
      ctx.stroke();
      break;
    }
    case 'mine': {
      ctx.fillStyle = '#6d727c';
      ctx.beginPath();
      ctx.arc(0, 5, 9, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#181c24';
      ctx.beginPath();
      ctx.arc(0, 5, 5.2, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // Timber frame
      ctx.strokeStyle = '#b98952';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-6, 5);
      ctx.lineTo(-6, -2);
      ctx.lineTo(6, -2);
      ctx.lineTo(6, 5);
      ctx.stroke();
      // Gold glint
      ctx.fillStyle = '#f2ca52';
      ctx.beginPath();
      ctx.arc(2.5, 2, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'lumber_mill': {
      ctx.fillStyle = '#8e623a';
      ctx.strokeStyle = '#26180d';
      ctx.lineWidth = 1.1;
      ctx.fillRect(-7, 1, 14, 6);
      ctx.strokeRect(-7, 1, 14, 6);
      ctx.fillStyle = '#63a355';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(-6, -1);
      ctx.lineTo(6, -1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0bf8b';
      ctx.beginPath();
      ctx.arc(-4, 4, 2, 0, Math.PI * 2);
      ctx.arc(0, 4, 2, 0, Math.PI * 2);
      ctx.arc(4, 4, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'market': {
      ctx.fillStyle = '#d9b566';
      ctx.fillRect(-8, 1, 16, 6);
      // Striped awning
      for (let i = -2; i < 2; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#c44536' : '#f4ebd0';
        ctx.fillRect(i * 4.2, -5, 4.2, 6);
      }
      ctx.strokeStyle = '#241c14';
      ctx.lineWidth = 1;
      ctx.strokeRect(-8.4, -5, 16.8, 12);
      // Coin
      ctx.fillStyle = '#ffd55e';
      ctx.beginPath();
      ctx.arc(0, -8.5, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'temple': {
      ctx.fillStyle = '#e4edf2';
      ctx.strokeStyle = '#1e2c36';
      ctx.lineWidth = 1.1;
      ctx.fillRect(-8, 2, 16, 6);
      ctx.strokeRect(-8, 2, 16, 6);
      ctx.fillStyle = '#88c0d0';
      ctx.beginPath();
      ctx.arc(0, 2, 7.2, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#f2ca52';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(0, -11);
      ctx.moveTo(-3, -8.5);
      ctx.lineTo(3, -8.5);
      ctx.stroke();
      break;
    }
    case 'port': {
      ctx.strokeStyle = '#73c6f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(0, 7);
      ctx.moveTo(-5, -4);
      ctx.lineTo(5, -4);
      ctx.arc(0, 1, 7, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -9.2, 2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'watchtower': {
      ctx.fillStyle = '#b4aba0';
      ctx.strokeStyle = '#201e1b';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-4, 8);
      ctx.lineTo(-3, -5);
      ctx.lineTo(3, -5);
      ctx.lineTo(4, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-5, -8, 10, 3.5);
      ctx.strokeRect(-5, -8, 10, 3.5);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, -9.8, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'wonder': {
      ctx.fillStyle = '#f2ca52';
      ctx.strokeStyle = '#332406';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(-4.5, 6);
      ctx.lineTo(4.5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b88d21';
      ctx.fillRect(-8, 6, 16, 3);
      ctx.strokeRect(-8, 6, 16, 3);
      break;
    }
  }

  ctx.restore();
}

/**
 * Finds the largest contiguous hex cluster owned by a set of ownerIds using BFS,
 * so dynamic realm labels always anchor cleanly over the realm's core landmass.
 */
export function getLargestContiguousCluster(
  tiles: Record<HexKey, HexTile>,
  ownerIds: ReadonlySet<string>,
): HexTile[] {
  const visited = new Set<HexKey>();
  let best: HexTile[] = [];

  for (const tile of Object.values(tiles)) {
    if (!tile.ownerId || !ownerIds.has(tile.ownerId) || visited.has(tile.key)) continue;
    const cluster: HexTile[] = [];
    const queue: HexTile[] = [tile];
    visited.add(tile.key);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      cluster.push(curr);
      for (let d = 0; d < 6; d++) {
        const nc = getNeighborCoord(curr.q, curr.r, d);
        const nk = hexKey(nc.q, nc.r);
        if (visited.has(nk)) continue;
        const nt = tiles[nk];
        if (nt && nt.ownerId && ownerIds.has(nt.ownerId)) {
          visited.add(nk);
          queue.push(nt);
        }
      }
    }

    if (cluster.length > best.length) {
      best = cluster;
    }
  }

  return best;
}

export function renderHexMap(ctx: CanvasRenderingContext2D, opts: RenderOptions): void {
  const {
    map,
    camera,
    overlays,
    mapMode,
    activeDynastyId,
    selectedKey,
    hoverKey,
    hoverEdge,
    activeTool,
    brushRadius,
    width,
    height,
  } = opts;

  ctx.save();
  // Deep atmospheric atlas background
  const bg = ctx.createRadialGradient(width * 0.5, height * 0.45, 80, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
  bg.addColorStop(0, '#132436');
  bg.addColorStop(1, '#091119');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  const ownerMap = new Map<string, RealmOwner>();
  for (const o of map.owners) {
    ownerMap.set(o.id, o);
  }

  // Precompute diplomatic sets for quick mapMode tinting
  const allySet = new Set<string>();
  const pactSet = new Set<string>();
  const hostileSet = new Set<string>();
  for (const a of map.alliances ?? []) {
    if (a.dynastyA === activeDynastyId) allySet.add(a.dynastyB);
    if (a.dynastyB === activeDynastyId) allySet.add(a.dynastyA);
  }
  for (const p of map.defensivePacts ?? []) {
    if (p.targetDynastyId === activeDynastyId) {
      for (const m of p.memberDynastyIds) pactSet.add(m);
    }
  }
  for (const g of map.grudges ?? []) {
    if (g.victimDynastyId === activeDynastyId) hostileSet.add(g.offenderDynastyId);
    if (g.offenderDynastyId === activeDynastyId) hostileSet.add(g.victimDynastyId);
  }
  const claimedHexSet = new Set<string>(
    (map.claims ?? []).map((c) => c.hexKey),
  );

  // Visible world rectangle for culling
  const halfW = width / (2 * camera.zoom) + HEX_SIZE * 2;
  const halfH = height / (2 * camera.zoom) + HEX_SIZE * 2;
  const minX = camera.x - halfW;
  const maxX = camera.x + halfW;
  const minY = camera.y - halfH;
  const maxY = camera.y + halfH;

  const visibleTiles: { tile: HexTile; cx: number; cy: number }[] = [];
  for (const tile of Object.values(map.tiles)) {
    const pos = axialToPixel(tile.q, tile.r, HEX_SIZE);
    if (pos.x < minX || pos.x > maxX || pos.y < minY || pos.y > maxY) continue;
    visibleTiles.push({ tile, cx: pos.x, cy: pos.y });
  }

  // Pass 1: Terrain fills, subtle bevels, and biome details
  for (const { tile, cx, cy } of visibleTiles) {
    const def = TERRAIN_MAP[tile.terrain];
    traceHex(ctx, cx, cy, HEX_SIZE + 0.45);
    ctx.fillStyle = def.color;
    ctx.fill();

    // Subtle elevation shading gradient
    if (camera.zoom > 0.32) {
      const shade = ctx.createLinearGradient(cx - HEX_SIZE * 0.6, cy - HEX_SIZE * 0.7, cx + HEX_SIZE * 0.6, cy + HEX_SIZE * 0.7);
      shade.addColorStop(0, 'rgba(255, 250, 230, 0.08)');
      shade.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      ctx.fillStyle = shade;
      ctx.fill();
    }

    // Ownership / Diplomatic / Government / Yield / Threat tint overlay
    if (mapMode === 'yield' && !def.isWater) {
      const y = computeTileYields(tile, map.tiles).total;
      const score = y.food + y.gold + y.production;
      const tint =
        score >= 12
          ? 'rgba(56, 211, 132, 0.58)'
          : score >= 8
            ? 'rgba(226, 188, 68, 0.52)'
            : score >= 5
              ? 'rgba(208, 128, 62, 0.44)'
              : 'rgba(68, 86, 110, 0.42)';
      ctx.fillStyle = tint;
      ctx.fill();
    } else if (tile.ownerId) {
      const owner = ownerMap.get(tile.ownerId);
      if (owner) {
        if (mapMode === 'diplomatic') {
          const dId = owner.dynastyId ?? '';
          const tint =
            dId === activeDynastyId
              ? 'rgba(226, 182, 70, 0.56)'
              : allySet.has(dId)
                ? 'rgba(62, 199, 129, 0.54)'
                : claimedHexSet.has(tile.key) || pactSet.has(dId) || hostileSet.has(dId)
                  ? 'rgba(224, 88, 78, 0.54)'
                  : 'rgba(110, 126, 148, 0.42)';
          ctx.fillStyle = tint;
          ctx.fill();
        } else if (mapMode === 'government') {
          ctx.fillStyle = `${DEFAULT_RULESET.governments[owner.governmentTag].color}88`;
          ctx.fill();
        } else if (mapMode === 'threat') {
          const d = owner.dynastyId ? map.dynasties[owner.dynastyId] : undefined;
          const thr = d?.threat ?? 0;
          const tint =
            thr >= 50
              ? 'rgba(220, 56, 48, 0.62)'
              : thr >= 35
                ? 'rgba(232, 118, 50, 0.56)'
                : thr >= 15
                  ? 'rgba(226, 188, 72, 0.44)'
                  : pactSet.has(owner.dynastyId ?? '')
                    ? 'rgba(116, 168, 224, 0.5)'
                    : 'rgba(78, 96, 116, 0.36)';
          ctx.fillStyle = tint;
          ctx.fill();
        } else if (overlays.ownerTint) {
          ctx.fillStyle = `${owner.color}40`;
          ctx.fill();
        }
      }
    }

    // Subtle grid line
    if (overlays.grid && camera.zoom > 0.25) {
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.32)';
      ctx.lineWidth = Math.max(0.7, 1.1 / camera.zoom);
      ctx.stroke();
    }

    drawTerrainDetail(ctx, tile, cx, cy, HEX_SIZE, camera.zoom);

    // Optional layered tile feature overlay (e.g. wooded hills, wetland plains)
    if (camera.zoom > 0.38 && tile.feature && tile.feature !== 'none') {
      ctx.save();
      ctx.translate(cx, cy);
      if (tile.feature === 'woods') {
        const tufts = [
          { x: -13, y: 10 },
          { x: 13, y: 9 },
        ];
        for (const p of tufts) {
          ctx.fillStyle = '#244d29';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 9);
          ctx.lineTo(p.x - 5, p.y + 3);
          ctx.lineTo(p.x + 5, p.y + 3);
          ctx.closePath();
          ctx.fill();
        }
      } else if (tile.feature === 'wetland') {
        ctx.fillStyle = 'rgba(42, 118, 128, 0.42)';
        ctx.beginPath();
        ctx.ellipse(-10, 12, 6, 2.5, 0, 0, Math.PI * 2);
        ctx.ellipse(11, 11, 5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Pass 2: Coastline foam where water meets land
  if (camera.zoom > 0.35) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(210, 240, 255, 0.35)';
    ctx.lineWidth = Math.max(1.4, 2.2 / Math.sqrt(camera.zoom));
    for (const { tile, cx, cy } of visibleTiles) {
      if (!TERRAIN_MAP[tile.terrain].isWater) continue;
      const corners = getHexCorners(cx, cy, HEX_SIZE - 0.8);
      for (let d = 0; d < 6; d++) {
        const nc = getNeighborCoord(tile.q, tile.r, d);
        const nt = map.tiles[hexKey(nc.q, nc.r)];
        if (nt && !TERRAIN_MAP[nt.terrain].isWater) {
          const [c0, c1] = EDGE_CORNER_PAIRS[d];
          ctx.beginPath();
          ctx.moveTo(corners[c0].x, corners[c0].y);
          ctx.lineTo(corners[c1].x, corners[c1].y);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Pass 3: Rivers on hex edges
  if (overlays.rivers) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const { tile, cx, cy } of visibleTiles) {
      if (tile.riverEdges.length === 0) continue;
      const corners = getHexCorners(cx, cy, HEX_SIZE);
      for (const edge of tile.riverEdges) {
        const [c0, c1] = EDGE_CORNER_PAIRS[edge];
        ctx.strokeStyle = '#1b4f78';
        ctx.lineWidth = Math.max(3, 5.2 / Math.sqrt(Math.max(0.5, camera.zoom)));
        ctx.beginPath();
        ctx.moveTo(corners[c0].x, corners[c0].y);
        ctx.lineTo(corners[c1].x, corners[c1].y);
        ctx.stroke();

        ctx.strokeStyle = '#5eb6e6';
        ctx.lineWidth = Math.max(1.6, 2.8 / Math.sqrt(Math.max(0.5, camera.zoom)));
        ctx.beginPath();
        ctx.moveTo(corners[c0].x, corners[c0].y);
        ctx.lineTo(corners[c1].x, corners[c1].y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Pass 4: Outer-only Realm Borders (Civ / CK3 style!)
  if (overlays.borders) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const { tile, cx, cy } of visibleTiles) {
      if (!tile.ownerId) continue;
      const owner = ownerMap.get(tile.ownerId);
      if (!owner) continue;
      const corners = getHexCorners(cx, cy, HEX_SIZE - 1.4);
      for (let d = 0; d < 6; d++) {
        const nc = getNeighborCoord(tile.q, tile.r, d);
        const nt = map.tiles[hexKey(nc.q, nc.r)];
        if (!nt || nt.ownerId !== tile.ownerId) {
          const [c0, c1] = EDGE_CORNER_PAIRS[d];
          // Outer dark casing for crisp legibility
          ctx.strokeStyle = 'rgba(10, 12, 16, 0.72)';
          ctx.lineWidth = 5.4;
          ctx.beginPath();
          ctx.moveTo(corners[c0].x, corners[c0].y);
          ctx.lineTo(corners[c1].x, corners[c1].y);
          ctx.stroke();
          // House color border (dashed highlight for coalition members in threat mode)
          if (mapMode === 'threat' && owner.dynastyId && pactSet.has(owner.dynastyId)) {
            ctx.setLineDash([7, 5]);
            ctx.strokeStyle = '#73c6f0';
            ctx.lineWidth = 3.4;
          } else {
            ctx.setLineDash([]);
            ctx.strokeStyle = owner.borderColor;
            ctx.lineWidth = mapMode === 'terrain' ? 3 : 3.6;
          }
          ctx.beginPath();
          ctx.moveTo(corners[c0].x, corners[c0].y);
          ctx.lineTo(corners[c1].x, corners[c1].y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }
    ctx.restore();
  }

  // Pass 5: Structures, Resources, Yields, Coords, Holding Names
  for (const { tile, cx, cy } of visibleTiles) {
    if (overlays.structures && tile.structure !== 'none' && camera.zoom > 0.34) {
      const sScale = Math.min(1.08, Math.max(0.75, 0.94));
      drawStructureIcon(ctx, tile.structure, cx, cy - (overlays.yields ? 4 : 1), sScale);
    }

    // Capital / major holding heraldic crest overlay directly on map
    if (
      tile.ownerId &&
      (tile.structure === 'castle' || tile.structure === 'city' || tile.structure === 'temple' || tile.structure === 'wonder') &&
      camera.zoom > 0.45
    ) {
      const owner = ownerMap.get(tile.ownerId);
      if (owner) {
        drawCanvasCrest(
          ctx,
          owner.dynastyId ?? owner.id,
          owner.color,
          owner.borderColor,
          cx - HEX_SIZE * 0.46,
          cy - HEX_SIZE * 0.36,
          0.44,
        );
      }
    }

    // Active Claim diamond marker
    if (claimedHexSet.has(tile.key) && camera.zoom > 0.4) {
      ctx.save();
      ctx.translate(cx + HEX_SIZE * 0.46, cy + HEX_SIZE * 0.02);
      ctx.fillStyle = '#e0584e';
      ctx.strokeStyle = '#ffe5e3';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (overlays.resources && tile.resource !== 'none' && camera.zoom > 0.52) {
      const res = RESOURCE_MAP[tile.resource];
      const rx = cx + HEX_SIZE * 0.44;
      const ry = cy - HEX_SIZE * 0.38;
      ctx.fillStyle = 'rgba(12, 16, 22, 0.88)';
      ctx.beginPath();
      ctx.arc(rx, ry, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = res.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = res.color;
      ctx.font = '700 6.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(res.shortCode.slice(0, 1), rx, ry + 0.3);
    }

    if (overlays.yields && camera.zoom > 0.58) {
      const y = computeTileYields(tile, map.tiles).total;
      const items: { val: number; color: string }[] = [];
      if (y.food > 0) items.push({ val: y.food, color: '#7dd86d' });
      if (y.gold > 0) items.push({ val: y.gold, color: '#f5cb54' });
      if (y.production > 0) items.push({ val: y.production, color: '#e6914c' });
      if (y.defense > 0 && tile.structure !== 'none') items.push({ val: y.defense, color: '#9ec5e6' });

      if (items.length > 0) {
        const pillW = items.length * 14 + 6;
        const py = cy + HEX_SIZE * 0.44;
        ctx.fillStyle = 'rgba(10, 14, 20, 0.78)';
        ctx.beginPath();
        ctx.roundRect(cx - pillW / 2, py - 6.5, pillW, 13, 6);
        ctx.fill();
        ctx.font = '700 8.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        items.forEach((it, idx) => {
          const ix = cx - ((items.length - 1) * 14) / 2 + idx * 14;
          ctx.fillStyle = it.color;
          ctx.fillText(String(it.val), ix, py + 0.3);
        });
      }
    }

    if (overlays.coords && camera.zoom > 0.52) {
      ctx.fillStyle = 'rgba(244, 240, 224, 0.85)';
      ctx.font = '600 8px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${tile.q},${tile.r}`, cx, cy - HEX_SIZE * 0.58);
    }

    // Holding name banner for named capital/settlement tiles
    if (tile.name && !overlays.coords && camera.zoom > 0.62 && tile.structure !== 'none') {
      const ny = cy - HEX_SIZE * 0.6;
      ctx.font = '700 8.5px Georgia, serif';
      const tw = ctx.measureText(tile.name).width;
      ctx.fillStyle = 'rgba(12, 16, 22, 0.76)';
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2 - 5, ny - 6, tw + 10, 12, 4);
      ctx.fill();
      ctx.fillStyle = '#f1dfb0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tile.name, cx, ny + 0.3);
    }
  }

  // Pass 5b: Dynamic Dynasty Labels anchored to largest contiguous hex cluster (BFS)
  if (camera.zoom < 1.38) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const dyn of Object.values(map.dynasties)) {
      const ownerIds = new Set(map.owners.filter((o) => o.dynastyId === dyn.id).map((o) => o.id));
      if (ownerIds.size === 0) continue;
      const cluster = getLargestContiguousCluster(map.tiles, ownerIds);
      if (cluster.length < 2) continue;

      let sx = 0;
      let sy = 0;
      for (const ct of cluster) {
        const p = axialToPixel(ct.q, ct.r, HEX_SIZE);
        sx += p.x;
        sy += p.y;
      }
      const lx = sx / cluster.length;
      const ly = sy / cluster.length;
      const fontSize = Math.round(Math.min(28, Math.max(13, 10 + Math.sqrt(cluster.length) * 3.1)));
      const label = dyn.name.toUpperCase();

      ctx.font = `700 ${fontSize}px Georgia, serif`;
      ctx.lineWidth = Math.max(3, fontSize * 0.22);
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.86)';
      ctx.strokeText(label, lx, ly);
      ctx.fillStyle = mapMode === 'terrain' ? 'rgba(255, 244, 210, 0.72)' : 'rgba(255, 248, 224, 0.94)';
      ctx.fillText(label, lx, ly);
    }
    ctx.restore();
  }

  // Pass 6: Hover / Brush Preview
  if (hoverKey && map.tiles[hoverKey]) {
    const hoverTile = map.tiles[hoverKey];
    if (activeTool === 'paint' || activeTool === 'erase') {
      const brushCoords = getHexesInRadius(hoverTile.q, hoverTile.r, brushRadius);
      for (const bc of brushCoords) {
        const bt = map.tiles[hexKey(bc.q, bc.r)];
        if (!bt) continue;
        const pos = axialToPixel(bt.q, bt.r, HEX_SIZE);
        traceHex(ctx, pos.x, pos.y, HEX_SIZE - 1);
        ctx.fillStyle = activeTool === 'erase' ? 'rgba(230, 80, 70, 0.2)' : 'rgba(240, 200, 100, 0.16)';
        ctx.fill();
        ctx.strokeStyle = activeTool === 'erase' ? '#ff796b' : '#f2ca52';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (activeTool === 'river' && hoverEdge !== null) {
      const pos = axialToPixel(hoverTile.q, hoverTile.r, HEX_SIZE);
      const corners = getHexCorners(pos.x, pos.y, HEX_SIZE);
      const [c0, c1] = EDGE_CORNER_PAIRS[hoverEdge];
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(corners[c0].x, corners[c0].y);
      ctx.lineTo(corners[c1].x, corners[c1].y);
      ctx.stroke();
    } else {
      const pos = axialToPixel(hoverTile.q, hoverTile.r, HEX_SIZE);
      traceHex(ctx, pos.x, pos.y, HEX_SIZE - 1);
      ctx.strokeStyle = 'rgba(255, 236, 179, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
  }

  // Pass 7: Selected Tile Highlight
  if (selectedKey && map.tiles[selectedKey]) {
    const selTile = map.tiles[selectedKey];
    const pos = axialToPixel(selTile.q, selTile.r, HEX_SIZE);
    traceHex(ctx, pos.x, pos.y, HEX_SIZE - 1);
    ctx.strokeStyle = '#ffe28a';
    ctx.lineWidth = 3.2;
    ctx.shadowColor = 'rgba(242, 202, 82, 0.7)';
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}
