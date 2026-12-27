import type { RngFn } from './turnChanges';
import type { HexMapData, MemoryKind, PoliticalMemory } from './types';

export const MAX_MEMORIES = 120;

export interface RecordMemoryInput {
  year: number;
  kind: MemoryKind;
  subjectDynastyId: string;
  subjectCharId?: string;
  objectDynastyId?: string;
  objectCharId?: string;
  reason: string;
  salience: 1 | 2 | 3;
  /** Strictly for event weighting and UI display in v0.9 (never double-counted onto opinion). */
  opinionHint: number;
}

/**
 * Trims oldest low-salience memories first so `salience === 3` grudges/honors survive.
 */
export function pruneOldMemories(list: PoliticalMemory[], max = MAX_MEMORIES): PoliticalMemory[] {
  if (list.length <= max) return list;
  const keep: PoliticalMemory[] = [];
  const dropCandidates: PoliticalMemory[] = [];
  for (const m of list) {
    if (m.salience === 3) keep.push(m);
    else dropCandidates.push(m);
  }
  const budget = Math.max(0, max - keep.length);
  const trimmedLow = dropCandidates
    .sort((a, b) => b.year - a.year || b.salience - a.salience)
    .slice(0, budget);
  const combined = [...keep, ...trimmedLow].sort((a, b) => b.year - a.year);
  return combined.slice(0, max);
}

export function recordMemory(
  map: HexMapData,
  input: RecordMemoryInput,
  rng: RngFn = Math.random,
): PoliticalMemory {
  const mem: PoliticalMemory = {
    id: `mem_${input.year}_${Math.floor(rng() * 1_000_000)}`,
    ...input,
  };
  const next = [mem, ...(map.memories ?? [])];
  map.memories = pruneOldMemories(next);
  return mem;
}

export function getMemoriesBetween(
  map: HexMapData,
  dynA: string,
  dynB: string,
): PoliticalMemory[] {
  return (map.memories ?? []).filter(
    (m) =>
      (m.subjectDynastyId === dynA && m.objectDynastyId === dynB) ||
      (m.subjectDynastyId === dynB && m.objectDynastyId === dynA),
  );
}

export function getRecentMemoriesForChar(
  map: HexMapData,
  charId: string,
  dynastyId: string,
  limit = 5,
): PoliticalMemory[] {
  return (map.memories ?? [])
    .filter(
      (m) =>
        m.subjectCharId === charId ||
        m.objectCharId === charId ||
        m.subjectDynastyId === dynastyId ||
        m.objectDynastyId === dynastyId,
    )
    .sort((a, b) => b.year - a.year || b.salience - a.salience)
    .slice(0, limit);
}
