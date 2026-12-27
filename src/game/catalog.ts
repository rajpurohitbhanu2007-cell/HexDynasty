import type {
  HexYields,
  RealmOwner,
  ResourceType,
  StructureType,
  TerrainType,
} from './types';

export interface TerrainDef {
  id: TerrainType;
  label: string;
  color: string;
  edgeColor: string;
  accentColor: string;
  isWater: boolean;
  passable: boolean;
  baseElevation: number;
  baseFertility: number;
  baseWealth: number;
  baseYields: HexYields;
}

export interface ResourceDef {
  id: ResourceType;
  label: string;
  color: string;
  shortCode: string;
  yields: HexYields;
  preferredTerrains: TerrainType[];
}

export interface StructureDef {
  id: StructureType;
  label: string;
  shortCode: string;
  color: string;
  description: string;
  yields: HexYields;
  adjacencyHint: string;
  waterAllowed?: boolean;
}

export const ZERO_YIELDS: HexYields = {
  food: 0,
  gold: 0,
  production: 0,
  levies: 0,
  prestige: 0,
  defense: 0,
};

export const TERRAIN_LIST: TerrainDef[] = [
  {
    id: 'deep_water',
    label: 'Deep Sea',
    color: '#163554',
    edgeColor: '#10273e',
    accentColor: '#25527b',
    isWater: true,
    passable: false,
    baseElevation: 5,
    baseFertility: 0,
    baseWealth: 10,
    baseYields: { food: 1, gold: 0, production: 0, levies: 0, prestige: 0, defense: 0 },
  },
  {
    id: 'coast',
    label: 'Coast',
    color: '#255a7e',
    edgeColor: '#1c4663',
    accentColor: '#4e8cb0',
    isWater: true,
    passable: true,
    baseElevation: 15,
    baseFertility: 15,
    baseWealth: 30,
    baseYields: { food: 1, gold: 1, production: 0, levies: 0, prestige: 0, defense: 0 },
  },
  {
    id: 'marsh',
    label: 'Marsh',
    color: '#465d49',
    edgeColor: '#364938',
    accentColor: '#667e5f',
    isWater: false,
    passable: true,
    baseElevation: 22,
    baseFertility: 45,
    baseWealth: 20,
    baseYields: { food: 1, gold: 0, production: 1, levies: 0, prestige: 0, defense: 2 },
  },
  {
    id: 'grassland',
    label: 'Grassland',
    color: '#638c46',
    edgeColor: '#4f7337',
    accentColor: '#84b05c',
    isWater: false,
    passable: true,
    baseElevation: 32,
    baseFertility: 80,
    baseWealth: 45,
    baseYields: { food: 3, gold: 1, production: 0, levies: 1, prestige: 0, defense: 0 },
  },
  {
    id: 'plains',
    label: 'Plains',
    color: '#9c9354',
    edgeColor: '#7f7742',
    accentColor: '#bfb46d',
    isWater: false,
    passable: true,
    baseElevation: 36,
    baseFertility: 60,
    baseWealth: 45,
    baseYields: { food: 2, gold: 1, production: 1, levies: 1, prestige: 0, defense: 0 },
  },
  {
    id: 'forest',
    label: 'Forest',
    color: '#345e36',
    edgeColor: '#264728',
    accentColor: '#4b7e48',
    isWater: false,
    passable: true,
    baseElevation: 44,
    baseFertility: 50,
    baseWealth: 35,
    baseYields: { food: 1, gold: 0, production: 2, levies: 1, prestige: 0, defense: 2 },
  },
  {
    id: 'desert',
    label: 'Desert',
    color: '#c29f66',
    edgeColor: '#a1814d',
    accentColor: '#dec087',
    isWater: false,
    passable: true,
    baseElevation: 34,
    baseFertility: 12,
    baseWealth: 25,
    baseYields: { food: 0, gold: 1, production: 1, levies: 0, prestige: 0, defense: 1 },
  },
  {
    id: 'hills',
    label: 'Hills',
    color: '#7a7558',
    edgeColor: '#605c44',
    accentColor: '#9c9574',
    isWater: false,
    passable: true,
    baseElevation: 65,
    baseFertility: 30,
    baseWealth: 50,
    baseYields: { food: 0, gold: 1, production: 2, levies: 1, prestige: 0, defense: 3 },
  },
  {
    id: 'mountain',
    label: 'Mountain',
    color: '#666a70',
    edgeColor: '#4b4e54',
    accentColor: '#d7dce2',
    isWater: false,
    passable: false,
    baseElevation: 92,
    baseFertility: 5,
    baseWealth: 30,
    baseYields: { food: 0, gold: 0, production: 2, levies: 0, prestige: 1, defense: 6 },
  },
  {
    id: 'snow',
    label: 'Tundra / Snow',
    color: '#aeb9c4',
    edgeColor: '#8d99a6',
    accentColor: '#eef4fa',
    isWater: false,
    passable: true,
    baseElevation: 58,
    baseFertility: 8,
    baseWealth: 15,
    baseYields: { food: 0, gold: 0, production: 1, levies: 0, prestige: 0, defense: 2 },
  },
];

