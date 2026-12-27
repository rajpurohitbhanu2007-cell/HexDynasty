import { getMemoriesBetween } from './memory';
import type { RngFn } from './turnChanges';
import type {
  ActiveEventCard,
  Character,
  Dynasty,
  HexMapData,
  HexTile,
  StructureType,
  TerrainType,
  TileFeature,
} from './types';

export interface HexLocationFilter {
  terrains?: TerrainType[];
  features?: TileFeature[];
  structures?: StructureType[];
  hasRiver?: boolean;
}

/**
 * Wesnoth-inspired two-layer location filter over a dynasty's owned hexes.
 * Matches base terrain, optional feature overlay, structure, and river presence.
 */
export function matchOwnedHexes(
  map: HexMapData,
  dynastyId: string,
  filter: HexLocationFilter,
): HexTile[] {
  const ownerIds = new Set(
    map.owners.filter((o) => o.dynastyId === dynastyId).map((o) => o.id),
  );
  if (ownerIds.size === 0) return [];

  return Object.values(map.tiles).filter((tile) => {
    if (!tile.ownerId || !ownerIds.has(tile.ownerId)) return false;
    if (filter.terrains && !filter.terrains.includes(tile.terrain)) return false;
    if (filter.features && !filter.features.includes(tile.feature ?? 'none')) return false;
    if (filter.structures && !filter.structures.includes(tile.structure)) return false;
    if (filter.hasRiver !== undefined) {
      const hasRiver = tile.riverEdges.length > 0;
      if (hasRiver !== filter.hasRiver) return false;
    }
    return true;
  });
}

export interface EventEvalContext {
  map: HexMapData;
  dynasty: Dynasty;
  ruler: Character | null;
  rival: Dynasty | undefined;
  year: number;
  rng: RngFn;
}

export interface EventTemplate {
  id: string;
  category: ActiveEventCard['category'];
  weight: number;
  /**
   * 'dynasty' = fires once per bloodline;
   * 'ruler'   = fires once per ruler (re-eligible for a new heir so 200y runs stay lively);
   * undefined = repeatable.
   */
  onceScope?: 'dynasty' | 'ruler';
  condition: (ctx: EventEvalContext) => boolean;
  build: (ctx: EventEvalContext) => ActiveEventCard;
}

const MAX_FIRED_RULER_EVENT_IDS = 200;

export function firedKeyForTemplate(
  template: EventTemplate,
  dynastyId: string,
  rulerId: string | undefined,
): string | null {
  if (!template.onceScope) return null;
  if (template.onceScope === 'ruler') {
    return rulerId ? `rul:${rulerId}:${template.id}` : `dyn:${dynastyId}:${template.id}`;
  }
  return `dyn:${dynastyId}:${template.id}`;
}

/**
 * Sweeps every `rul:<charId>:*` milestone entry whose character is missing
 * or no longer alive (handling deaths, depositions, extinctions, and older saves).
 * Never removes `dyn:*` bloodline milestones.
 */
export function pruneDeadRulerEvents(map: HexMapData): number {
  const list = map.firedEventIds;
  if (!list || list.length === 0) return 0;

  let removed = 0;
  const kept = list.filter((key) => {
    if (!key.startsWith('rul:')) return true;
    const parts = key.split(':');
    const charId = parts[1];
    const isAlive = Boolean(charId && map.characters[charId]?.alive);
    if (!isAlive) removed++;
    return isAlive;
  });

  if (removed > 0) {
    map.firedEventIds = kept;
  }
  return removed;
}

/**
 * Records a milestone key in `map.firedEventIds`.
 * `dyn:*` keys are kept permanently; only `rul:*` keys are capped if needed.
 */
export function recordFiredEvent(map: HexMapData, key: string | null): void {
  if (!key) return;
  const list = map.firedEventIds ? [...map.firedEventIds] : [];
  if (list.includes(key)) return;
  list.push(key);

  const dynKeys = list.filter((k) => !k.startsWith('rul:'));
  const rulKeys = list.filter((k) => k.startsWith('rul:'));
  const trimmedRul =
    rulKeys.length > MAX_FIRED_RULER_EVENT_IDS
      ? rulKeys.slice(rulKeys.length - MAX_FIRED_RULER_EVENT_IDS)
      : rulKeys;

  map.firedEventIds = [...dynKeys, ...trimmedRul];
}

