import type {
  CharacterAttributes,
  HexTile,
  HexYields,
  ResourceType,
  StructureType,
  TerrainType,
} from './types';

export type ModifierTarget = 'tile' | 'character' | 'dynasty';

export type YieldKey = keyof HexYields;
export type StatKey = keyof CharacterAttributes;
export type RealmMetricKey = 'goldIncomePct' | 'levyModifierPct' | 'devGrowthPct' | 'prestigePct';

/**
 * OpenRA-inspired conditional gate attached optionally to any ModifierRule
 * (mirrors `PauseOnCondition` without touching turn-tick logic).
 */
export interface ModifierCondition {
  hasAlly?: boolean;
  minThreat?: number;
  ownsStructure?: StructureType;
  ownsRiverHex?: boolean;
}

export interface ModifierContext {
  hasAlly: boolean;
  threat: number;
  ownedStructures: ReadonlySet<StructureType>;
  ownsRiverHex: boolean;
}

export function conditionMatches(
  when: ModifierCondition | undefined,
  ctx: ModifierContext | undefined,
): boolean {
  if (!when) return true;
  if (!ctx) return false;
  if (when.hasAlly !== undefined && ctx.hasAlly !== when.hasAlly) return false;
  if (when.minThreat !== undefined && ctx.threat < when.minThreat) return false;
  if (when.ownsStructure !== undefined && !ctx.ownedStructures.has(when.ownsStructure)) return false;
  if (when.ownsRiverHex !== undefined && ctx.ownsRiverHex !== when.ownsRiverHex) return false;
  return true;
}

export interface AdjacentMatcher {
  terrains?: TerrainType[];
  structures?: StructureType[];
  /** Matches if neighbor is owned by a different ownerId (frontier border) */
  foreignBorder?: boolean;
}

/**
 * Strongly typed "Lite Uniques" discriminated union inspired by Unciv's
 * data-driven modifier architecture—without needing a string parser.
 */
export type ModifierRule =
  | {
      kind: 'yield_flat';
      target: 'tile';
      yield: YieldKey;
      amount: number;
      label: string;
    }
  | {
      kind: 'yield_if_river';
      target: 'tile';
      yield: YieldKey;
      amount: number;
      label: string;
    }
  | {
      kind: 'yield_on_resource';
      target: 'tile';
      resource: ResourceType;
      yield: YieldKey;
      amount: number;
      label: string;
    }
  | {
      kind: 'yield_on_terrain';
      target: 'tile';
      terrains: TerrainType[];
      yield: YieldKey;
      amount: number;
      label: string;
    }
  | {
      kind: 'yield_per_adjacent';
      target: 'tile';
      match: AdjacentMatcher;
      yield: YieldKey;
      amount: number;
      /** Optional cap on the matched neighbor count (not total bonus) */
      maxCount?: number;
      label: string;
    }
  | {
      kind: 'yield_if_adjacent';
      target: 'tile';
      match: AdjacentMatcher;
      yield: YieldKey;
      amount: number;
      label: string;
    }
  | {
      kind: 'stat_bonus';
      target: 'character';
      stat: StatKey;
      amount: number;
      label: string;
    }
  | {
      kind: 'realm_pct';
      target: 'dynasty';
      metric: RealmMetricKey;
      amount: number;
      label: string;
      when?: ModifierCondition;
    };

/**
 * Lightweight equivalent of Unciv's `UniqueMap`: indexes modifier rules
 * by `kind` for O(1) category lookup without scanning unrelated rules.
 */
export class ModifierIndex {
  private readonly byKind = new Map<ModifierRule['kind'], ModifierRule[]>();

  constructor(rules: readonly ModifierRule[]) {
    for (const rule of rules) {
      const list = this.byKind.get(rule.kind);
      if (list) list.push(rule);
      else this.byKind.set(rule.kind, [rule]);
    }
  }

  getByKind<K extends ModifierRule['kind']>(
    kind: K,
  ): Extract<ModifierRule, { kind: K }>[] {
    return (this.byKind.get(kind) ?? []) as Extract<ModifierRule, { kind: K }>[];
  }

  get size(): number {
    let total = 0;
    for (const list of this.byKind.values()) total += list.length;
    return total;
  }
}

export function createZeroYields(): HexYields {
  return {
    food: 0,
    gold: 0,
    production: 0,
    levies: 0,
    prestige: 0,
    defense: 0,
  };
}

function neighborMatches(tile: HexTile, neighbor: HexTile, match: AdjacentMatcher): boolean {
  if (match.foreignBorder) {
    return Boolean(neighbor.ownerId && neighbor.ownerId !== tile.ownerId);
  }
  if (match.terrains?.includes(neighbor.terrain)) return true;
  if (match.structures?.includes(neighbor.structure)) return true;
  return false;
}

function yieldDisplayName(y: YieldKey): string {
  switch (y) {
    case 'food':
      return 'Food';
    case 'gold':
      return 'Gold';
    case 'production':
      return 'Prod';
    case 'levies':
      return 'Levies';
    case 'prestige':
      return 'Prestige';
    case 'defense':
      return 'Defense';
  }
}

/**
 * Evaluates all `target: 'tile'` ModifierRules against a hex and its neighbors.
 */