export const TERRAIN_MAP: Record<TerrainType, TerrainDef> = Object.fromEntries(
  TERRAIN_LIST.map((t) => [t.id, t]),
) as Record<TerrainType, TerrainDef>;

export const RESOURCE_LIST: ResourceDef[] = [
  {
    id: 'none',
    label: 'None',
    color: '#6c7682',
    shortCode: '—',
    yields: { ...ZERO_YIELDS },
    preferredTerrains: [],
  },
  {
    id: 'wheat',
    label: 'Wheat',
    color: '#e6c14c',
    shortCode: 'WHT',
    yields: { food: 2, gold: 1, production: 0, levies: 0, prestige: 0, defense: 0 },
    preferredTerrains: ['grassland', 'plains'],
  },
  {
    id: 'timber',
    label: 'Timber',
    color: '#9c6c3b',
    shortCode: 'TMB',
    yields: { food: 0, gold: 0, production: 2, levies: 0, prestige: 0, defense: 0 },
    preferredTerrains: ['forest'],
  },
  {
    id: 'iron',
    label: 'Iron Ore',
    color: '#9db0c4',
    shortCode: 'IRN',
    yields: { food: 0, gold: 1, production: 2, levies: 2, prestige: 0, defense: 0 },
    preferredTerrains: ['hills', 'mountain'],
  },
  {
    id: 'gold',
    label: 'Gold Vein',
    color: '#f2c94c',
    shortCode: 'GLD',
    yields: { food: 0, gold: 4, production: 0, levies: 0, prestige: 1, defense: 0 },
    preferredTerrains: ['hills', 'mountain', 'desert'],
  },
  {
    id: 'stone',
    label: 'Quarried Stone',
    color: '#b8b5ab',
    shortCode: 'STN',
    yields: { food: 0, gold: 0, production: 3, levies: 0, prestige: 0, defense: 1 },
    preferredTerrains: ['hills', 'plains', 'mountain'],
  },
  {
    id: 'horses',
    label: 'Warhorses',
    color: '#c98a5b',
    shortCode: 'HRS',
    yields: { food: 1, gold: 1, production: 0, levies: 3, prestige: 1, defense: 0 },
    preferredTerrains: ['plains', 'grassland'],
  },
  {
    id: 'wine',
    label: 'Vineyards',
    color: '#a8476f',
    shortCode: 'WNE',
    yields: { food: 1, gold: 2, production: 0, levies: 0, prestige: 2, defense: 0 },
    preferredTerrains: ['grassland', 'hills'],
  },
  {
    id: 'spices',
    label: 'Spices',
    color: '#d96b38',
    shortCode: 'SPC',
    yields: { food: 0, gold: 3, production: 0, levies: 0, prestige: 2, defense: 0 },
    preferredTerrains: ['desert', 'marsh', 'forest'],
  },
  {
    id: 'fish',
    label: 'Fish Shoals',
    color: '#6ec6e6',
    shortCode: 'FSH',
    yields: { food: 3, gold: 1, production: 0, levies: 0, prestige: 0, defense: 0 },
    preferredTerrains: ['coast'],
  },
  {
    id: 'gems',
    label: 'Gemstones',
    color: '#6de3c3',
    shortCode: 'GEM',
    yields: { food: 0, gold: 3, production: 0, levies: 0, prestige: 3, defense: 0 },
    preferredTerrains: ['hills', 'mountain', 'marsh'],
  },
];

export const RESOURCE_MAP: Record<ResourceType, ResourceDef> = Object.fromEntries(
  RESOURCE_LIST.map((r) => [r.id, r]),
) as Record<ResourceType, ResourceDef>;

