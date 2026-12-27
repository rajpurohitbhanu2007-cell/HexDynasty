import { adjustOpinion, findRulerForDynasty } from './diplomacy';
import { recordMemory } from './memory';
import type { RngFn, TurnChange } from './turnChanges';
import type { ActiveStoryArc, ChronicleEntry, HexMapData } from './types';

export const MAX_ACTIVE_ARCS = 3;
export const MAX_ARCS_PER_DYNASTY = 2;

export interface StoryArcBeat {
  title: (map: HexMapData, arc: ActiveStoryArc) => string;
  detail: (map: HexMapData, arc: ActiveStoryArc) => string;
  apply: (map: HexMapData, arc: ActiveStoryArc, year: number, rng: RngFn) => void;
}

export interface StoryArcTemplate {
  id: string;
  name: string;
  /** Minimum years between consecutive beats */
  beatInterval: number;
  tryStart: (map: HexMapData, dynastyId: string, year: number, rng: RngFn) => ActiveStoryArc | null;
  beats: StoryArcBeat[];
}

function hasLivingMembers(map: HexMapData, dynastyId: string): boolean {
  return Object.values(map.characters).some((c) => c.dynastyId === dynastyId && c.alive);
}

/**
 * Typed TypeScript Story Arc definitions (matching ruleset.ts & eventRegistry.ts).
 * Inspired by Game of Crowns' bounded multi-beat narrative threads.
 */