export function evaluateTileModifiers(
  rules: readonly ModifierRule[],
  tile: HexTile,
  neighbors: readonly HexTile[],
): { bonus: HexYields; notes: string[] } {
  const bonus = createZeroYields();
  const notes: string[] = [];
  if (rules.length === 0) return { bonus, notes };

  const hasRiver = tile.riverEdges.length > 0;
  const idx = new ModifierIndex(rules);

  for (const r of idx.getByKind('yield_flat')) {
    bonus[r.yield] += r.amount;
    notes.push(`${r.amount >= 0 ? '+' : ''}${r.amount} ${yieldDisplayName(r.yield)} (${r.label})`);
  }

  for (const r of idx.getByKind('yield_if_river')) {
    if (hasRiver) {
      bonus[r.yield] += r.amount;
      notes.push(`${r.amount >= 0 ? '+' : ''}${r.amount} ${yieldDisplayName(r.yield)} (${r.label})`);
    }
  }

  for (const r of idx.getByKind('yield_on_resource')) {
    if (tile.resource === r.resource) {
      bonus[r.yield] += r.amount;
      notes.push(`${r.amount >= 0 ? '+' : ''}${r.amount} ${yieldDisplayName(r.yield)} (${r.label})`);
    }
  }

  for (const r of idx.getByKind('yield_on_terrain')) {
    if (r.terrains.includes(tile.terrain)) {
      bonus[r.yield] += r.amount;
      notes.push(`${r.amount >= 0 ? '+' : ''}${r.amount} ${yieldDisplayName(r.yield)} (${r.label})`);
    }
  }

  for (const r of idx.getByKind('yield_if_adjacent')) {
    if (neighbors.some((n) => neighborMatches(tile, n, r.match))) {
      bonus[r.yield] += r.amount;
      notes.push(`${r.amount >= 0 ? '+' : ''}${r.amount} ${yieldDisplayName(r.yield)} (${r.label})`);
    }
  }

  for (const r of idx.getByKind('yield_per_adjacent')) {
    const rawCount = neighbors.filter((n) => neighborMatches(tile, n, r.match)).length;
    const count = r.maxCount !== undefined ? Math.min(r.maxCount, rawCount) : rawCount;
    if (count > 0) {
      const total = count * r.amount;
      bonus[r.yield] += total;
      notes.push(`${total >= 0 ? '+' : ''}${total} ${yieldDisplayName(r.yield)} (${r.label})`);
    }
  }

  return { bonus, notes };
}

export interface RealmModifierTotals {
  goldIncomePct: number;
  levyModifierPct: number;
  devGrowthPct: number;
  prestigePct: number;
  notes: string[];
}

/**
 * Evaluates all `target: 'dynasty'` percentage modifiers (Governments, Legacies, etc.).
 * Rules with a `when` gate only activate when `ctx` satisfies their condition.
 */
export function evaluateRealmModifiers(
  rules: readonly ModifierRule[],
  ctx?: ModifierContext,
): RealmModifierTotals {
  const totals: RealmModifierTotals = {
    goldIncomePct: 0,
    levyModifierPct: 0,
    devGrowthPct: 0,
    prestigePct: 0,
    notes: [],
  };
  const idx = new ModifierIndex(rules);
  for (const r of idx.getByKind('realm_pct')) {
    if (!conditionMatches(r.when, ctx)) continue;
    totals[r.metric] += r.amount;
    totals.notes.push(`${r.amount >= 0 ? '+' : ''}${r.amount}% ${r.label}`);
  }
  return totals;
}

/**
 * Evaluates all `target: 'character'` stat modifiers (Traits, Legacies, etc.).
 */
export function evaluateStatModifiers(
  rules: readonly ModifierRule[],
): Partial<CharacterAttributes> {
  const result: Partial<CharacterAttributes> = {};
  const idx = new ModifierIndex(rules);
  for (const r of idx.getByKind('stat_bonus')) {
    result[r.stat] = (result[r.stat] ?? 0) + r.amount;
  }
  return result;
}

export interface InspectedModifier {
  label: string;
  effectText: string;
  active: boolean;
  requirement?: string;
}

export function describeModifierCondition(when: ModifierCondition | undefined): string | undefined {
  if (!when) return undefined;
  const parts: string[] = [];
  if (when.ownsStructure) parts.push(`Owns ${when.ownsStructure}`);
  if (when.hasAlly !== undefined) parts.push(when.hasAlly ? 'Active alliance' : 'No alliance');
  if (when.minThreat !== undefined) parts.push(`Threat ≥ ${when.minThreat}`);
  if (when.ownsRiverHex !== undefined) parts.push(when.ownsRiverHex ? 'Controls river hex' : 'Landlocked');
  return parts.length > 0 ? `Requires: ${parts.join(', ')}` : undefined;
}

const METRIC_LABELS: Record<RealmMetricKey, string> = {
  goldIncomePct: 'Gold',
  levyModifierPct: 'Levies',
  devGrowthPct: 'Dev Growth',
  prestigePct: 'Prestige',
};

/**
 * Returns every dynasty-level modifier broken into active vs. unmet
 * so the UI can explain live conditional legacies transparently.
 */
export function inspectRealmModifiers(
  rules: readonly ModifierRule[],
  ctx: ModifierContext,
): { active: InspectedModifier[]; unmet: InspectedModifier[] } {
  const active: InspectedModifier[] = [];
  const unmet: InspectedModifier[] = [];
  const idx = new ModifierIndex(rules);
  for (const r of idx.getByKind('realm_pct')) {
    const item: InspectedModifier = {
      label: r.label,
      effectText: `${r.amount >= 0 ? '+' : ''}${r.amount}% ${METRIC_LABELS[r.metric]}`,
      active: conditionMatches(r.when, ctx),
      requirement: describeModifierCondition(r.when),
    };
    if (item.active) active.push(item);
    else unmet.push(item);
  }
  return { active, unmet };
}
