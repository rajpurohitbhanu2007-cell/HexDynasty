import { RESOURCE_MAP, STRUCTURE_MAP, TERRAIN_MAP, ZERO_YIELDS } from './catalog';
import { seedInitialOpinions } from './diplomacy';
import { pickHeirId, seedDynasticData, syncHeldHexKeys } from './dynastyData';
import { getNeighborCoord, hexKey } from './hexMath';
import { evaluateTileModifiers } from './modifiers';
import { DEFAULT_RULESET, type Ruleset } from './ruleset';
import {
  CURRENT_SCHEMA_VERSION,
  type Character,
  type Dynasty,
  type HexKey,
  type HexMapData,
  type HexTile,
  type HexYields,
  type House,
  type Title,
  type YieldBreakdown,
} from './types';

function addYields(a: HexYields, b: HexYields): HexYields {
  return {
    food: a.food + b.food,
    gold: a.gold + b.gold,
    production: a.production + b.production,
    levies: a.levies + b.levies,
    prestige: a.prestige + b.prestige,
    defense: a.defense + b.defense,
  };
}

export function computeTileYields(
  tile: HexTile,
  tiles: Record<HexKey, HexTile>,
  ruleset: Ruleset = DEFAULT_RULESET,
): YieldBreakdown {
  const terrainDef = ruleset.terrains[tile.terrain];
  const resourceDef = ruleset.resources[tile.resource];
  const structureDef = ruleset.structures[tile.structure];

  const base: HexYields = { ...terrainDef.baseYields };
  const resourceBonus: HexYields = { ...resourceDef.yields };
  const structureBonus: HexYields = {
    ...structureDef.yields,
    defense: structureDef.yields.defense + tile.fortLevel,
  };
  const developmentBonus: HexYields = { ...ZERO_YIELDS };

  const neighbors: HexTile[] = [];
  for (let d = 0; d < 6; d++) {
    const nc = getNeighborCoord(tile.q, tile.r, d);
    const nt = tiles[hexKey(nc.q, nc.r)];
    if (nt) neighbors.push(nt);
  }

  // Evaluate all structure adjacency & synergy rules via the typed Ruleset engine
  const featureDef = ruleset.features[tile.feature ?? 'none'];
  const tileRules =
    featureDef && featureDef.rules.length > 0
      ? [...structureDef.rules, ...featureDef.rules]
      : structureDef.rules;
  const { bonus: adjacencyBonus, notes } = evaluateTileModifiers(
    tileRules,
    tile,
    neighbors,
  );

  // CK3-style Development scaling on land tiles
  if (!terrainDef.isWater && tile.development >= 25) {
    const tiers = Math.floor(tile.development / 25);
    developmentBonus.gold += tiers;
    if (tile.development >= 50) developmentBonus.levies += 1;
    if (tile.development >= 75) developmentBonus.production += 1;
    notes.push(`+${tiers} Gold (Development ${tile.development})`);
  }

  const total = [base, resourceBonus, structureBonus, adjacencyBonus, developmentBonus].reduce(
    addYields,
    { ...ZERO_YIELDS },
  );

  return {
    total,
    base,
    resourceBonus,
    structureBonus,
    adjacencyBonus,
    developmentBonus,
    notes,
  };
}

export function cloneMap(map: HexMapData): HexMapData {
  const tiles: Record<HexKey, HexTile> = {};
  for (const [k, v] of Object.entries(map.tiles)) {
    tiles[k] = { ...v, riverEdges: [...v.riverEdges] };
  }
  const dynasties: Record<string, Dynasty> = {};
  for (const [k, v] of Object.entries(map.dynasties)) {
    dynasties[k] = {
      ...v,
      legacies: [...v.legacies],
      treasury: { ...v.treasury },
    };
  }
  const houses: Record<string, House> = {};
  for (const [k, v] of Object.entries(map.houses)) {
    houses[k] = { ...v };
  }
  const characters: Record<string, Character> = {};
  for (const [k, v] of Object.entries(map.characters)) {
    characters[k] = {
      ...v,
      spouseIds: [...v.spouseIds],
      childIds: [...v.childIds],
      attributes: { ...v.attributes },
      traitIds: [...v.traitIds],
      heldHexKeys: [...v.heldHexKeys],
    };
  }
  const titles: Record<string, Title> = {};
  for (const [k, v] of Object.entries(map.titles)) {
    titles[k] = { ...v, hexKeys: [...v.hexKeys] };
  }
  return {
    schemaVersion: map.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    settings: { ...map.settings },
    tiles,
    owners: map.owners.map((o) => ({ ...o })),
    dynasties,
    houses,
    characters,
    titles,
    chronicle: map.chronicle.map((c) => ({ ...c })),
    alliances: map.alliances.map((a) => ({ ...a })),
    claims: map.claims.map((c) => ({ ...c })),
    opinions: { ...map.opinions },
    schemes: (map.schemes ?? []).map((s) => ({ ...s })),
    defensivePacts: (map.defensivePacts ?? []).map((p) => ({ ...p, memberDynastyIds: [...p.memberDynastyIds] })),
    factions: (map.factions ?? []).map((f) => ({ ...f })),
    grudges: (map.grudges ?? []).map((g) => ({ ...g })),
    firedEventIds: [...(map.firedEventIds ?? [])],
    memories: (map.memories ?? []).map((m) => ({ ...m })),
    activeArcs: (map.activeArcs ?? []).map((a) => ({ ...a })),
    yearsSinceEvent: map.yearsSinceEvent ?? 0,
  };
}

