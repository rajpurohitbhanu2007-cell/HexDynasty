import {
  RESOURCE_LIST,
  RESOURCE_MAP,
  STRUCTURE_LIST,
  STRUCTURE_MAP,
  TERRAIN_LIST,
  TERRAIN_MAP,
  type ResourceDef,
  type StructureDef,
  type TerrainDef,
} from './catalog';
import { TRAIT_LIST, TRAIT_MAP } from './dynastyData';
import type { ModifierRule } from './modifiers';
import type {
  CharacterTrait,
  GovernmentType,
  ResourceType,
  StructureType,
  TerrainType,
  TileFeature,
} from './types';

export interface FeatureDef {
  id: TileFeature;
  label: string;
  summary: string;
  rules: ModifierRule[];
}

export interface GovernmentDef {
  id: GovernmentType;
  label: string;
  color: string;
  summary: string;
  rules: ModifierRule[];
}

export interface LegacyDef {
  id: string;
  label: string;
  summary: string;
  rules: ModifierRule[];
}

export interface StructureRulesetEntry extends StructureDef {
  rules: ModifierRule[];
}

export interface TraitRulesetEntry extends CharacterTrait {
  rules: ModifierRule[];
}

/**
 * Read-only Ruleset inspired by Unciv's RuleSet architecture:
 * all static game definitions live here and are NEVER serialized into saves.
 */
export interface Ruleset {
  version: number;
  terrains: Record<TerrainType, TerrainDef>;
  features: Record<TileFeature, FeatureDef>;
  resources: Record<ResourceType, ResourceDef>;
  structures: Record<StructureType, StructureRulesetEntry>;
  traits: Record<string, TraitRulesetEntry>;
  governments: Record<GovernmentType, GovernmentDef>;
  legacies: Record<string, LegacyDef>;
}

export const FEATURE_LIST: FeatureDef[] = [
  { id: 'none', label: 'None', summary: 'No extra feature layer.', rules: [] },
  {
    id: 'woods',
    label: 'Woods',
    summary: '+1 Prod, +1 Defense (can layer onto hills or plains).',
    rules: [
      { kind: 'yield_flat', target: 'tile', yield: 'production', amount: 1, label: 'Wooded tile' },
      { kind: 'yield_flat', target: 'tile', yield: 'defense', amount: 1, label: 'Tree cover' },
    ],
  },
  {
    id: 'wetland',
    label: 'Wetland',
    summary: '+1 Food, +1 Defense (marshy reeds & flooded ditches).',
    rules: [
      { kind: 'yield_flat', target: 'tile', yield: 'food', amount: 1, label: 'Wetland flora' },
      { kind: 'yield_flat', target: 'tile', yield: 'defense', amount: 1, label: 'Boggy footing' },
    ],
  },
];

export const FEATURE_MAP: Record<TileFeature, FeatureDef> = Object.fromEntries(
  FEATURE_LIST.map((f) => [f.id, f]),
) as Record<TileFeature, FeatureDef>;

