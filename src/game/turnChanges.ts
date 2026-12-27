/**
 * Lightweight deterministic PRNG (Mulberry32) used for reproducible
 * simulation runs, soak tests, and replay debugging without external deps.
 */
export type RngFn = () => number;

export function createSeededRng(seed: number): RngFn {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ephemeral in-memory audit record emitted per turn (TripleA-inspired Change).
 * Intentionally NOT serialized inside localStorage saves or JSON exports.
 */
export type TurnChangeKind =
  | 'age_tick'
  | 'title_repair'
  | 'treasury_delta'
  | 'birth'
  | 'death'
  | 'succession'
  | 'scheme_resolved'
  | 'alliance_formed'
  | 'claim_fabricated'
  | 'war_resolved'
  | 'faction_updated'
  | 'story_arc_beat';

export interface TurnChange {
  kind: TurnChangeKind;
  year: number;
  dynastyId?: string;
  characterId?: string;
  hexKey?: string;
  summary: string;
}