export function serializeMap(map: HexMapData): string {
  return JSON.stringify(map, null, 2);
}

export function deserializeMap(
  raw: string,
): { ok: true; data: HexMapData; warning?: string } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<HexMapData>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'JSON root must be an object.' };
    }
    if (
      !parsed.settings ||
      typeof parsed.settings.width !== 'number' ||
      typeof parsed.settings.height !== 'number'
    ) {
      return { ok: false, error: 'Missing map settings (width/height).' };
    }
    if (!parsed.tiles || typeof parsed.tiles !== 'object') {
      return { ok: false, error: 'Missing tiles dictionary.' };
    }
    const owners = Array.isArray(parsed.owners) ? parsed.owners : [];
    const normalizedTiles: Record<HexKey, HexTile> = {};
    for (const [key, tile] of Object.entries(parsed.tiles)) {
      if (!tile || typeof tile.q !== 'number' || typeof tile.r !== 'number') continue;
      normalizedTiles[key] = {
        key,
        q: tile.q,
        r: tile.r,
        terrain: tile.terrain && TERRAIN_MAP[tile.terrain] ? tile.terrain : 'grassland',
        feature:
          tile.feature === 'woods' || tile.feature === 'wetland' ? tile.feature : 'none',
        elevation: typeof tile.elevation === 'number' ? tile.elevation : 30,
        fertility: typeof tile.fertility === 'number' ? tile.fertility : 50,
        wealth: typeof tile.wealth === 'number' ? tile.wealth : 40,
        development: typeof tile.development === 'number' ? tile.development : 10,
        fortLevel: typeof tile.fortLevel === 'number' ? tile.fortLevel : 0,
        resource: tile.resource && RESOURCE_MAP[tile.resource] ? tile.resource : 'none',
        structure: tile.structure && STRUCTURE_MAP[tile.structure] ? tile.structure : 'none',
        ownerId: tile.ownerId ?? null,
        riverEdges: Array.isArray(tile.riverEdges)
          ? tile.riverEdges.filter((d) => typeof d === 'number' && d >= 0 && d < 6)
          : [],
        name: typeof tile.name === 'string' ? tile.name : '',
        culture: typeof tile.culture === 'string' ? tile.culture : 'Unsettled',
        faith: typeof tile.faith === 'string' ? tile.faith : 'Old Roots',
        titleId: typeof tile.titleId === 'string' ? tile.titleId : null,
        notes: typeof tile.notes === 'string' ? tile.notes : '',
      };
    }

    const currentYear =
      typeof parsed.settings.currentYear === 'number' ? parsed.settings.currentYear : 1066;

    // Backwards compatibility: auto-seed dynastic graph if importing a v0.1 JSON map
    const hasDynasties =
      parsed.dynasties &&
      parsed.houses &&
      parsed.characters &&
      parsed.titles &&
      Object.keys(parsed.dynasties).length > 0;

    const dynData = hasDynasties
      ? {
          dynasties: parsed.dynasties!,
          houses: parsed.houses!,
          characters: parsed.characters!,
          titles: parsed.titles!,
          owners,
        }
      : seedDynasticData(owners, normalizedTiles, currentYear);

    // Normalize dynasty fields if importing a v0.2 JSON lacking treasury/successionLaw
    const normalizedDynasties: Record<string, Dynasty> = {};
    for (const [id, d] of Object.entries(dynData.dynasties)) {
      normalizedDynasties[id] = {
        ...d,
        threat: typeof d.threat === 'number' ? d.threat : 0,
        successionLaw: d.successionLaw === 'partition' ? 'partition' : 'primogeniture',
        treasury: d.treasury ?? {
          gold: 120,
          food: 80,
          levies: 250,
          lastGoldDelta: 0,
          lastFoodDelta: 0,
          lastPrestigeDelta: 0,
        },
      };
    }

    const chronicle = Array.isArray(parsed.chronicle)
      ? parsed.chronicle
      : [
          {
            id: `yr_${currentYear}_init`,
            year: currentYear,
            category: 'year' as const,
            title: `Year ${currentYear}`,
            detail: 'Chronicle initialized.',
          },
        ];

    const incomingSchema =
      typeof parsed.schemaVersion === 'number'
        ? parsed.schemaVersion
        : typeof parsed.settings.version === 'number'
          ? parsed.settings.version
          : 1;
    const warning =
      incomingSchema > CURRENT_SCHEMA_VERSION
        ? `Save uses newer schema v${incomingSchema} (current is v${CURRENT_SCHEMA_VERSION}); loaded safely with defaults.`
        : incomingSchema < CURRENT_SCHEMA_VERSION
          ? `Upgraded older save from schema v${incomingSchema} → v${CURRENT_SCHEMA_VERSION}.`
          : undefined;

    const rawLoaded: HexMapData = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      settings: {
        width: parsed.settings.width,
        height: parsed.settings.height,
        seed: typeof parsed.settings.seed === 'number' ? parsed.settings.seed : 1,
        name: typeof parsed.settings.name === 'string' ? parsed.settings.name : 'Imported Map',
        version: CURRENT_SCHEMA_VERSION,
        currentYear,
      },
      tiles: normalizedTiles,
      owners: dynData.owners,
      dynasties: normalizedDynasties,
      houses: dynData.houses,
      characters: dynData.characters,
      titles: dynData.titles,
      chronicle,
      alliances: Array.isArray(parsed.alliances) ? parsed.alliances : [],
      claims: Array.isArray(parsed.claims) ? parsed.claims : [],
      opinions:
        parsed.opinions && typeof parsed.opinions === 'object'
          ? parsed.opinions
          : seedInitialOpinions(Object.keys(normalizedDynasties)),
      schemes: Array.isArray(parsed.schemes) ? parsed.schemes : [],
      defensivePacts: Array.isArray(parsed.defensivePacts) ? parsed.defensivePacts : [],
      factions: Array.isArray(parsed.factions) ? parsed.factions : [],
      grudges: Array.isArray(parsed.grudges) ? parsed.grudges : [],
      firedEventIds: Array.isArray(parsed.firedEventIds)
        ? parsed.firedEventIds.filter((k): k is string => typeof k === 'string').slice(-200)
        : [],
      memories: Array.isArray(parsed.memories) ? parsed.memories.slice(0, 120) : [],
      activeArcs: Array.isArray(parsed.activeArcs) ? parsed.activeArcs.slice(0, 6) : [],
      yearsSinceEvent: typeof parsed.yearsSinceEvent === 'number' ? parsed.yearsSinceEvent : 0,
    };

    // Repair any vacant titles belonging to dynasties with living members
    let repairedVacant = 0;
    for (const dyn of Object.values(rawLoaded.dynasties)) {
      const living = Object.values(rawLoaded.characters)
        .filter((c) => c.dynastyId === dyn.id && c.alive)
        .sort((a, b) => b.prestige - a.prestige);
      if (living.length === 0) continue;
      const ownerIds = new Set(rawLoaded.owners.filter((o) => o.dynastyId === dyn.id).map((o) => o.id));
      for (const title of Object.values(rawLoaded.titles)) {
        const belongsToDyn =
          title.id.includes(`_${dyn.id.replace(/^dyn_/, '')}_`) ||
          (title.hexKeys.length > 0 && ownerIds.has(rawLoaded.tiles[title.hexKeys[0]]?.ownerId ?? ''));
        if (belongsToDyn && (!title.holderId || !rawLoaded.characters[title.holderId]?.alive)) {
          title.holderId = living[0].id;
          title.heirId = pickHeirId(living[0], rawLoaded.characters);
          if (!living[0].primaryTitleId) living[0].primaryTitleId = title.id;
          repairedVacant++;
        }
      }
    }

    const finalWarning =
      repairedVacant > 0
        ? `${warning ? `${warning} ` : ''}Repaired ${repairedVacant} vacant title(s) to living rulers.`
        : warning;

    return {
      ok: true,
      warning: finalWarning,
      data: syncHeldHexKeys(rawLoaded),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON file.' };
  }
}

export function getMapStats(map: HexMapData): {
  totalHexes: number;
  landHexes: number;
  claimedHexes: number;
  structures: number;
  resources: number;
} {
  let landHexes = 0;
  let claimedHexes = 0;
  let structures = 0;
  let resources = 0;
  const list = Object.values(map.tiles);
  for (const t of list) {
    if (!TERRAIN_MAP[t.terrain].isWater) landHexes++;
    if (t.ownerId) claimedHexes++;
    if (t.structure !== 'none') structures++;
    if (t.resource !== 'none') resources++;
  }
  return { totalHexes: list.length, landHexes, claimedHexes, structures, resources };
}