const STRUCTURE_MODIFIER_RULES: Record<StructureType, ModifierRule[]> = {
  none: [],
  farm: [
    { kind: 'yield_if_river', target: 'tile', yield: 'food', amount: 1, label: 'River irrigation' },
    { kind: 'yield_on_resource', target: 'tile', resource: 'wheat', yield: 'food', amount: 1, label: 'Wheat synergy' },
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { structures: ['farm'] },
      yield: 'food',
      amount: 1,
      maxCount: 2,
      label: 'Adjacent farms',
    },
  ],
  mine: [
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { terrains: ['mountain', 'hills'] },
      yield: 'production',
      amount: 1,
      maxCount: 3,
      label: 'Mountain/Hill ridge',
    },
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { terrains: ['mountain', 'hills'] },
      yield: 'gold',
      amount: 1,
      maxCount: 2,
      label: 'Mountain/Hill ridge',
    },
  ],
  lumber_mill: [
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { terrains: ['forest'] },
      yield: 'production',
      amount: 1,
      maxCount: 3,
      label: 'Adjacent forests',
    },
    { kind: 'yield_if_river', target: 'tile', yield: 'production', amount: 1, label: 'River timber drive' },
  ],
  market: [
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { structures: ['city', 'port', 'village'] },
      yield: 'gold',
      amount: 2,
      label: 'Nearby trade hubs',
    },
    { kind: 'yield_if_river', target: 'tile', yield: 'gold', amount: 2, label: 'River trade' },
  ],
  city: [
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { structures: ['market', 'port'] },
      yield: 'gold',
      amount: 2,
      label: 'Guild & harbor links',
    },
    { kind: 'yield_if_river', target: 'tile', yield: 'gold', amount: 2, label: 'Riverfront city' },
  ],
  village: [
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { structures: ['farm'] },
      yield: 'food',
      amount: 1,
      label: 'Surrounding farms',
    },
  ],
  castle: [
    {
      kind: 'yield_on_terrain',
      target: 'tile',
      terrains: ['hills', 'mountain'],
      yield: 'defense',
      amount: 2,
      label: 'High ground keep',
    },
    { kind: 'yield_if_river', target: 'tile', yield: 'defense', amount: 2, label: 'River moat' },
  ],
  temple: [
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { structures: ['wonder', 'city'] },
      yield: 'prestige',
      amount: 2,
      label: 'Pilgrimage links',
    },
  ],
  port: [
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { terrains: ['coast'], structures: ['city'] },
      yield: 'gold',
      amount: 2,
      maxCount: 4,
      label: 'Sea lanes',
    },
  ],
  watchtower: [
    {
      kind: 'yield_if_adjacent',
      target: 'tile',
      match: { foreignBorder: true },
      yield: 'defense',
      amount: 2,
      label: 'Frontier watch',
    },
    {
      kind: 'yield_on_terrain',
      target: 'tile',
      terrains: ['hills', 'mountain'],
      yield: 'defense',
      amount: 1,
      label: 'Vantage point',
    },
  ],
  wonder: [
    {
      kind: 'yield_per_adjacent',
      target: 'tile',
      match: { structures: ['city', 'temple'] },
      yield: 'prestige',
      amount: 2,
      label: 'Pilgrimage center',
    },
  ],
};

export const GOVERNMENT_MAP: Record<GovernmentType, GovernmentDef> = {
  feudal: {
    id: 'feudal',
    label: 'Feudal',
    color: '#c44536',
    summary: '+10% Levies, +5% Prestige (vassal knights & fortified keeps).',
    rules: [
      { kind: 'realm_pct', target: 'dynasty', metric: 'levyModifierPct', amount: 10, label: 'Feudal Levies' },
      { kind: 'realm_pct', target: 'dynasty', metric: 'prestigePct', amount: 5, label: 'Chivalric Court' },
    ],
  },
  republic: {
    id: 'republic',
    label: 'Republic',
    color: '#2b9c7e',
    summary: '+15% Gold Income, -5% Levies (merchant charters & guild fleets).',
    rules: [
      { kind: 'realm_pct', target: 'dynasty', metric: 'goldIncomePct', amount: 15, label: 'Guild Trade' },
      { kind: 'realm_pct', target: 'dynasty', metric: 'levyModifierPct', amount: -5, label: 'Citizen Militia' },
    ],
  },
  tribal: {
    id: 'tribal',
    label: 'Tribal',
    color: '#4e6e8e',
    summary: '+18% Levies, -10% Gold Income (warband muster over coinage).',
    rules: [
      { kind: 'realm_pct', target: 'dynasty', metric: 'levyModifierPct', amount: 18, label: 'Clan Warbands' },
      { kind: 'realm_pct', target: 'dynasty', metric: 'goldIncomePct', amount: -10, label: 'Barter Economy' },
    ],
  },
  theocracy: {
    id: 'theocracy',
    label: 'Theocracy',
    color: '#7a4b9e',
    summary: '+20% Prestige, +10% Dev Growth (monastic learning & pilgrimage).',
    rules: [
      { kind: 'realm_pct', target: 'dynasty', metric: 'prestigePct', amount: 20, label: 'Sacred Authority' },
      { kind: 'realm_pct', target: 'dynasty', metric: 'devGrowthPct', amount: 10, label: 'Scriptoria' },
    ],
  },
  clan: {
    id: 'clan',
    label: 'Clan',
    color: '#c98a32',
    summary: '+8% Levies, +8% Gold Income (kinship taxation & loyalty).',
    rules: [
      { kind: 'realm_pct', target: 'dynasty', metric: 'levyModifierPct', amount: 8, label: 'Kin Muster' },
      { kind: 'realm_pct', target: 'dynasty', metric: 'goldIncomePct', amount: 8, label: 'Clan Tribute' },
    ],
  },
};

