import { runAutonomousAiAndFactions } from './ai';
import { adjustOpinion, computeSchemeChance, rollInteractiveEvent } from './diplomacy';
import {
  TIER_LABELS,
  TIER_ORDER,
  computeCharacterEffects,
  getEffectiveAttributes,
  pickHeirId,
  syncHeldHexKeys,
} from './dynastyData';
import { cloneMap, computeTileYields } from './mapStore';
import { evaluateRealmModifiers } from './modifiers';
import { getDynastyRules } from './ruleset';
import type {
  ActiveEventCard,
  Character,
  ChronicleCategory,
  ChronicleEntry,
  Gender,
  HexMapData,
  Title,
} from './types';

const MALE_NAMES = [
  'Alaric',
  'Bram',
  'Cedric',
  'Dorian',
  'Edmund',
  'Felix',
  'Godwin',
  'Henrik',
  'Ivar',
  'Jonah',
  'Kael',
  'Lucian',
  'Magnus',
  'Nolan',
  'Oswin',
  'Roderick',
  'Soren',
  'Tristan',
  'Ulric',
  'Victor',
];

const FEMALE_NAMES = [
  'Aelin',
  'Beatrice',
  'Camille',
  'Dahlia',
  'Elara',
  'Freya',
  'Giselle',
  'Hilde',
  'Iris',
  'Juliet',
  'Klara',
  'Livia',
  'Mira',
  'Nadia',
  'Odette',
  'Rowena',
  'Sylvia',
  'Talia',
  'Vera',
  'Ysolda',
];

const MAX_CHRONICLE_ENTRIES = 400;

function makeId(prefix: string, year: number): string {
  return `${prefix}_${year}_${Math.floor(Math.random() * 1_000_000)}`;
}

function logEntry(
  entries: ChronicleEntry[],
  year: number,
  category: ChronicleCategory,
  title: string,
  detail: string,
  refs?: { dynastyId?: string; characterId?: string; hexKey?: string },
): void {
  entries.push({
    id: makeId('chrlog', year),
    year,
    category,
    title,
    detail,
    dynastyId: refs?.dynastyId,
    characterId: refs?.characterId,
    hexKey: refs?.hexKey,
  });
}

function mortalityChanceForAge(age: number): number {
  if (age < 16) return 0.004;
  if (age < 30) return 0.005;
  if (age < 45) return 0.011;
  if (age < 60) return 0.028;
  if (age < 70) return 0.075;
  if (age < 80) return 0.16;
  if (age < 88) return 0.30;
  return 0.50;
}

function deathCauseForAge(age: number): string {
  if (age >= 65) return 'natural causes and old age';
  const r = Math.random();
  if (r < 0.4) return 'a sudden fever';
  if (r < 0.65) return 'a harsh winter illness';
  if (r < 0.85) return 'a hunting accident';
  return 'complications from an old wound';
}

function findPrimaryRulerForDynasty(map: HexMapData, dynastyId: string): Character | null {
  const living = Object.values(map.characters).filter((c) => c.dynastyId === dynastyId && c.alive);
  if (living.length === 0) return null;

  let best: Character | null = null;
  let bestRank = 999;
  for (const c of living) {
    const held = Object.values(map.titles)
      .filter((t) => t.holderId === c.id)
      .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
    if (held.length > 0) {
      const rank = TIER_ORDER.indexOf(held[0].tier);
      if (rank < bestRank) {
        bestRank = rank;
        best = c;
      }
    }
  }
  return best ?? living.sort((a, b) => b.prestige - a.prestige)[0];
}