export const STRUCTURE_LIST: StructureDef[] = [
  {
    id: 'none',
    label: 'None',
    shortCode: '—',
    color: '#6c7682',
    description: 'Undeveloped land.',
    yields: { ...ZERO_YIELDS },
    adjacencyHint: 'No bonuses.',
  },
  {
    id: 'farm',
    label: 'Farm Estate',
    shortCode: 'FRM',
    color: '#d8b552',
    description: 'Supports population and domain food stores.',
    yields: { food: 2, gold: 1, production: 0, levies: 1, prestige: 0, defense: 0 },
    adjacencyHint: '+1 Food per river, wheat, or adjacent farm.',
  },
  {
    id: 'mine',
    label: 'Mine',
    shortCode: 'MNE',
    color: '#9aa7b8',
    description: 'Extracts metals and stone for war & buildings.',
    yields: { food: 0, gold: 2, production: 3, levies: 0, prestige: 0, defense: 0 },
    adjacencyHint: '+1 Prod/Gold per adjacent mountain or hill.',
  },
  {
    id: 'lumber_mill',
    label: 'Lumber Mill',
    shortCode: 'LMB',
    color: '#8e623a',
    description: 'Turns woodland into timber for fleets & keeps.',
    yields: { food: 0, gold: 1, production: 3, levies: 0, prestige: 0, defense: 0 },
    adjacencyHint: '+1 Prod per adjacent forest or river.',
  },
  {
    id: 'market',
    label: 'Market Guild',
    shortCode: 'MKT',
    color: '#e5a93c',
    description: 'Merchant hub generating tax and trade power.',
    yields: { food: 0, gold: 4, production: 0, levies: 0, prestige: 1, defense: 0 },
    adjacencyHint: '+2 Gold per adjacent city, port, or river.',
  },
  {
    id: 'village',
    label: 'Village',
    shortCode: 'VLG',
    color: '#c48f60',
    description: 'Small peasant settlement feeding levies & taxes.',
    yields: { food: 1, gold: 2, production: 1, levies: 2, prestige: 0, defense: 1 },
    adjacencyHint: '+1 Food per adjacent farm.',
  },
  {
    id: 'city',
    label: 'Walled City',
    shortCode: 'CTY',
    color: '#d9c69e',
    description: 'Major civic holding with burghers and guilds.',
    yields: { food: 1, gold: 5, production: 3, levies: 3, prestige: 2, defense: 4 },
    adjacencyHint: '+2 Gold per adjacent market, port, or river.',
  },
  {
    id: 'castle',
    label: 'Castle Keep',
    shortCode: 'CST',
    color: '#b9bec7',
    description: 'Dynastic fortress anchoring realm defense.',
    yields: { food: 0, gold: 0, production: 1, levies: 5, prestige: 2, defense: 8 },
    adjacencyHint: '+2 Defense on hills/mountain or along rivers.',
  },
  {
    id: 'temple',
    label: 'Temple',
    shortCode: 'TMP',
    color: '#88c0d0',
    description: 'Religious holding boosting legitimacy & piety.',
    yields: { food: 0, gold: 2, production: 0, levies: 1, prestige: 4, defense: 1 },
    adjacencyHint: '+2 Prestige per adjacent wonder or city.',
  },
  {
    id: 'port',
    label: 'Harbor Port',
    shortCode: 'PRT',
    color: '#5ca4cc',
    description: 'Coastal trade dock connecting sea lanes.',
    yields: { food: 2, gold: 4, production: 1, levies: 1, prestige: 1, defense: 1 },
    adjacencyHint: '+2 Gold per adjacent coast/city.',
    waterAllowed: true,
  },
  {
    id: 'watchtower',
    label: 'Watchtower',
    shortCode: 'WTC',
    color: '#a38971',
    description: 'Border outpost guarding passes and crossings.',
    yields: { food: 0, gold: 0, production: 0, levies: 2, prestige: 0, defense: 4 },
    adjacencyHint: '+2 Defense adjacent to enemy borders or hills.',
  },
  {
    id: 'wonder',
    label: 'Grand Wonder',
    shortCode: 'WND',
    color: '#f2ca52',
    description: 'Multi-generational monument defining a dynasty.',
    yields: { food: 0, gold: 3, production: 0, levies: 0, prestige: 8, defense: 2 },
    adjacencyHint: '+2 Prestige per adjacent city or temple.',
  },
];

export const STRUCTURE_MAP: Record<StructureType, StructureDef> = Object.fromEntries(
  STRUCTURE_LIST.map((s) => [s.id, s]),
) as Record<StructureType, StructureDef>;

export const DEFAULT_OWNERS: RealmOwner[] = [
  {
    id: 'house_valen',
    name: 'House Valen',
    color: '#c44536',
    borderColor: '#ff7d6b',
    governmentTag: 'feudal',
    rulerPlaceholder: 'Duke Aldric Valen',
  },
  {
    id: 'crown_solis',
    name: 'Crown of Solis',
    color: '#d4a12a',
    borderColor: '#ffd966',
    governmentTag: 'feudal',
    rulerPlaceholder: 'Queen Aurelia I',
  },
  {
    id: 'ironmarch',
    name: 'Ironmarch Clan',
    color: '#4e6e8e',
    borderColor: '#8ebee8',
    governmentTag: 'tribal',
    rulerPlaceholder: 'High Chief Torin',
  },
  {
    id: 'emerald_reach',
    name: 'Emerald Republic',
    color: '#348c62',
    borderColor: '#69dba3',
    governmentTag: 'republic',
    rulerPlaceholder: 'Doge Maren Voss',
  },
  {
    id: 'ashen_see',
    name: 'Ashen Theocracy',
    color: '#7a4b9e',
    borderColor: '#c38df0',
    governmentTag: 'theocracy',
    rulerPlaceholder: 'Arch-Prelate Seraph',
  },
];

export const SAMPLE_CULTURES = [
  'Valenic',
  'Solari',
  'Northmarch',
  'Verdant',
  'Ashborn',
  'Saltfolk',
];

export const SAMPLE_FAITHS = [
  'Solar Order',
  'Old Roots',
  'Tidekeepers',
  'Ashen Rite',
  'Iron Ancestors',
];
