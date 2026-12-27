export type TerrainType =
  | 'deep_water'
  | 'coast'
  | 'plains'
  | 'grassland'
  | 'forest'
  | 'hills'
  | 'mountain'
  | 'desert'
  | 'marsh'
  | 'snow';

export type ResourceType =
  | 'none'
  | 'wheat'
  | 'timber'
  | 'iron'
  | 'gold'
  | 'stone'
  | 'horses'
  | 'wine'
  | 'spices'
  | 'fish'
  | 'gems';

export type StructureType =
  | 'none'
  | 'farm'
  | 'mine'
  | 'lumber_mill'
  | 'market'
  | 'village'
  | 'city'
  | 'castle'
  | 'temple'
  | 'port'
  | 'watchtower'
  | 'wonder';

export type PaintLayer = 'terrain' | 'resource' | 'structure' | 'owner';

export type EditorTool = 'select' | 'paint' | 'eyedropper' | 'erase' | 'river';

export type HexKey = string; // `${q},${r}`

/**
 * Starter house/realm placeholder.
 * Will later be backed by full Dynasty, Character, Title, and Government records.
 */
export interface RealmOwner {
  id: string;
  name: string;
  color: string;
  borderColor: string;
  governmentTag: 'feudal' | 'clan' | 'republic' | 'tribal' | 'theocracy';
  rulerPlaceholder: string;
}

export interface HexYields {
  food: number;
  gold: number;
  production: number;
  levies: number;
  prestige: number;
  defense: number;
}

export interface YieldBreakdown {
  total: HexYields;
  base: HexYields;
  resourceBonus: HexYields;
  structureBonus: HexYields;
  adjacencyBonus: HexYields;
  developmentBonus: HexYields;
  notes: string[];
}

export interface HexTile {
  key: HexKey;
  q: number;
  r: number;
  terrain: TerrainType;
  /** 0-100 */
  elevation: number;
  /** 0-100 */
  fertility: number;
  /** 0-100 */
  wealth: number;
  /** 0-100 (CK3-style county development) */
  development: number;
  /** 0-10 manual fort modifier added to structure defense */
  fortLevel: number;
  resource: ResourceType;
  structure: StructureType;
  /** References RealmOwner.id (null = unclaimed) */
  ownerId: string | null;
  /** River edges indexed 0..5 matching HEX_DIRECTIONS */
  riverEdges: number[];
  /** Optional custom holding/barony name */
  name: string;
  /** CK3-ready cultural & religious tags */
  culture: string;
  faith: string;
  /** Optional future title hierarchy ID (e.g. county/duchy slug) */
  titleId: string | null;
  /** Freeform designer notes */
  notes: string;
}

export interface MapSettings {
  width: number;
  height: number;
  seed: number;
  name: string;
  version: number;
}

export interface HexMapData {
  settings: MapSettings;
  tiles: Record<HexKey, HexTile>;
  owners: RealmOwner[];
}

export interface OverlayState {
  grid: boolean;
  coords: boolean;
  yields: boolean;
  borders: boolean;
  ownerTint: boolean;
  structures: boolean;
  resources: boolean;
  rivers: boolean;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}