export const LEGACY_LIST: LegacyDef[] = [
  {
    id: 'Fortress Builders',
    label: 'Fortress Builders',
    summary: '+6% Levies when holding at least one Castle Keep.',
    rules: [
      {
        kind: 'realm_pct',
        target: 'dynasty',
        metric: 'levyModifierPct',
        amount: 6,
        label: 'Fortress Builders',
        when: { ownsStructure: 'castle' },
      },
    ],
  },
  {
    id: 'Line of Wardens',
    label: 'Line of Wardens',
    summary: '+5% Prestige across marches.',
    rules: [{ kind: 'realm_pct', target: 'dynasty', metric: 'prestigePct', amount: 5, label: 'Line of Wardens' }],
  },
  {
    id: 'Golden Treasury',
    label: 'Golden Treasury',
    summary: '+10% Gold Income from royal mints.',
    rules: [{ kind: 'realm_pct', target: 'dynasty', metric: 'goldIncomePct', amount: 10, label: 'Golden Treasury' }],
  },
  {
    id: 'Radiant Legitimacy',
    label: 'Radiant Legitimacy',
    summary: '+10% Prestige from sovereign rites.',
    rules: [{ kind: 'realm_pct', target: 'dynasty', metric: 'prestigePct', amount: 10, label: 'Radiant Legitimacy' }],
  },
  {
    id: 'Winter Raiders',
    label: 'Winter Raiders',
    summary: '+8% Levies from northern veterans.',
    rules: [{ kind: 'realm_pct', target: 'dynasty', metric: 'levyModifierPct', amount: 8, label: 'Winter Raiders' }],
  },
  {
    id: 'Hardy Kin',
    label: 'Hardy Kin',
    summary: '+5% Dev Growth in frontier holds.',
    rules: [{ kind: 'realm_pct', target: 'dynasty', metric: 'devGrowthPct', amount: 5, label: 'Hardy Kin' }],
  },
  {
    id: 'Harbor Guilds',
    label: 'Harbor Guilds',
    summary: '+12% Gold Income when controlling a Harbor Port.',
    rules: [
      {
        kind: 'realm_pct',
        target: 'dynasty',
        metric: 'goldIncomePct',
        amount: 12,
        label: 'Harbor Guilds',
        when: { ownsStructure: 'port' },
      },
    ],
  },
  {
    id: 'Silver Tongues',
    label: 'Silver Tongues',
    summary: '+8% Prestige while holding an active Alliance.',
    rules: [
      {
        kind: 'realm_pct',
        target: 'dynasty',
        metric: 'prestigePct',
        amount: 8,
        label: 'Silver Tongues',
        when: { hasAlly: true },
      },
    ],
  },
  {
    id: 'Monastic Order',
    label: 'Monastic Order',
    summary: '+12% Dev Growth when controlling a Temple.',
    rules: [
      {
        kind: 'realm_pct',
        target: 'dynasty',
        metric: 'devGrowthPct',
        amount: 12,
        label: 'Monastic Order',
        when: { ownsStructure: 'temple' },
      },
    ],
  },
  {
    id: 'Sacred Bloodline',
    label: 'Sacred Bloodline',
    summary: '+12% Prestige from consecrated lineage.',
    rules: [{ kind: 'realm_pct', target: 'dynasty', metric: 'prestigePct', amount: 12, label: 'Sacred Bloodline' }],
  },
];

export const LEGACY_MAP: Record<string, LegacyDef> = Object.fromEntries(
  LEGACY_LIST.map((l) => [l.id, l]),
);

const structuresWithRules: Record<StructureType, StructureRulesetEntry> = Object.fromEntries(
  STRUCTURE_LIST.map((s) => [s.id, { ...s, rules: STRUCTURE_MODIFIER_RULES[s.id] }]),
) as Record<StructureType, StructureRulesetEntry>;

const traitsWithRules: Record<string, TraitRulesetEntry> = Object.fromEntries(
  TRAIT_LIST.map((t) => {
    const rules: ModifierRule[] = Object.entries(t.modifiers)
      .filter(([, v]) => typeof v === 'number' && v !== 0)
      .map(([stat, amount]) => ({
        kind: 'stat_bonus',
        target: 'character',
        stat: stat as keyof typeof t.modifiers,
        amount: amount!,
        label: t.name,
      }));
    return [t.id, { ...t, rules }];
  }),
);

