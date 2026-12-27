import { DEFAULT_OWNERS, RESOURCE_LIST, TERRAIN_MAP } from './catalog';
import { seedInitialOpinions } from './diplomacy';
import { seedDynasticData } from './dynastyData';
import {
  getNeighborCoord,
  getOppositeDirection,
  hexDistance,
  hexKey,
  offsetToAxial,
} from './hexMath';
import { CURRENT_SCHEMA_VERSION, type HexKey, type HexMapData, type HexTile, type ResourceType, type TerrainType } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq, seed + i * 977);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function pickTerrain(elev: number, moisture: number, latitude: number): TerrainType {
  if (elev < 0.34) return 'deep_water';
  if (elev < 0.42) return 'coast';
  if (elev > 0.80) return 'mountain';
  if (latitude > 0.78 && elev > 0.48) return 'snow';
  if (elev > 0.68) return 'hills';
  if (moisture < 0.28 && latitude < 0.65) return 'desert';
  if (moisture > 0.72 && elev < 0.52) return 'marsh';
  if (moisture > 0.56) return 'forest';
  if (moisture > 0.40) return 'grassland';
  return 'plains';
}

function pickResource(terrain: TerrainType, rng: () => number): ResourceType {
  if (terrain === 'deep_water' || terrain === 'snow') return 'none';
  if (rng() > 0.24) return 'none';

  const candidates = RESOURCE_LIST.filter(
    (r) => r.id !== 'none' && r.preferredTerrains.includes(terrain),
  );
  if (candidates.length === 0) return 'none';
  return candidates[Math.floor(rng() * candidates.length)].id;
}

const REGION_CULTURE_BY_OWNER: Record<string, { culture: string; faith: string }> = {
  house_valen: { culture: 'Valenic', faith: 'Solar Order' },
  crown_solis: { culture: 'Solari', faith: 'Solar Order' },
  ironmarch: { culture: 'Northmarch', faith: 'Iron Ancestors' },
  emerald_reach: { culture: 'Verdant', faith: 'Tidekeepers' },
  ashen_see: { culture: 'Ashborn', faith: 'Ashen Rite' },
};

const SETTLEMENT_PREFIXES = [
  'High',
  'Oaken',
  'Silver',
  'Amber',
  'Raven',
  'Storm',
  'Golden',
  'Thorn',
  'Iron',
  'Bright',
  'Mist',
  'Sun',
  'Alder',
  'Stone',
];

const SETTLEMENT_SUFFIXES = [
  'hold',
  'vale',
  'ford',
  'haven',
  'watch',
  'keep',
  'stead',
  'spire',
  'field',
  'crest',
  'marsh',
  'reach',
  'brook',
  'gate',
];

function randomHoldingName(rng: () => number): string {
  const p = SETTLEMENT_PREFIXES[Math.floor(rng() * SETTLEMENT_PREFIXES.length)];
  const s = SETTLEMENT_SUFFIXES[Math.floor(rng() * SETTLEMENT_SUFFIXES.length)];
  return `${p}${s}`;
}

