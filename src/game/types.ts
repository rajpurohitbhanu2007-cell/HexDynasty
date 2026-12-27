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

/** Optional layered tile feature inspired by Unciv (non-breaking for Schema v6 saves). */
export type TileFeature = 'none' | 'woods' | 'wetland';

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

export type GovernmentType = 'feudal' | 'clan' | 'republic' | 'tribal' | 'theocracy';

export type SuccessionLaw = 'primogeniture' | 'partition';

export type TitleTier = 'barony' | 'county' | 'duchy' | 'kingdom' | 'empire';

export type Gender = 'male' | 'female' | 'other';

export type ChronicleCategory =
  | 'year'
  | 'economy'
  | 'birth'
  | 'death'
  | 'succession'
  | 'diplomacy'
  | 'war'
  | 'event';

export interface Alliance {
  id: string;
  dynastyA: string;
  dynastyB: string;
  formedYear: number;
  reason: string;
}

export interface HexClaim {
  id: string;
  hexKey: HexKey;
  claimantDynastyId: string;
  targetDynastyId: string;
  createdYear: number;
}

export const CURRENT_SCHEMA_VERSION = 6;

export interface Grudge {
  id: string;
  victimDynastyId: string;
  offenderDynastyId: string;
  reason: string;
  opinionPenalty: number;
  createdYear: number;
}

export interface EventChoiceEffect {
  gold?: number;
  food?: number;
  prestige?: number;
  levies?: number;
  opinionDelta?: number;
  addTraitId?: string;
  factionAction?: 'concede' | 'buy' | 'civil_war';
}

export interface EventChoice {
  id: string;
  label: string;
  summary: string;
  effect: EventChoiceEffect;
  outcomeText: string;
}

export interface ActiveEventCard {
  id: string;
  year: number;
  dynastyId: string;
  targetDynastyId?: string;
  characterId?: string;
  category: 'unrest' | 'wedding' | 'raid' | 'trade' | 'intrigue' | 'faction';
  title: string;
  description: string;
  choices: EventChoice[];
}

export interface ChronicleEntry {
  id: string;
  year: number;
  category: ChronicleCategory;
  dynastyId?: string;
  characterId?: string;
  hexKey?: HexKey;
  title: string;
  detail: string;
}

export interface DynastyTreasury {
  gold: number;
  food: number;
  levies: number;
  lastGoldDelta: number;
  lastFoodDelta: number;
  lastPrestigeDelta: number;
}

export type HexKey = string; // `${q},${r}`

/**
 * Overarching bloodline / dynasty record.
 */
export type MapMode = 'terrain' | 'diplomatic' | 'government' | 'yield' | 'threat';

export interface DefensivePact {
  id: string;
  targetDynastyId: string;
  memberDynastyIds: string[];
  formedYear: number;
}

export interface Faction {
  id: string;
  dynastyId: string;
  type: 'claimant' | 'liberty' | 'cadet_autonomy';
  leaderCharId: string;
  discontent: number; // 0-100
  strengthPct: number; // relative to liege levies
  formedYear: number;
  pacifiedUntilYear?: number;
}

export interface Dynasty {
  id: string;
  name: string;
  motto: string;
  color: string;
  borderColor: string;
  founderName: string;
  founderId: string | null;
  foundedYear: number;
  prestige: number;
  renown: number;
  /** Aggressive expansion threat (0-100); high threat triggers defensive coalitions */
  threat: number;
  governmentTag: GovernmentType;
  successionLaw: SuccessionLaw;
  legacies: string[];
  treasury: DynastyTreasury;
}

/**
 * Noble house (main branch or cadet branch) belonging to a Dynasty.
 */
export interface House {
  id: string;
  dynastyId: string;
  name: string;
  motto: string;
  color: string;
  borderColor: string;
  founderId: string | null;
  headId: string | null;
  prestige: number;
  isCadetBranch: boolean;
}

/**
 * CK3-style character attributes that modify realm outputs.
 */
export interface CharacterAttributes {
  /** Affects levies, army strength, defense */
  martial: number;
  /** Affects gold income, tax efficiency, domain limit */
  stewardship: number;
  /** Affects plot power, scheme defense, sabotage */
  intrigue: number;
  /** Affects alliances, vassal opinion, diplomacy */
  diplomacy: number;
  /** Affects piety, development, faith/culture spread */
  learning: number;
}

export interface CharacterTrait {
  id: string;
  name: string;
  category: 'personality' | 'congenital' | 'education' | 'status';
  color: string;
  modifiers: Partial<CharacterAttributes>;
  summary: string;
}