function pickFallbackSuccessor(
  deceased: Character,
  map: HexMapData,
): Character | null {
  // 1. Living children eldest first
  const livingKids = deceased.childIds
    .map((id) => map.characters[id])
    .filter((c): c is Character => Boolean(c && c.alive))
    .sort((a, b) => a.birthYear - b.birthYear);
  if (livingKids.length > 0) return livingKids[0];

  // 2. Living siblings in same dynasty
  const siblings = Object.values(map.characters)
    .filter(
      (c) =>
        c.id !== deceased.id &&
        c.alive &&
        c.dynastyId === deceased.dynastyId &&
        ((deceased.fatherId && c.fatherId === deceased.fatherId) ||
          (deceased.motherId && c.motherId === deceased.motherId)),
    )
    .sort((a, b) => a.birthYear - b.birthYear);
  if (siblings.length > 0) return siblings[0];

  // 3. Living spouse
  const spouse = deceased.spouseIds
    .map((id) => map.characters[id])
    .find((c): c is Character => Boolean(c && c.alive));
  if (spouse) return spouse;

  // 4. Eldest living dynasty member
  const kin = Object.values(map.characters)
    .filter((c) => c.alive && c.dynastyId === deceased.dynastyId && c.id !== deceased.id)
    .sort((a, b) => a.birthYear - b.birthYear);
  return kin[0] ?? null;
}

function executeSuccession(
  map: HexMapData,
  deceased: Character,
  year: number,
  entries: ChronicleEntry[],
): void {
  const heldTitles = Object.values(map.titles)
    .filter((t) => t.holderId === deceased.id)
    .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));

  const dynasty = map.dynasties[deceased.dynastyId];
  const law = dynasty?.successionLaw ?? 'primogeniture';

  // Update house head if deceased was head
  const house = map.houses[deceased.houseId];
  const primaryHeir = pickFallbackSuccessor(deceased, map);
  if (house && house.headId === deceased.id && primaryHeir) {
    house.headId = primaryHeir.id;
  }

  if (heldTitles.length === 0) return;

  if (!primaryHeir) {
    for (const t of heldTitles) {
      t.holderId = null;
      t.heirId = null;
    }
    logEntry(
      entries,
      year,
      'succession',
      `Titles Vacant (${deceased.name})`,
      `With no living heir in Dynasty ${dynasty?.name ?? ''}, ${heldTitles.length} title(s) fell vacant.`,
      { dynastyId: deceased.dynastyId, characterId: deceased.id },
    );
    return;
  }

  const livingChildren = deceased.childIds
    .map((id) => map.characters[id])
    .filter((c): c is Character => Boolean(c && c.alive))
    .sort((a, b) => a.birthYear - b.birthYear);

  if (law === 'partition' && livingChildren.length > 1) {
    // Primary title + highest tier titles stay with primary heir;
    // baronies / secondary titles split across younger living children.
    const assignments = new Map<string, Title[]>();
    const mainTitle = heldTitles[0];
    mainTitle.holderId = primaryHeir.id;
    assignments.set(primaryHeir.id, [mainTitle]);

    if (!primaryHeir.primaryTitleId) {
      primaryHeir.primaryTitleId = mainTitle.id;
    }

    const rest = heldTitles.slice(1);
    const secondaryHeirs = livingChildren.slice(1);
    let idx = 0;

    for (const title of rest) {
      // Keep direct duchy/county tied to main heir unless there are extra baronies/counties
      if (title.tier === 'duchy' || title.tier === 'kingdom' || title.tier === 'empire') {
        title.holderId = primaryHeir.id;
        assignments.get(primaryHeir.id)!.push(title);
      } else {
        const recipient =
          title.tier === 'barony' && secondaryHeirs.length > 0
            ? secondaryHeirs[idx++ % secondaryHeirs.length]
            : livingChildren[idx++ % livingChildren.length];
        title.holderId = recipient.id;
        if (!recipient.primaryTitleId) {
          recipient.primaryTitleId = title.id;
        }
        if (!assignments.has(recipient.id)) assignments.set(recipient.id, []);
        assignments.get(recipient.id)!.push(title);
      }
    }

    const summary = Array.from(assignments.entries())
      .map(([hid, list]) => {
        const ch = map.characters[hid];
        return `${ch?.name ?? 'Heir'} received ${list.map((t) => `${t.name} (${TIER_LABELS[t.tier]})`).join(', ')}`;
      })
      .join('; ');

    logEntry(
      entries,
      year,
      'succession',
      `Partition Succession: ${dynasty?.name ?? ''}`,
      `Following ${deceased.name}'s death, the realm partitioned: ${summary}.`,
      {
        dynastyId: deceased.dynastyId,
        characterId: primaryHeir.id,
        hexKey: mainTitle.hexKeys[0],
      },
    );
  } else {
    // Primogeniture: eldest heir inherits all titles cleanly
    for (const title of heldTitles) {
      title.holderId = primaryHeir.id;
    }
    if (
      !primaryHeir.primaryTitleId ||
      (map.titles[primaryHeir.primaryTitleId] &&
        TIER_ORDER.indexOf(heldTitles[0].tier) <
          TIER_ORDER.indexOf(map.titles[primaryHeir.primaryTitleId].tier))
    ) {
      primaryHeir.primaryTitleId = heldTitles[0].id;
    }

    logEntry(
      entries,
      year,
      'succession',
      `${primaryHeir.name} Inherited ${heldTitles[0].name}`,
      `By Primogeniture, ${primaryHeir.name} succeeded ${deceased.name} and claimed ${heldTitles.length} title(s).`,
      {
        dynastyId: deceased.dynastyId,
        characterId: primaryHeir.id,
        hexKey: heldTitles[0].hexKeys[0],
      },
    );
  }

  // Update owner placeholder ruler name
  const owner = map.owners.find((o) => o.dynastyId === deceased.dynastyId);
  if (owner && primaryHeir) {
    owner.rulerPlaceholder = primaryHeir.name;
  }
}