export const EVENT_REGISTRY: readonly EventTemplate[] = [
  // Repeatable core political events
  {
    id: 'peasant_unrest',
    category: 'unrest',
    weight: 22,
    condition: () => true,
    build: ({ dynasty, ruler, rival, year, rng }) => ({
      id: `evt_unrest_${year}_${Math.floor(rng() * 99999)}`,
      year,
      dynastyId: dynasty.id,
      targetDynastyId: rival?.id,
      characterId: ruler?.id,
      category: 'unrest',
      title: 'Peasant Unrest in the Shires',
      description: `A harsh harvest has stirred murmurs across Dynasty ${dynasty.name}'s estates. Village elders demand temporary tax relief before mobs threaten the granaries.`,
      choices: [
        {
          id: 'cut_tax',
          label: 'Lower Taxes & Feed the Poor',
          summary: '-30 Gold, -15 Food → +20 Prestige, +10 Opinion',
          effect: { gold: -30, food: -15, prestige: 20, opinionDelta: 10 },
          outcomeText: `The peasants praised ${ruler?.name ?? dynasty.name}'s mercy and peace returned.`,
        },
        {
          id: 'crush_unrest',
          label: 'Send Garrison Levies',
          summary: '+20 Gold, -40 Levies, -15 Prestige',
          effect: { gold: 20, levies: -40, prestige: -15 },
          outcomeText: `Order was restored by steel, though bitterness lingers in the fields.`,
        },
      ],
    }),
  },
  {
    id: 'royal_banquet',
    category: 'wedding',
    weight: 20,
    condition: ({ rival }) => Boolean(rival),
    build: ({ dynasty, ruler, rival, year, rng }) => ({
      id: `evt_banquet_${year}_${Math.floor(rng() * 99999)}`,
      year,
      dynastyId: dynasty.id,
      targetDynastyId: rival!.id,
      characterId: ruler?.id,
      category: 'wedding',
      title: `Royal Banquet with ${rival!.name}`,
      description: `Envoys from Dynasty ${rival!.name} invite your court to celebrate a grand wedding feast. Hosting lavishly will sway their nobles, but the coffers will feel the strain.`,
      choices: [
        {
          id: 'lavish',
          label: 'Host a Lavish Feast',
          summary: `-45 Gold → +60 Prestige, +22 Opinion with ${rival!.name}`,
          effect: { gold: -45, prestige: 60, opinionDelta: 22 },
          outcomeText: `Bards sang of Dynasty ${dynasty.name}'s splendor throughout the realm.`,
        },
        {
          id: 'modest',
          label: 'Keep It Modest',
          summary: '+15 Gold, -10 Prestige, +5 Opinion',
          effect: { gold: 15, prestige: -10, opinionDelta: 5 },
          outcomeText: `You saved coin for war, leaving envoys politely underwhelmed.`,
        },
      ],
    }),
  },
  {
    id: 'border_raid',
    category: 'raid',
    weight: 20,
    condition: ({ rival }) => Boolean(rival),
    build: ({ dynasty, ruler, rival, year, rng }) => ({
      id: `evt_raid_${year}_${Math.floor(rng() * 99999)}`,
      year,
      dynastyId: dynasty.id,
      targetDynastyId: rival!.id,
      characterId: ruler?.id,
      category: 'raid',
      title: `Border Raid from ${rival!.name}`,
      description: `Outriders bearing ${rival!.name}'s colors have swept across a border village, rustling cattle and testing your watchtowers.`,
      choices: [
        {
          id: 'retaliate',
          label: 'Ride Out in Pursuit',
          summary: `-50 Levies → +55 Prestige, -15 Opinion with ${rival!.name}`,
          effect: { levies: -50, prestige: 55, opinionDelta: -15 },
          outcomeText: `Your patrols scattered the raiders and hung their banners on the keep.`,
        },
        {
          id: 'tribute',
          label: 'Buy a Quiet Border',
          summary: '-35 Gold → +12 Opinion, -20 Prestige',
          effect: { gold: -35, opinionDelta: 12, prestige: -20 },
          outcomeText: `Gold silenced the horns along the frontier—for now.`,
        },
      ],
    }),
  },
  {
    id: 'guild_charter',
    category: 'trade',
    weight: 18,
    condition: () => true,
    build: ({ dynasty, ruler, rival, year, rng }) => ({
      id: `evt_guild_${year}_${Math.floor(rng() * 99999)}`,
      year,
      dynastyId: dynasty.id,
      targetDynastyId: rival?.id,
      characterId: ruler?.id,
      category: 'trade',
      title: 'Merchant Guild Charter',
      description: `Foreign guildmasters offer to establish a chartered market road through your territory in exchange for reduced customs duties.`,
      choices: [
        {
          id: 'grant_charter',
          label: 'Grant the Charter',
          summary: '+55 Gold, +15 Food, +10 Opinion',
          effect: { gold: 55, food: 15, opinionDelta: 10 },
          outcomeText: `Caravans packed the roads, enriching markets across the realm.`,
        },
        {
          id: 'tax_hard',
          label: 'Enforce Royal Tariffs',
          summary: '+25 Gold, +30 Prestige, trait check',
          effect: { gold: 25, prestige: 30, addTraitId: 'greedy' },
          outcomeText: `You kept the crown's monopoly tight, earning a reputation for shrewdness.`,
        },
      ],
    }),
  },

  // Map-aware Wesnoth-style events (once per ruler so heirs can experience them again!)
  {
    id: 'river_farm_flood',
    category: 'unrest',
    weight: 26,
    onceScope: 'ruler',
    condition: ({ map, dynasty }) =>
      matchOwnedHexes(map, dynasty.id, { structures: ['farm'], hasRiver: true }).length > 0,
    build: ({ map, dynasty, ruler, year, rng }) => {
      const hex = matchOwnedHexes(map, dynasty.id, { structures: ['farm'], hasRiver: true })[0];
      return {
        id: `evt_flood_${year}_${Math.floor(rng() * 99999)}`,
        year,
        dynastyId: dynasty.id,
        characterId: ruler?.id,
        category: 'unrest',
        title: `River Floods at ${hex?.name || `(${hex?.q},${hex?.r})`}`,
        description: `Spring runoff spilled over the banks near your irrigated river farms. Shoring up the dikes now saves the harvest but costs coin.`,
        choices: [
          {
            id: 'rebuild_dikes',
            label: 'Reinforce the Dikes',
            summary: '-35 Gold → +35 Food, +25 Prestige',
            effect: { gold: -35, food: 35, prestige: 25 },
            outcomeText: `Silt-rich soil yielded a bumper harvest along the repaired riverbanks.`,
          },
          {
            id: 'let_drain',
            label: 'Let Fields Drain Naturally',
            summary: '-25 Food → Save treasury',
            effect: { food: -25 },
            outcomeText: `Granaries thinned slightly, though the crown treasury remained untouched.`,
          },
        ],
      };
    },
  },
  {
    id: 'mountain_mine_vein',
    category: 'trade',
    weight: 24,
    onceScope: 'ruler',
    condition: ({ map, dynasty }) =>
      matchOwnedHexes(map, dynasty.id, { terrains: ['hills', 'mountain'], structures: ['mine'] }).length > 0,
    build: ({ map, dynasty, ruler, year, rng }) => {
      const hex = matchOwnedHexes(map, dynasty.id, { terrains: ['hills', 'mountain'], structures: ['mine'] })[0];
      return {
        id: `evt_vein_${year}_${Math.floor(rng() * 99999)}`,
        year,
        dynastyId: dynasty.id,
        characterId: ruler?.id,
        category: 'trade',
        title: `Rich Ore Vein at ${hex?.name || `(${hex?.q},${hex?.r})`}`,
        description: `Miners tunneling deep beneath your ridge struck a gleaming seam of ore. Decide whether to mint royal coin or forge arms for your levies.`,
        choices: [
          {
            id: 'mint_coin',
            label: 'Mint Royal Coinage',
            summary: '+75 Gold, +15 Prestige',
            effect: { gold: 75, prestige: 15 },
            outcomeText: `Freshly struck sovereigns flooded the treasury of Dynasty ${dynasty.name}.`,
          },
          {
            id: 'forge_arms',
            label: 'Arm the Garrisons',
            summary: '+90 Levies, +25 Prestige',
            effect: { levies: 90, prestige: 25 },
            outcomeText: `Iron-clad pikemen bolstered your frontier keeps.`,
          },
        ],
      };
    },
  },
  {
    id: 'harbor_storm_boom',
    category: 'trade',
    weight: 24,
    onceScope: 'dynasty',
    condition: ({ map, dynasty }) =>
      matchOwnedHexes(map, dynasty.id, { structures: ['port'] }).length > 0,
    build: ({ dynasty, ruler, year, rng }) => ({
      id: `evt_port_${year}_${Math.floor(rng() * 99999)}`,
      year,
      dynastyId: dynasty.id,
      characterId: ruler?.id,
      category: 'trade',
      title: 'Grand Harbor Trade Charter',
      description: `Sea captains from distant shores want to anchor permanently in Dynasty ${dynasty.name}'s harbor—a once-in-a-bloodline opportunity to establish a lasting maritime lane.`,
      choices: [
        {
          id: 'sponsor_fleet',
          label: 'Sponsor the Merchant Fleet',
          summary: '+90 Gold, +50 Prestige',
          effect: { gold: 90, prestige: 50 },
          outcomeText: `Your harbor became famed across the inland sea.`,
        },
        {
          id: 'fortify_dock',
          label: 'Build Naval Defenses',
          summary: '+80 Levies, +35 Prestige',
          effect: { levies: 80, prestige: 35 },
          outcomeText: `Coastal towers secured your sea lanes for generations.`,
        },
      ],
    }),
  },
  {
    id: 'coronation_oath',
    category: 'intrigue',
    weight: 22,
    onceScope: 'ruler',
    condition: ({ ruler }) => Boolean(ruler && ruler.age >= 20),
    build: ({ dynasty, ruler, year, rng }) => ({
      id: `evt_oath_${year}_${Math.floor(rng() * 99999)}`,
      year,
      dynastyId: dynasty.id,
      characterId: ruler?.id,
      category: 'intrigue',
      title: `Oath of the Realm: ${ruler?.name ?? dynasty.name}`,
      description: `Nobles await a defining decree to mark ${ruler?.name ?? 'the ruler'}'s reign. Will you champion justice or reward loyalists?`,
      choices: [
        {
          id: 'champion_justice',
          label: 'Uphold Fair Law',
          summary: '+40 Prestige, +12 Opinion, gain Just trait',
          effect: { prestige: 40, opinionDelta: 12, addTraitId: 'just' },
          outcomeText: `Chroniclers hailed a fair and lawful reign.`,
        },
        {
          id: 'reward_loyalists',
          label: 'Seize Old Tolls',
          summary: '+60 Gold, -8 Opinion',
          effect: { gold: 60, opinionDelta: -8 },
          outcomeText: `The crown coffers swelled while rivals grumbled softly.`,
        },
      ],
    }),
  },

  // Memory-reactive events (cast directly from PoliticalMemory records)
  {
    id: 'old_snub_resurfaces',
    category: 'intrigue',
    weight: 26,
    onceScope: 'ruler',
    condition: ({ map, dynasty, rival }) =>
      Boolean(
        rival &&
          getMemoriesBetween(map, dynasty.id, rival.id).some(
            (m) => m.kind === 'snub' || m.kind === 'betrayal' || m.kind === 'war_loss',
          ),
      ),
    build: ({ map, dynasty, ruler, rival, year, rng }) => {
      const mem = getMemoriesBetween(map, dynasty.id, rival!.id).find(
        (m) => m.kind === 'snub' || m.kind === 'betrayal' || m.kind === 'war_loss',
      )!;
      return {
        id: `evt_snub_${year}_${Math.floor(rng() * 99999)}`,
        year,
        dynastyId: dynasty.id,
        targetDynastyId: rival!.id,
        characterId: ruler?.id,
        category: 'intrigue',
        title: `Old Wound Remembered: ${rival!.name}`,
        description: `Court elders still speak of ${mem.year}: “${mem.reason}.” Envoys from ${rival!.name} ask whether Dynasty ${dynasty.name} is ready to bury the past.`,
        choices: [
          {
            id: 'forgive_snub',
            label: 'Extend Reconciliation',
            summary: `-20 Prestige → +20 Opinion with ${rival!.name}`,
            effect: { prestige: -20, opinionDelta: 20 },
            outcomeText: `Old grievances softened as envoys exchanged gifts.`,
          },
          {
            id: 'remember_grudge',
            label: 'Swear We Never Forget',
            summary: `+35 Prestige → -10 Opinion with ${rival!.name}`,
            effect: { prestige: 35, opinionDelta: -10 },
            outcomeText: `Your bannermen roared approval—the rivalry endures.`,
          },
        ],
      };
    },
  },
  {
    id: 'debt_of_honor',
    category: 'wedding',
    weight: 22,
    onceScope: 'ruler',
    condition: ({ map, dynasty, rival }) =>
      Boolean(
        rival &&
          getMemoriesBetween(map, dynasty.id, rival.id).some(
            (m) => m.kind === 'marriage' || m.kind === 'favor',
          ),
      ),
    build: ({ map, dynasty, ruler, rival, year, rng }) => {
      const mem = getMemoriesBetween(map, dynasty.id, rival!.id).find(
        (m) => m.kind === 'marriage' || m.kind === 'favor',
      )!;
      return {
        id: `evt_honor_${year}_${Math.floor(rng() * 99999)}`,
        year,
        dynastyId: dynasty.id,
        targetDynastyId: rival!.id,
        characterId: ruler?.id,
        category: 'wedding',
        title: `Debt of Honor: ${rival!.name}`,
        description: `Recalling ${mem.year} (“${mem.reason}”), Dynasty ${rival!.name} offers a goodwill gift of coin or veteran guards.`,
        choices: [
          {
            id: 'accept_coin',
            label: 'Accept Treasury Gift',
            summary: '+45 Gold, +10 Opinion',
            effect: { gold: 45, opinionDelta: 10 },
            outcomeText: `Old friendships proved richer than border tolls.`,
          },
          {
            id: 'accept_guard',
            label: 'Accept Honor Guard',
            summary: '+60 Levies, +20 Prestige',
            effect: { levies: 60, prestige: 20 },
            outcomeText: `Allied veterans marched beneath your keep’s banner.`,
          },
        ],
      };
    },
  },
];