export function generateHexMap(width: number, height: number, seed: number): HexMapData {
  const rng = mulberry32(seed);
  const tiles: Record<HexKey, HexTile> = {};
  const owners = DEFAULT_OWNERS.map((o) => ({ ...o }));

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const { q, r } = offsetToAxial(col, row);
      const key = hexKey(q, r);

      const nx = col / width;
      const ny = row / height;

      // Soft island falloff so continents stay centered with water margins
      const dx = (nx - 0.5) * 2;
      const dy = (ny - 0.5) * 2;
      const radial = Math.sqrt(dx * dx + dy * dy);
      const edgeMask = clamp(1 - Math.pow(radial, 2.2) * 0.62, 0.08, 1);

      const elevNoise = fbm(nx * 4.2 + 1.3, ny * 4.2 + 2.1, seed, 4);
      const elev = clamp(elevNoise * edgeMask * 1.24, 0, 1);
      const moisture = fbm(nx * 3.8 + 11.7, ny * 3.8 + 7.4, seed + 551, 3);
      const latitude = Math.abs(ny - 0.5) * 2;

      const terrain = pickTerrain(elev, moisture, latitude);
      const def = TERRAIN_MAP[terrain];
      const resource = pickResource(terrain, rng);

      const fertility = clamp(
        Math.round(def.baseFertility + (moisture - 0.5) * 28 + (rng() - 0.5) * 14),
        0,
        100,
      );
      const wealth = clamp(
        Math.round(def.baseWealth + (resource === 'none' ? 0 : 18) + (rng() - 0.5) * 16),
        0,
        100,
      );

      tiles[key] = {
        key,
        q,
        r,
        terrain,
        elevation: clamp(Math.round(elev * 100), 0, 100),
        fertility,
        wealth,
        development: def.isWater ? 0 : clamp(Math.round(8 + rng() * 14), 0, 100),
        fortLevel: 0,
        resource,
        structure: 'none',
        ownerId: null,
        riverEdges: [],
        name: '',
        culture: 'Unsettled',
        faith: 'Old Roots',
        titleId: null,
        notes: '',
      };
    }
  }

  // Carve a few simple rivers flowing downhill from high land toward water
  const allTiles = Object.values(tiles);
  const riverSources = allTiles
    .filter((t) => t.terrain === 'hills' || t.terrain === 'mountain')
    .sort(() => rng() - 0.5)
    .slice(0, Math.max(2, Math.floor((width * height) / 95)));

  for (const source of riverSources) {
    let curr: HexTile | undefined = source;
    const visited = new Set<HexKey>();
    for (let step = 0; step < 12 && curr; step++) {
      visited.add(curr.key);
      if (TERRAIN_MAP[curr.terrain].isWater) break;

      const candidates: { tile: HexTile; dir: number }[] = [];
      for (let d = 0; d < 6; d++) {
        const nc = getNeighborCoord(curr.q, curr.r, d);
        const nt = tiles[hexKey(nc.q, nc.r)];
        if (nt && !visited.has(nt.key)) {
          candidates.push({ tile: nt, dir: d });
        }
      }
      if (candidates.length === 0) break;

      candidates.sort((a, b) => a.tile.elevation - b.tile.elevation);
      const next = candidates[0];
      if (next.tile.elevation > curr.elevation + 8 && step > 0) break;

      if (!curr.riverEdges.includes(next.dir)) {
        curr.riverEdges.push(next.dir);
      }
      const opp = getOppositeDirection(next.dir);
      if (!next.tile.riverEdges.includes(opp) && !TERRAIN_MAP[next.tile.terrain].isWater) {
        next.tile.riverEdges.push(opp);
      }
      // Slightly boost fertility along rivers
      curr.fertility = clamp(curr.fertility + 12, 0, 100);
      curr = next.tile;
    }
  }

  // Seed 4-5 starter houses with compact holdings & structures so map feels alive
  const habitable = allTiles.filter(
    (t) => !TERRAIN_MAP[t.terrain].isWater && t.terrain !== 'mountain' && t.terrain !== 'snow',
  );

  const capitals: HexTile[] = [];
  for (const owner of owners) {
    const picked = habitable
      .filter((t) => capitals.every((c) => hexDistance(c, t) >= Math.max(4, Math.floor(width / 5))))
      .sort((a, b) => b.fertility + b.wealth - (a.fertility + a.wealth) + (rng() - 0.5) * 40)[0];
    if (!picked) continue;

    capitals.push(picked);
    picked.ownerId = owner.id;
    picked.structure = owner.governmentTag === 'republic' ? 'city' : owner.governmentTag === 'theocracy' ? 'temple' : 'castle';
    picked.development = clamp(picked.development + 35, 0, 100);
    picked.name = `${randomHoldingName(rng)}`;
    picked.titleId = `c_${picked.name.toLowerCase()}`;
    const meta = REGION_CULTURE_BY_OWNER[owner.id];
    picked.culture = meta?.culture ?? 'Unknown';
    picked.faith = meta?.faith ?? 'Old Roots';

    // Claim nearby hexes and place supporting structures
    const nearby = allTiles
      .filter((t) => !TERRAIN_MAP[t.terrain].isWater && t.terrain !== 'mountain' && !t.ownerId)
      .filter((t) => hexDistance(t, picked) <= 2)
      .sort((a, b) => hexDistance(a, picked) - hexDistance(b, picked))
      .slice(0, 7 + Math.floor(rng() * 4));

    nearby.forEach((nt, idx) => {
      nt.ownerId = owner.id;
      nt.culture = picked.culture;
      nt.faith = picked.faith;
      nt.development = clamp(nt.development + (idx < 3 ? 16 : 6), 0, 100);

      if (nt.structure !== 'none') return;
      if (idx === 0) {
        nt.structure = owner.governmentTag === 'republic' ? 'market' : 'village';
        nt.name = randomHoldingName(rng);
      } else if (nt.terrain === 'hills' && (nt.resource === 'iron' || nt.resource === 'gold' || nt.resource === 'stone')) {
        nt.structure = 'mine';
      } else if (nt.terrain === 'forest') {
        nt.structure = 'lumber_mill';
      } else if (nt.terrain === 'grassland' || nt.terrain === 'plains') {
        nt.structure = idx < 4 ? 'farm' : 'none';
      } else if (idx === 1 && rng() > 0.45) {
        nt.structure = 'watchtower';
      }
    });

    // If capital is near a coast, drop a port
    for (let d = 0; d < 6; d++) {
      const nc = getNeighborCoord(picked.q, picked.r, d);
      const nt = tiles[hexKey(nc.q, nc.r)];
      if (nt && nt.terrain === 'coast' && nt.structure === 'none') {
        nt.structure = 'port';
        nt.ownerId = owner.id;
        nt.name = `${picked.name} Port`;
        break;
      }
    }
  }

  const currentYear = 1066;
  const seeded = seedDynasticData(owners, tiles, currentYear);

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    settings: {
      width,
      height,
      seed,
      name: `Realm #${seed % 10000}`,
      version: CURRENT_SCHEMA_VERSION,
      currentYear,
    },
    tiles,
    owners: seeded.owners,
    dynasties: seeded.dynasties,
    houses: seeded.houses,
    characters: seeded.characters,
    titles: seeded.titles,
    chronicle: [
      {
        id: `yr_${currentYear}_init`,
        year: currentYear,
        category: 'year',
        title: `Year ${currentYear}`,
        detail: 'Chronicle opened. Advance the year, forge marriage alliances, fabricate claims, or wage border wars.',
      },
    ],
    alliances: [],
    claims: [],
    opinions: seedInitialOpinions(Object.keys(seeded.dynasties)),
    schemes: [],
    defensivePacts: [],
    factions: [],
    grudges: [],
    firedEventIds: [],
    memories: [],
    activeArcs: [],
    yearsSinceEvent: 0,
  };
}
