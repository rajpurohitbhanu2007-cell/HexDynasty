import { runAutonomousAiAndFactions } from './ai';
import { rollInteractiveEvent } from './diplomacy';
import { pickHeirId, syncHeldHexKeys } from './dynastyData';
import { cloneMap } from './mapStore';
import {
  phaseAgeAndRepair,
  phaseDemographics,
  phaseEconomy,
  phaseFlavorEvents,
  phaseIntrigue,
  type TurnContext,
} from './simulation';
import { phaseStoryArcs } from './storyArcs';
import type { RngFn, TurnChange } from './turnChanges';
import type { ActiveEventCard, ChronicleEntry, HexMapData } from './types';

export interface PhaseStats {
  births: number;
  deaths: number;
  successions: number;
  schemesResolved: number;
  aiEventsLogged: number;
}

export interface TurnResult {
  nextMap: HexMapData;
  newEntries: ChronicleEntry[];
  /** Ephemeral per-turn audit log (NOT persisted in saves) */
  changes: TurnChange[];
  summary: string;
  triggeredEvent: ActiveEventCard | null;
  phaseStats: PhaseStats;
}

const MAX_CHRONICLE_ENTRIES = 400;

/**
 * Explicit phased annual turn manager inspired by Unciv's
 * TurnManager / NextTurnAutomation macro-first pipeline.
 * Pure headless logic: zero React/DOM/Canvas imports.
 */
export const TURN_PHASES = [
  'age_and_repair',
  'economy',
  'demographics',
  'intrigue',
  'story_arcs',
  'ai_and_factions',
  'events_and_finalize',
] as const;

export function runYearTurn(
  prev: HexMapData,
  focusDynastyId?: string,
  rng: RngFn = Math.random,
): TurnResult {
  const map = cloneMap(prev);
  const year = map.settings.currentYear + 1;
  map.settings.currentYear = year;

  const ctx: TurnContext = {
    map,
    year,
    focusDynastyId,
    rng,
    newEntries: [],
    changes: [],
    births: 0,
    deaths: 0,
    successions: 0,
    schemesResolved: 0,
  };

  // Phase 1: Age living characters & self-heal vacant titles
  phaseAgeAndRepair(ctx);

  // Phase 2: Economy, levies, prestige & development via Ruleset modifiers
  phaseEconomy(ctx);

  // Phase 3: Demographics (births, age-based mortality, succession)
  phaseDemographics(ctx);

  // Phase 4: Intrigue schemes, counter-espionage & Blood Grudges
  phaseIntrigue(ctx);

  // Phase 4b: Occasional ambient flavor event
  phaseFlavorEvents(ctx);

  // Phase 4c: Multi-step data-driven Story Arcs (with orphan cleanup)
  phaseStoryArcs(ctx.map, ctx.year, ctx.newEntries, ctx.changes, rng);

  // Refresh title heirs before AI evaluates power/claims
  for (const title of Object.values(ctx.map.titles)) {
    if (title.holderId && ctx.map.characters[title.holderId]) {
      title.heirId = pickHeirId(ctx.map.characters[title.holderId], ctx.map.characters);
    }
  }

  // Phase 5: Autonomous AI turns, threat decay, coalitions & factions
  const entriesBeforeAi = ctx.newEntries.length;
  const afterAi = runAutonomousAiAndFactions(ctx.map, focusDynastyId, ctx.newEntries, rng, ctx.changes);
  const aiEventsLogged = ctx.newEntries.length - entriesBeforeAi;

  // Phase 6: Crisis/interactive events & chronicle finalization
  let triggeredEvent: ActiveEventCard | null = null;
  const focusId =
    focusDynastyId && afterAi.dynasties[focusDynastyId]
      ? focusDynastyId
      : Object.keys(afterAi.dynasties)[0];

  const crisisFaction = (afterAi.factions ?? []).find(
    (f) =>
      f.dynastyId === focusId &&
      f.discontent >= 82 &&
      (!f.pacifiedUntilYear || f.pacifiedUntilYear <= year),
  );
  if (crisisFaction && focusId) {
    const dyn = afterAi.dynasties[focusId];
    const leader = afterAi.characters[crisisFaction.leaderCharId];
    triggeredEvent = {
      id: `fac_evt_${year}_${crisisFaction.id}`,
      year,
      dynastyId: focusId,
      characterId: crisisFaction.leaderCharId,
      category: 'faction',
      title: `Cadet Branch Ultimatum: ${leader?.name ?? 'Vassal'}`,
      description: `${leader?.name ?? 'An ambitious noble'} leads a ${crisisFaction.type.replace('_', ' ')} faction inside Dynasty ${dyn.name} (${crisisFaction.strengthPct}% strength). Decide how to answer their demands.`,
      choices: [
        {
          id: 'concede',
          label: 'Concede Cadet Autonomy',
          summary: 'Creates independent Cadet House branch · avoids war',
          effect: { factionAction: 'concede', prestige: -20 },
          outcomeText: `${leader?.name ?? 'The leader'} broke away to establish a cadet house.`,
        },
        {
          id: 'buy',
          label: 'Buy Loyalty with Coin',
          summary: '-40 Gold, -15 Prestige · lowers faction discontent',
          effect: { gold: -40, prestige: -15, factionAction: 'buy' },
          outcomeText: `Gold silenced the plotters and bought fragile peace.`,
        },
        {
          id: 'civil_war',
          label: 'Fight a Civil War',
          summary: 'Clash levies vs faction strength · risk prestige & coins',
          effect: { factionAction: 'civil_war' },
          outcomeText: `Banners were raised across the realm in open civil war!`,
        },
      ],
    };
  }

  const nextYearsSince = (afterAi.yearsSinceEvent ?? 0) + 1;
  if (
    !triggeredEvent &&
    focusId &&
    ((nextYearsSince >= 2 && rng() < 0.45) || nextYearsSince >= 4)
  ) {
    triggeredEvent = rollInteractiveEvent(afterAi, focusId, rng);
    afterAi.yearsSinceEvent = triggeredEvent ? 0 : nextYearsSince;
  } else {
    afterAi.yearsSinceEvent = nextYearsSince;
  }

  const yearSummary = `${ctx.births} birth(s), ${ctx.deaths} death(s), ${ctx.successions} succession(s)`;
  const yearHeader: ChronicleEntry = {
    id: `yr_${year}_${Math.floor(rng() * 1_000_000)}`,
    year,
    category: 'year',
    title: `Year ${year}`,
    detail: yearSummary,
  };

  const seenChronIds = new Set<string>();
  const mergedChronicle = [yearHeader, ...ctx.newEntries, ...afterAi.chronicle]
    .filter((e) => {
      if (seenChronIds.has(e.id)) return false;
      seenChronIds.add(e.id);
      return true;
    })
    .slice(0, MAX_CHRONICLE_ENTRIES);

  const synced = syncHeldHexKeys({
    ...afterAi,
    chronicle: mergedChronicle,
  });

  return {
    nextMap: synced,
    newEntries: [yearHeader, ...ctx.newEntries],
    changes: ctx.changes,
    summary: `Year ${year}: ${yearSummary}`,
    triggeredEvent,
    phaseStats: {
      births: ctx.births,
      deaths: ctx.deaths,
      successions: ctx.successions,
      schemesResolved: ctx.schemesResolved,
      aiEventsLogged,
    },
  };
}