export const STORY_ARC_TEMPLATES: readonly StoryArcTemplate[] = [
  {
    id: 'border_vendetta',
    name: 'Border Vendetta',
    beatInterval: 2,
    tryStart: (map, dynastyId, year, rng) => {
      const claim = (map.claims ?? []).find((c) => c.claimantDynastyId === dynastyId);
      const grudge = (map.grudges ?? []).find((g) => g.victimDynastyId === dynastyId);
      const rivalId = claim?.targetDynastyId ?? grudge?.offenderDynastyId;
      if (!rivalId || rivalId === dynastyId || !hasLivingMembers(map, rivalId)) return null;
      const ruler = findRulerForDynasty(map, dynastyId);
      return {
        id: `arc_vend_${year}_${Math.floor(rng() * 99999)}`,
        templateId: 'border_vendetta',
        dynastyId,
        rivalDynastyId: rivalId,
        castCharId: ruler?.id,
        step: 0,
        startedYear: year,
        lastBeatYear: year - 2,
      };
    },
    beats: [
      {
        title: (map, arc) =>
          `Vendetta Kindles: ${map.dynasties[arc.dynastyId]?.name} vs ${map.dynasties[arc.rivalDynastyId ?? '']?.name}`,
        detail: () => 'Border captains exchange defiant banners and refuse market passage.',
        apply: (map, arc, year, rng) => {
          if (arc.rivalDynastyId) {
            adjustOpinion(map, arc.dynastyId, arc.rivalDynastyId, -8);
            recordMemory(
              map,
              {
                year,
                kind: 'snub',
                subjectDynastyId: arc.dynastyId,
                subjectCharId: arc.castCharId,
                objectDynastyId: arc.rivalDynastyId,
                reason: 'Border vendetta halted frontier trade',
                salience: 2,
                opinionHint: -8,
              },
              rng,
            );
          }
        },
      },
      {
        title: (map, arc) =>
          `Vendetta Escalates: Raid on ${map.dynasties[arc.rivalDynastyId ?? '']?.name}`,
        detail: () => 'Mounted skirmishers clash across the contested marches (-20 Levies each).',
        apply: (map, arc) => {
          const dA = map.dynasties[arc.dynastyId];
          const dB = arc.rivalDynastyId ? map.dynasties[arc.rivalDynastyId] : undefined;
          if (dA) dA.treasury.levies = Math.max(40, dA.treasury.levies - 20);
          if (dB) dB.treasury.levies = Math.max(40, dB.treasury.levies - 20);
        },
      },
      {
        title: (map, arc) =>
          `Vendetta Truce: ${map.dynasties[arc.dynastyId]?.name} Envoys Meet`,
        detail: () => 'Exhausted wardens swear a cautious frontier truce (+20 Prestige).',
        apply: (map, arc, year, rng) => {
          const dA = map.dynasties[arc.dynastyId];
          if (dA) dA.prestige += 20;
          if (arc.rivalDynastyId) {
            adjustOpinion(map, arc.dynastyId, arc.rivalDynastyId, 10);
            recordMemory(
              map,
              {
                year,
                kind: 'crisis',
                subjectDynastyId: arc.dynastyId,
                objectDynastyId: arc.rivalDynastyId,
                reason: 'Swore a tense truce ending the border vendetta',
                salience: 2,
                opinionHint: 4,
              },
              rng,
            );
          }
        },
      },
    ],
  },
  {
    id: 'succession_tension',
    name: 'Shadow Over the Throne',
    beatInterval: 2,
    tryStart: (map, dynastyId, year, rng) => {
      const ruler = findRulerForDynasty(map, dynastyId);
      if (!ruler || ruler.age < 52) return null;
      const ambitiousKin = Object.values(map.characters).find(
        (c) =>
          c.dynastyId === dynastyId &&
          c.alive &&
          c.id !== ruler.id &&
          c.age >= 18 &&
          (c.traitIds.includes('ambitious') || map.houses[c.houseId]?.isCadetBranch),
      );
      if (!ambitiousKin) return null;
      return {
        id: `arc_succ_${year}_${Math.floor(rng() * 99999)}`,
        templateId: 'succession_tension',
        dynastyId,
        castCharId: ambitiousKin.id,
        step: 0,
        startedYear: year,
        lastBeatYear: year - 2,
      };
    },
    beats: [
      {
        title: (map, arc) =>
          `Whispered Claims: ${map.characters[arc.castCharId ?? '']?.name ?? 'Claimant'}`,
        detail: () => 'Courtiers gather late at night questioning the aging monarch’s succession plan.',
        apply: (map, arc, year, rng) => {
          const dyn = map.dynasties[arc.dynastyId];
          if (dyn) dyn.prestige = Math.max(0, dyn.prestige - 10);
          recordMemory(
            map,
            {
              year,
              kind: 'snub',
              subjectDynastyId: arc.dynastyId,
              subjectCharId: arc.castCharId,
              reason: 'Court factions questioned the rightful succession',
              salience: 2,
              opinionHint: -6,
            },
            rng,
          );
        },
      },
      {
        title: (map, arc) =>
          `Oath of Succession Secured in ${map.dynasties[arc.dynastyId]?.name}`,
        detail: () => 'Concessions quieted the court and stabilized the realm (-20 Gold, +25 Prestige).',
        apply: (map, arc, year, rng) => {
          const dyn = map.dynasties[arc.dynastyId];
          if (dyn) {
            dyn.treasury.gold = Math.max(0, dyn.treasury.gold - 20);
            dyn.prestige += 25;
          }
          recordMemory(
            map,
            {
              year,
              kind: 'favor',
              subjectDynastyId: arc.dynastyId,
              subjectCharId: arc.castCharId,
              reason: 'Accepted court settlement securing the succession',
              salience: 2,
              opinionHint: 8,
            },
            rng,
          );
        },
      },
    ],
  },
  {
    id: 'lean_harvest_crisis',
    name: 'Lean Harvests',
    beatInterval: 2,
    tryStart: (map, dynastyId, year, rng) => {
      const dyn = map.dynasties[dynastyId];
      if (!dyn) return null;
      if (dyn.treasury.food > 55 && dyn.treasury.lastFoodDelta >= 0) return null;
      return {
        id: `arc_fam_${year}_${Math.floor(rng() * 99999)}`,
        templateId: 'lean_harvest_crisis',
        dynastyId,
        step: 0,
        startedYear: year,
        lastBeatYear: year - 2,
      };
    },
    beats: [
      {
        title: (map, arc) => `Lean Harvest Strikes ${map.dynasties[arc.dynastyId]?.name}`,
        detail: () => 'Cold rains spoil grain stores (-15 Food).',
        apply: (map, arc) => {
          const dyn = map.dynasties[arc.dynastyId];
          if (dyn) dyn.treasury.food = Math.max(0, dyn.treasury.food - 15);
        },
      },
      {
        title: (map, arc) => `Relief Granaries Opened in ${map.dynasties[arc.dynastyId]?.name}`,
        detail: () => 'Emergency shipments restore food stability (-20 Gold, +30 Food).',
        apply: (map, arc, year, rng) => {
          const dyn = map.dynasties[arc.dynastyId];
          if (dyn) {
            dyn.treasury.gold = Math.max(0, dyn.treasury.gold - 20);
            dyn.treasury.food += 30;
          }
          recordMemory(
            map,
            {
              year,
              kind: 'crisis',
              subjectDynastyId: arc.dynastyId,
              reason: 'Weathered the lean harvests crisis with emergency granaries',
              salience: 1,
              opinionHint: 4,
            },
            rng,
          );
        },
      },
    ],
  },
];