/**
 * Selects an eligible weighted event template using injectable RNG
 * and records any dynasty/ruler milestone key on `map.firedEventIds`.
 */
export function pickRegisteredEvent(
  map: HexMapData,
  dynasty: Dynasty,
  ruler: Character | null,
  rival: Dynasty | undefined,
  rng: RngFn,
): ActiveEventCard | null {
  const fired = new Set(map.firedEventIds ?? []);
  const ctx: EventEvalContext = {
    map,
    dynasty,
    ruler,
    rival,
    year: map.settings.currentYear,
    rng,
  };

  const eligible = EVENT_REGISTRY.filter((tpl) => {
    const key = firedKeyForTemplate(tpl, dynasty.id, ruler?.id);
    if (key && fired.has(key)) return false;
    return tpl.condition(ctx);
  });

  if (eligible.length === 0) return null;

  const totalWeight = eligible.reduce((s, t) => s + t.weight, 0);
  let ticket = rng() * totalWeight;
  let chosen = eligible[0];
  for (const tpl of eligible) {
    ticket -= tpl.weight;
    if (ticket <= 0) {
      chosen = tpl;
      break;
    }
  }

  const key = firedKeyForTemplate(chosen, dynasty.id, ruler?.id);
  recordFiredEvent(map, key);
  return chosen.build(ctx);
}