export interface AdvanceYearResult {
  nextMap: HexMapData;
  newEntries: ChronicleEntry[];
  summary: string;
  triggeredEvent: ActiveEventCard | null;
}

export function advanceYear(
  prev: HexMapData,
  focusDynastyId?: string,
): AdvanceYearResult {
  const map = cloneMap(prev);
  const year = map.settings.currentYear + 1;
  map.settings.currentYear = year;

  const newEntries: ChronicleEntry[] = [];
  let births = 0;
  let deaths = 0;
  let successions = 0;

  // 1. Age all living characters
  for (const char of Object.values(map.characters)) {
    if (char.alive) {
      char.age += 1;
    }
  }

  // 1b. Self-heal any vacant titles if a dynasty has living members (e.g. after Revive or legacy load)
  for (const dyn of Object.values(map.dynasties)) {
    const fallbackRuler = findPrimaryRulerForDynasty(map, dyn.id);
    if (!fallbackRuler) continue;
    const ownerIds = new Set(map.owners.filter((o) => o.dynastyId === dyn.id).map((o) => o.id));
    for (const title of Object.values(map.titles)) {
      const belongsToDyn =
        ownerIds.has(title.id.replace(/^t_/, '').split('_').slice(0, 2).join('_')) ||
        title.id.includes(`_${dyn.id.replace(/^dyn_/, '')}_`) ||
        (title.hexKeys.length > 0 && ownerIds.has(map.tiles[title.hexKeys[0]]?.ownerId ?? ''));
      if (belongsToDyn && (!title.holderId || !map.characters[title.holderId]?.alive)) {
        title.holderId = fallbackRuler.id;
        title.heirId = pickHeirId(fallbackRuler, map.characters);
        if (!fallbackRuler.primaryTitleId) fallbackRuler.primaryTitleId = title.id;
      }
    }
  }
  const healed = syncHeldHexKeys(map);
  map.characters = healed.characters;

  // 2. Annual economy & prestige calculation per dynasty
  for (const dynasty of Object.values(map.dynasties)) {
    const ruler = findPrimaryRulerForDynasty(map, dynasty.id);
    const livingMembers = Object.values(map.characters).filter(
      (c) => c.dynastyId === dynasty.id && c.alive,
    );

    const uniqueHexKeys = new Set<string>();
    for (const m of livingMembers) {
      for (const hk of m.heldHexKeys) uniqueHexKeys.add(hk);
    }

    let rawGold = 0;
    let rawFood = 0;
    let rawPrestige = 0;
    let rawLevies = 0;

    for (const hk of uniqueHexKeys) {
      const tile = map.tiles[hk];
      if (!tile) continue;
      const y = computeTileYields(tile, map.tiles).total;
      rawGold += y.gold;
      rawFood += y.food;
      rawPrestige += y.prestige;
      rawLevies += y.levies;
    }

    const effects = ruler ? computeCharacterEffects(ruler) : null;
    const realmMods = evaluateRealmModifiers(
      getDynastyRules(dynasty.governmentTag, dynasty.legacies),
    );
    const goldMult = 1 + ((effects?.goldIncomePct ?? 0) + realmMods.goldIncomePct) / 100;
    const levyMult = 1 + ((effects?.levyModifierPct ?? 0) + realmMods.levyModifierPct) / 100;
    const prestigeMult = 1 + realmMods.prestigePct / 100;
    const foodUpkeep = Math.max(1, Math.floor(livingMembers.length * 1.2));

    const goldDelta = Math.round(rawGold * Math.max(0.4, goldMult));
    const foodDelta = Math.round(rawFood - foodUpkeep);
    const prestigeDelta = Math.max(
      2,
      Math.round(
        (rawPrestige + (ruler ? getEffectiveAttributes(ruler).diplomacy * 0.6 : 0)) *
          Math.max(0.5, prestigeMult),
      ),
    );
    const totalLevies = Math.max(0, Math.round(rawLevies * 25 * Math.max(0.4, levyMult)));

    dynasty.treasury = {
      gold: Math.max(0, dynasty.treasury.gold + goldDelta),
      food: Math.max(0, dynasty.treasury.food + foodDelta),
      levies: totalLevies,
      lastGoldDelta: goldDelta,
      lastFoodDelta: foodDelta,
      lastPrestigeDelta: prestigeDelta,
    };
    dynasty.prestige += prestigeDelta;
    dynasty.renown += Math.max(1, Math.floor(prestigeDelta / 6));

    if (ruler) {
      ruler.prestige += Math.round(prestigeDelta * 0.8);
      // Small development growth chance on one owned land hex based on ruler learning + ruleset modifiers
      const devChance = Math.min(
        0.55,
        (0.08 + getEffectiveAttributes(ruler).learning * 0.015) *
          (1 + realmMods.devGrowthPct / 100),
      );
      if (uniqueHexKeys.size > 0 && Math.random() < devChance) {
        const arr = Array.from(uniqueHexKeys);
        const target = map.tiles[arr[Math.floor(Math.random() * arr.length)]];
        if (target && target.development < 100) {
          target.development = Math.min(100, target.development + 1);
        }
      }
    }

    logEntry(
      newEntries,
      year,
      'economy',
      `Dynasty ${dynasty.name} Treasury`,
      `${goldDelta >= 0 ? '+' : ''}${goldDelta} Gold, ${foodDelta >= 0 ? '+' : ''}${foodDelta} Food, +${prestigeDelta} Prestige (${uniqueHexKeys.size} hexes).`,
      { dynastyId: dynasty.id, characterId: ruler?.id },
    );
  }

  // 3. Chance-based births for married living couples
  const seenCouples = new Set<string>();
  const charsSnapshot = Object.values(map.characters);
  for (const a of charsSnapshot) {
    if (!a.alive) continue;
    for (const sid of a.spouseIds) {
      const b = map.characters[sid];
      if (!b || !b.alive) continue;
      const pairKey = [a.id, b.id].sort().join('|');
      if (seenCouples.has(pairKey)) continue;
      seenCouples.add(pairKey);

      const younger = Math.min(a.age, b.age);
      const older = Math.max(a.age, b.age);
      if (younger < 18 || older > 52 || younger > 44) continue;

      const sharedKids = a.childIds.filter((cid) => b.childIds.includes(cid));
      const livingSharedKids = sharedKids.filter((cid) => map.characters[cid]?.alive).length;
      if (livingSharedKids >= 4) continue;

      const chance = younger <= 30 ? 0.22 : younger <= 38 ? 0.14 : 0.06;
      if (Math.random() >= chance) continue;

      const gender: Gender = Math.random() < 0.5 ? 'male' : 'female';
      const firstName =
        gender === 'male'
          ? MALE_NAMES[Math.floor(Math.random() * MALE_NAMES.length)]
          : FEMALE_NAMES[Math.floor(Math.random() * FEMALE_NAMES.length)];
      const dynasty = map.dynasties[a.dynastyId];
      const surname = dynasty?.name ?? '';
      const childName = surname ? `${firstName} ${surname}` : firstName;

      const fatherId = a.gender === 'male' ? a.id : b.gender === 'male' ? b.id : a.id;
      const motherId = a.gender === 'female' ? a.id : b.gender === 'female' ? b.id : b.id;

      // Inherit congenital traits with moderate chance
      const inheritedTraits: string[] = [];
      for (const ct of ['genius', 'strong']) {
        const parentHas = a.traitIds.includes(ct) || b.traitIds.includes(ct);
        if (parentHas && Math.random() < 0.35) {
          inheritedTraits.push(ct);
        }
      }

      const childId = makeId('chr', year);
      const child: Character = {
        id: childId,
        name: childName,
        age: 0,
        birthYear: year,
        deathYear: null,
        gender,
        alive: true,
        dynastyId: a.dynastyId,
        houseId: a.houseId,
        fatherId,
        motherId,
        spouseIds: [],
        childIds: [],
        attributes: {
          martial: 4 + Math.floor(Math.random() * 5),
          stewardship: 4 + Math.floor(Math.random() * 5),
          intrigue: 4 + Math.floor(Math.random() * 5),
          diplomacy: 4 + Math.floor(Math.random() * 5),
          learning: 4 + Math.floor(Math.random() * 5),
        },
        traitIds: inheritedTraits,
        primaryTitleId: null,
        heldHexKeys: [],
        prestige: 10,
        piety: 5,
        notes: `Born in ${year} to ${a.name} and ${b.name}.`,
      };

      map.characters[childId] = child;
      map.characters[a.id].childIds.push(childId);
      map.characters[b.id].childIds.push(childId);
      births += 1;

      logEntry(
        newEntries,
        year,
        'birth',
        `Birth of ${childName}`,
        `${a.name} and ${b.name} welcomed a ${gender === 'male' ? 'son' : 'daughter'}${inheritedTraits.length > 0 ? ` (${inheritedTraits.join(', ')})` : ''}.`,
        { dynastyId: a.dynastyId, characterId: childId },
      );
    }
  }

  // 4. Age-based mortality & succession
  for (const char of Object.values(map.characters)) {
    if (!char.alive) continue;
    if (Math.random() >= mortalityChanceForAge(char.age)) continue;

    char.alive = false;
    char.deathYear = year;
    deaths += 1;

    const cause = deathCauseForAge(char.age);
    logEntry(
      newEntries,
      year,
      'death',
      `Death of ${char.name} (${char.age})`,
      `${char.name} died of ${cause} in ${year}.`,
      { dynastyId: char.dynastyId, characterId: char.id, hexKey: char.heldHexKeys[0] },
    );

    const hadTitle = Object.values(map.titles).some((t) => t.holderId === char.id);
    if (hadTitle) {
      successions += 1;
      executeSuccession(map, char, year, newEntries);
    }
  }

  // 5b. Progress active Sway / Assassinate schemes
  const remainingSchemes = [];
  for (const scheme of map.schemes ?? []) {
    const ownerChar = map.characters[scheme.ownerCharId];
    const targetChar = map.characters[scheme.targetCharId];
    if (!ownerChar?.alive || !targetChar?.alive) {
      logEntry(
        newEntries,
        year,
        'diplomacy',
        `Scheme Ended (${scheme.type})`,
        `The plot involving ${targetChar?.name ?? 'target'} ended because a participant died.`,
        { dynastyId: scheme.ownerDynastyId, characterId: scheme.targetCharId },
      );
      continue;
    }

    const ownerEff = getEffectiveAttributes(ownerChar);
    const targetEff = getEffectiveAttributes(targetChar);
    scheme.successChance = computeSchemeChance(map, scheme.type, ownerChar, targetChar);

    const stepGain =
      scheme.type === 'sway'
        ? Math.max(22, 28 + Math.round((ownerEff.diplomacy - 8) * 2.5))
        : Math.max(20, 26 + Math.round((ownerEff.intrigue - targetEff.intrigue * 0.45) * 3));

    scheme.progress = Math.min(100, scheme.progress + stepGain);

    if (scheme.progress < 100) {
      remainingSchemes.push(scheme);
      continue;
    }

    // Resolve scheme (with counter-espionage discovery check on Assassinate!)
    const counterDiscoveryChance =
      scheme.type === 'assassinate'
        ? Math.max(10, Math.min(70, 22 + (targetEff.intrigue - ownerEff.intrigue) * 5))
        : 0;
    const discoveredEarly =
      scheme.type === 'assassinate' && Math.random() * 100 < counterDiscoveryChance * 0.45;
    const succeeded = !discoveredEarly && Math.random() * 100 < scheme.successChance;
    if (scheme.type === 'sway') {
      if (succeeded) {
        const boost = 20 + Math.round(ownerEff.diplomacy * 0.7);
        adjustOpinion(map, scheme.ownerDynastyId, scheme.targetDynastyId, boost);
        logEntry(
          newEntries,
          year,
          'diplomacy',
          `Sway Succeeded: ${targetChar.name}`,
          `${ownerChar.name} charmed ${targetChar.name} (+${boost} Opinion with Dynasty ${map.dynasties[scheme.targetDynastyId]?.name ?? ''}).`,
          { dynastyId: scheme.ownerDynastyId, characterId: targetChar.id },
        );
      } else {
        adjustOpinion(map, scheme.ownerDynastyId, scheme.targetDynastyId, -6);
        logEntry(
          newEntries,
          year,
          'diplomacy',
          `Sway Backfired: ${targetChar.name}`,
          `${ownerChar.name}'s overtures offended ${targetChar.name} (-6 Opinion).`,
          { dynastyId: scheme.ownerDynastyId, characterId: targetChar.id },
        );
      }
    } else {
      // Assassinate resolution
      if (succeeded) {
        targetChar.alive = false;
        targetChar.deathYear = year;
        deaths += 1;
        logEntry(
          newEntries,
          year,
          'death',
          `Assassinated: ${targetChar.name}`,
          `Agents of ${ownerChar.name} eliminated ${targetChar.name} (${scheme.successChance}% plot odds).`,
          { dynastyId: scheme.ownerDynastyId, characterId: targetChar.id, hexKey: targetChar.heldHexKeys[0] },
        );
        const hadTitle = Object.values(map.titles).some((t) => t.holderId === targetChar.id);
        if (hadTitle) {
          successions += 1;
          executeSuccession(map, targetChar, year, newEntries);
        }
      } else {
        adjustOpinion(map, scheme.ownerDynastyId, scheme.targetDynastyId, -35);
        const ownerDyn = map.dynasties[scheme.ownerDynastyId];
        if (ownerDyn) {
          ownerDyn.prestige = Math.max(0, ownerDyn.prestige - 25);
          ownerDyn.threat = Math.min(100, (ownerDyn.threat ?? 0) + 10);
        }
        // Leave persistent Grudge modifier on the victim dynasty
        if (!map.grudges) map.grudges = [];
        map.grudges.push({
          id: `grg_${year}_${Math.floor(Math.random() * 99999)}`,
          victimDynastyId: scheme.targetDynastyId,
          offenderDynastyId: scheme.ownerDynastyId,
          reason: discoveredEarly
            ? `Counter-espionage exposed plot against ${targetChar.name}`
            : `Failed assassination attempt on ${targetChar.name}`,
          opinionPenalty: -40,
          createdYear: year,
        });
        logEntry(
          newEntries,
          year,
          'diplomacy',
          discoveredEarly
            ? `Plot Discovered: ${targetChar.name}`
            : `Plot Exposed: ${targetChar.name}`,
          `${ownerChar.name}'s plot against ${targetChar.name} was uncovered (-35 Opinion, -25 Prestige, Grudge added).`,
          { dynastyId: scheme.ownerDynastyId, characterId: targetChar.id },
        );
      }
    }
  }
  map.schemes = remainingSchemes;

  // 6. Refresh all title heirs & sync held hex keys
  for (const title of Object.values(map.titles)) {
    if (title.holderId && map.characters[title.holderId]) {
      title.heirId = pickHeirId(map.characters[title.holderId], map.characters);
    }
  }

  // 6. Occasional flavor realm event (~30% chance)
  const allDynasties = Object.values(map.dynasties);
  if (allDynasties.length > 0 && Math.random() < 0.32) {
    const targetDyn = allDynasties[Math.floor(Math.random() * allDynasties.length)];
    const roll = Math.random();
    if (roll < 0.4) {
      targetDyn.treasury.food += 18;
      logEntry(
        newEntries,
        year,
        'event',
        `Bountiful Harvest in ${targetDyn.name}`,
        `Warm rains filled granaries across the realm (+18 Food).`,
        { dynastyId: targetDyn.id },
      );
    } else if (roll < 0.75) {
      targetDyn.treasury.gold += 28;
      logEntry(
        newEntries,
        year,
        'event',
        `Merchant Caravan Arrives`,
        `Foreign traders paid steep customs tolls to Dynasty ${targetDyn.name} (+28 Gold).`,
        { dynastyId: targetDyn.id },
      );
    } else {
      targetDyn.prestige += 45;
      logEntry(
        newEntries,
        year,
        'event',
        `Grand Tournament Held`,
        `Knights and nobles praised Dynasty ${targetDyn.name} across the borderlands (+45 Prestige).`,
        { dynastyId: targetDyn.id },
      );
    }
  }

  // Header year marker
  const yearSummary = `${births} birth(s), ${deaths} death(s), ${successions} succession(s)`;
  const yearHeader: ChronicleEntry = {
    id: makeId('yr', year),
    year,
    category: 'year',
    title: `Year ${year}`,
    detail: yearSummary,
  };

  // 7. Run autonomous AI turns, defensive coalitions & factions
  const afterAi = runAutonomousAiAndFactions(map, focusDynastyId, newEntries);

  // Check for Cadet Branch / Faction crisis interactive event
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

  // Otherwise roll normal interactive choice event every 2-4 years
  const nextYearsSince = (afterAi.yearsSinceEvent ?? 0) + 1;
  if (
    !triggeredEvent &&
    focusId &&
    ((nextYearsSince >= 2 && Math.random() < 0.45) || nextYearsSince >= 4)
  ) {
    triggeredEvent = rollInteractiveEvent(afterAi, focusId);
    afterAi.yearsSinceEvent = triggeredEvent ? 0 : nextYearsSince;
  } else {
    afterAi.yearsSinceEvent = nextYearsSince;
  }

  // Deduplicate chronicle entries since AI entries were bubbled into newEntries too
  const seenChronIds = new Set<string>();
  const mergedChronicle = [yearHeader, ...newEntries, ...afterAi.chronicle]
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
    newEntries: [yearHeader, ...newEntries],
    summary: `Year ${year}: ${yearSummary}`,
    triggeredEvent,
  };
}