export const DEFAULT_RULESET: Ruleset = {
  version: 2,
  terrains: TERRAIN_MAP,
  features: FEATURE_MAP,
  resources: RESOURCE_MAP,
  structures: structuresWithRules,
  traits: traitsWithRules,
  governments: GOVERNMENT_MAP,
  legacies: LEGACY_MAP,
};

/**
 * Collect all realm-level ModifierRules active for a dynasty
 * (from its Government archetype + Bloodline Legacies).
 */
export function getDynastyRules(
  governmentTag: GovernmentType,
  legacies: readonly string[],
  ruleset: Ruleset = DEFAULT_RULESET,
): ModifierRule[] {
  const rules: ModifierRule[] = [];
  const gov = ruleset.governments[governmentTag];
  if (gov) rules.push(...gov.rules);
  for (const legId of legacies) {
    const leg = ruleset.legacies[legId];
    if (leg) rules.push(...leg.rules);
  }
  return rules;
}

/**
 * Static Ruleset validator inspired by Unciv's UniqueTarget checker.
 * Verifies every rule references valid terrains/resources/structures and targets.
 */
export function validateRuleset(ruleset: Ruleset = DEFAULT_RULESET): string[] {
  const errors: string[] = [];

  for (const t of TERRAIN_LIST) {
    if (!ruleset.terrains[t.id]) errors.push(`Missing terrain in ruleset: ${t.id}`);
  }
  for (const f of FEATURE_LIST) {
    const entry = ruleset.features[f.id];
    if (!entry) {
      errors.push(`Missing feature in ruleset: ${f.id}`);
      continue;
    }
    for (const rule of entry.rules) {
      if (rule.target !== 'tile') {
        errors.push(`Feature '${f.id}' has non-tile rule target '${rule.target}'.`);
      }
    }
  }
  for (const r of RESOURCE_LIST) {
    if (!ruleset.resources[r.id]) errors.push(`Missing resource in ruleset: ${r.id}`);
  }
  for (const s of STRUCTURE_LIST) {
    const entry = ruleset.structures[s.id];
    if (!entry) {
      errors.push(`Missing structure in ruleset: ${s.id}`);
      continue;
    }
    for (const rule of entry.rules) {
      if (rule.target !== 'tile') {
        errors.push(`Structure '${s.id}' has non-tile rule target '${rule.target}'.`);
      }
      if (rule.kind === 'yield_on_resource' && !RESOURCE_MAP[rule.resource]) {
        errors.push(`Structure '${s.id}' references unknown resource '${rule.resource}'.`);
      }
      if (rule.kind === 'yield_on_terrain') {
        for (const tid of rule.terrains) {
          if (!TERRAIN_MAP[tid]) errors.push(`Structure '${s.id}' references unknown terrain '${tid}'.`);
        }
      }
      if (rule.kind === 'yield_per_adjacent' || rule.kind === 'yield_if_adjacent') {
        for (const tid of rule.match.terrains ?? []) {
          if (!TERRAIN_MAP[tid]) errors.push(`Structure '${s.id}' adj rule references unknown terrain '${tid}'.`);
        }
        for (const sid of rule.match.structures ?? []) {
          if (!STRUCTURE_MAP[sid]) errors.push(`Structure '${s.id}' adj rule references unknown structure '${sid}'.`);
        }
      }
    }
  }
  for (const tr of TRAIT_LIST) {
    const entry = ruleset.traits[tr.id];
    if (!entry) {
      errors.push(`Missing trait in ruleset: ${tr.id}`);
      continue;
    }
    if (!TRAIT_MAP[tr.id]) errors.push(`Trait mismatch: ${tr.id}`);
    for (const rule of entry.rules) {
      if (rule.target !== 'character') {
        errors.push(`Trait '${tr.id}' has non-character rule target '${rule.target}'.`);
      }
    }
  }
  for (const gov of Object.values(ruleset.governments)) {
    for (const rule of gov.rules) {
      if (rule.target !== 'dynasty') {
        errors.push(`Government '${gov.id}' has non-dynasty rule target '${rule.target}'.`);
      }
    }
  }
  for (const leg of Object.values(ruleset.legacies)) {
    for (const rule of leg.rules) {
      if (rule.target !== 'dynasty') {
        errors.push(`Legacy '${leg.id}' has non-dynasty rule target '${rule.target}'.`);
      }
    }
  }

  return errors;
}