/**
 * Character entity with family graph links, CK3-style stats, and land ownership hooks.
 */
export interface Character {
  id: string;
  name: string;
  age: number;
  birthYear: number;
  deathYear: number | null;
  gender: Gender;
  alive: boolean;
  dynastyId: string;
  houseId: string;
  // Family graph links for tree rendering & succession
  fatherId: string | null;
  motherId: string | null;
  spouseIds: string[];
  childIds: string[];
  // CK3-style active stats
  attributes: CharacterAttributes;
  traitIds: string[];
  // Land & title hooks (authoritative hex sets live on Title records)
  primaryTitleId: string | null;
  heldHexKeys: HexKey[];
  // Flavor metadata
  prestige: number;
  piety: number;
  notes: string;
}

/**
 * Realm Title connecting characters to groups of hexes in a de jure hierarchy.
 */
export interface Title {
  id: string;
  name: string;
  tier: TitleTier;
  holderId: string | null;
  heirId: string | null;
  parentTitleId: string | null;
  /** Hex coordinates belonging to this title */
  hexKeys: HexKey[];
  color: string;
  borderColor: string;
}

/**
 * Starter house/realm owner entry used by the map paint brush & renderer.
 * Synced with Dynasty/House/Title records in v0.2+.
 */
export interface RealmOwner {
  id: string;
  name: string;
  color: string;
  borderColor: string;
  governmentTag: GovernmentType;
  rulerPlaceholder: string;
  dynastyId?: string;
  houseId?: string;
  primaryTitleId?: string;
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
  /** Optional layered biome feature (e.g. wooded hills); defaults to 'none' on older saves */
  feature?: TileFeature;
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
  /** References Title.id (county/barony/duchy slug) */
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
  currentYear: number;
}

export type SchemeType = 'sway' | 'assassinate';

export interface Scheme {
  id: string;
  type: SchemeType;
  ownerDynastyId: string;
  ownerCharId: string;
  targetCharId: string;
  targetDynastyId: string;
  /** 0-100 progress toward resolution */
  progress: number;
  /** Estimated success odds (0-95) based on Diplomacy or Intrigue delta */
  successChance: number;
  startedYear: number;
}

export type MemoryKind =
  | 'favor'
  | 'snub'
  | 'betrayal'
  | 'war_loss'
  | 'war_win'
  | 'marriage'
  | 'crisis';

/**
 * Structured political memory kept for narrative callbacks & UI inspection.
 * `opinionHint` is strictly for event weighting/display in v0.9 so it never
 * double-counts on top of `map.opinions` or `map.grudges`.
 */
export interface PoliticalMemory {
  id: string;
  year: number;
  kind: MemoryKind;
  subjectDynastyId: string;
  subjectCharId?: string;
  objectDynastyId?: string;
  objectCharId?: string;
  reason: string;
  /** 3 = permanent grudge/honor (pruned last when capping memories) */
  salience: 1 | 2 | 3;
  opinionHint: number;
}

export interface ActiveStoryArc {
  id: string;
  templateId: string;
  dynastyId: string;
  rivalDynastyId?: string;
  castCharId?: string;
  step: number;
  startedYear: number;
  lastBeatYear: number;
}

export interface HexMapData {
  schemaVersion: number;
  settings: MapSettings;
  tiles: Record<HexKey, HexTile>;
  owners: RealmOwner[];
  dynasties: Record<string, Dynasty>;
  houses: Record<string, House>;
  characters: Record<string, Character>;
  titles: Record<string, Title>;
  chronicle: ChronicleEntry[];
  alliances: Alliance[];
  claims: HexClaim[];
  /** Opinion score (-100..100) keyed by "dynA|dynB" (sorted) */
  opinions: Record<string, number>;
  /** Active Sway / Assassinate intrigue schemes */
  schemes: Scheme[];
  /** Defensive coalitions targeting high-threat expansionists */
  defensivePacts: DefensivePact[];
  /** Active succession / cadet factions inside realms */
  factions: Faction[];
  /** Persistent grudges from exposed assassination plots or betrayals */
  grudges: Grudge[];
  /** Optional milestone event keys (dynasty or ruler scoped); capped & Schema v6 safe */
  firedEventIds?: string[];
  /** Optional structured political memories (capped at 120, salience 3 preserved) */
  memories?: PoliticalMemory[];
  /** Optional concurrent multi-step story arcs (max 3 realm-wide, max 2 per dynasty) */
  activeArcs?: ActiveStoryArc[];
  /** Years since the last interactive choice event */
  yearsSinceEvent: number;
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