const TEMPLATE_MAP: Record<string, StoryArcTemplate> = Object.fromEntries(
  STORY_ARC_TEMPLATES.map((t) => [t.id, t]),
);

/**
 * Advances active story arcs one beat at a time with strict orphan cleanup:
 * aborts any arc whose dynasty, rival dynasty, or cast character is extinct/dead.
 */
export function phaseStoryArcs(
  map: HexMapData,
  year: number,
  newEntries: ChronicleEntry[],
  changes: TurnChange[],
  rng: RngFn,
): void {
  const active = map.activeArcs ?? [];
  const kept: ActiveStoryArc[] = [];

  // 1. Orphan cleanup + advance ready arcs
  for (const arc of active) {
    const tpl = TEMPLATE_MAP[arc.templateId];
    const dynAlive = Boolean(map.dynasties[arc.dynastyId] && hasLivingMembers(map, arc.dynastyId));
    const rivalAlive =
      !arc.rivalDynastyId ||
      Boolean(map.dynasties[arc.rivalDynastyId] && hasLivingMembers(map, arc.rivalDynastyId));
    const castAlive = !arc.castCharId || Boolean(map.characters[arc.castCharId]?.alive);

    if (!tpl || !dynAlive || !rivalAlive || !castAlive) {
      // Orphaned arc cleanly aborted; slot freed automatically
      continue;
    }

    if (year - arc.lastBeatYear < tpl.beatInterval) {
      kept.push(arc);
      continue;
    }

    const beat = tpl.beats[arc.step];
    if (!beat) continue;

    beat.apply(map, arc, year, rng);
    const title = beat.title(map, arc);
    const detail = beat.detail(map, arc);
    newEntries.push({
      id: `arcbeat_${year}_${Math.floor(rng() * 999999)}`,
      year,
      category: 'event',
      dynastyId: arc.dynastyId,
      characterId: arc.castCharId,
      title,
      detail,
    });
    changes.push({
      kind: 'story_arc_beat',
      year,
      dynastyId: arc.dynastyId,
      characterId: arc.castCharId,
      summary: title,
    });

    arc.step += 1;
    arc.lastBeatYear = year;
    if (arc.step < tpl.beats.length) {
      kept.push(arc);
    }
  }

  // 2. Try starting at most 1 new arc per year within concurrency caps
  if (kept.length < MAX_ACTIVE_ARCS && rng() < 0.35) {
    const candidates = Object.keys(map.dynasties).filter(
      (dId) =>
        hasLivingMembers(map, dId) &&
        kept.filter((a) => a.dynastyId === dId).length < MAX_ARCS_PER_DYNASTY,
    );
    if (candidates.length > 0) {
      const targetDynId = candidates[Math.floor(rng() * candidates.length)];
      for (const tpl of STORY_ARC_TEMPLATES) {
        if (kept.some((a) => a.dynastyId === targetDynId && a.templateId === tpl.id)) continue;
        const started = tpl.tryStart(map, targetDynId, year, rng);
        if (started) {
          kept.push(started);
          break;
        }
      }
    }
  }

  map.activeArcs = kept;
}
