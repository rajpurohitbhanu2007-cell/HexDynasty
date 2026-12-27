import {
  CLAIM_GOLD_COST,
  CLAIM_PRESTIGE_COST,
  arrangeMarriage,
  declareBorderWar,
  fabricateClaim,
  findRulerForDynasty,
  getOpinion,
  isMarriageEligible,
  previewWarPower,
  startScheme,
} from './diplomacy';
import { getEffectiveAttributes } from './dynastyData';
import type { RngFn, TurnChange } from './turnChanges';
import type { Character, ChronicleEntry, Faction, Gender, HexMapData } from './types';

const THREAT_COALITION_THRESHOLD = 35;

const NOBLE_MALE = ['Alden', 'Bertram', 'Conrad', 'Darius', 'Ewan', 'Gideon', 'Hugh', 'Lionel', 'Miles', 'Reynold'];
const NOBLE_FEMALE = ['Adela', 'Brigid', 'Celine', 'Eleanor', 'Gwen', 'Helena', 'Lydia', 'Margot', 'Nora', 'Rosalind'];

function createLocalNobleSpouse(map: HexMapData, partner: Character, year: number, rng: RngFn): Character {
  const gender: Gender = partner.gender === 'male' ? 'female' : 'male';
  const pool = gender === 'male' ? NOBLE_MALE : NOBLE_FEMALE;
  const first = pool[Math.floor(rng() * pool.length)];
  const dynName = map.dynasties[partner.dynastyId]?.name ?? 'Realm';
  const age = Math.max(18, Math.min(34, partner.age + Math.floor(rng() * 5) - 2));
  const id = `chr_nob_${year}_${Math.floor(rng() * 1_000_000)}`;
  return {
    id,
    name: `${first} of ${dynName}`,
    age,
    birthYear: year - age,
    deathYear: null,
    gender,
    alive: true,
    dynastyId: partner.dynastyId,
    houseId: partner.houseId,
    fatherId: null,
    motherId: null,
    spouseIds: [partner.id],
    childIds: [],
    attributes: {
      martial: 6 + Math.floor(rng() * 6),
      stewardship: 7 + Math.floor(rng() * 6),
      intrigue: 6 + Math.floor(rng() * 6),
      diplomacy: 7 + Math.floor(rng() * 6),
      learning: 6 + Math.floor(rng() * 6),
    },
    traitIds: rng() < 0.35 ? ['patient'] : ['gregarious'],
    primaryTitleId: null,
    heldHexKeys: [],
    prestige: 35,
    piety: 20,
    notes: `Local noble married to ${partner.name} to continue the line.`,
  };
}

/**
 * Decay threat each year, check defensive coalitions,
 * refresh succession/cadet factions (with pacification cooldowns),
 * ensure dynasties don't die out via local noble marriage fallback,
 * and run autonomous AI turns for non-player dynasties.
 */
export function runAutonomousAiAndFactions(
  initialMap: HexMapData,
  playerDynastyId: string | undefined,
  entries: ChronicleEntry[],
  rng: RngFn = Math.random,
  changes?: TurnChange[],
): HexMapData {
  let map = initialMap;
  const year = map.settings.currentYear;
  const prevChronicleLen = map.chronicle.length;

  // 1. Annual threat decay (-5/yr at peace)
  for (const d of Object.values(map.dynasties)) {
    if (d.threat > 0) {
      d.threat = Math.max(0, d.threat - 5);
    }
  }

  // 2. Defensive Coalition / Pact Check
  const nextPacts = [];
  for (const target of Object.values(map.dynasties)) {
    const livingCount = Object.values(map.characters).filter(
      (c) => c.dynastyId === target.id && c.alive,
    ).length;
    if (livingCount === 0) continue;

    if (target.threat < THREAT_COALITION_THRESHOLD) {
      const old = (map.defensivePacts ?? []).find((p) => p.targetDynastyId === target.id);
      if (old && target.threat >= 20) {
        nextPacts.push(old);
      } else if (old) {
        entries.push({
          id: `pact_end_${year}_${target.id}`,
          year,
          category: 'diplomacy',
          dynastyId: target.id,
          title: `Defensive Pact Dissolved vs ${target.name}`,
          detail: `As ${target.name}'s threat cooled below 20, neighbors stood down.`,
        });
      }
      continue;
    }

    const existing = (map.defensivePacts ?? []).find((p) => p.targetDynastyId === target.id);
    const members = new Set<string>(existing?.memberDynastyIds ?? []);

    for (const other of Object.values(map.dynasties)) {
      if (other.id === target.id) continue;
      if (members.has(other.id)) continue;
      const op = getOpinion(map, other.id, target.id);
      if (op <= 18 || target.threat >= 60) {
        members.add(other.id);
      }
    }

    if (members.size >= 2) {
      if (!existing || members.size > existing.memberDynastyIds.length) {
        entries.push({
          id: `pact_form_${year}_${target.id}_${members.size}`,
          year,
          category: 'diplomacy',
          dynastyId: target.id,
          title: `Defensive Coalition vs ${target.name}`,
          detail: `${Array.from(members).map((id) => map.dynasties[id]?.name ?? id).join(', ')} united against ${target.name}'s expansion (Threat ${target.threat}).`,
        });
      }
      nextPacts.push({
        id: existing?.id ?? `pact_${target.id}_${year}`,
        targetDynastyId: target.id,
        memberDynastyIds: Array.from(members),
        formedYear: existing?.formedYear ?? year,
      });
    }
  }
  map.defensivePacts = nextPacts;

  // 3. Noble Marriage Fallback (prevents global extinction across 100-300+ years)
  for (const dyn of Object.values(map.dynasties)) {
    const youngEligible = Object.values(map.characters).filter(
      (c) => c.dynastyId === dyn.id && isMarriageEligible(map, c) && c.age >= 19 && c.age <= 38,
    );
    if (youngEligible.length === 0) continue;

    // Higher odds when dynasty is running low on living heirs
    const livingCount = Object.values(map.characters).filter(
      (c) => c.dynastyId === dyn.id && c.alive,
    ).length;
    const marryChance = livingCount <= 3 ? 0.55 : dyn.id === playerDynastyId ? 0.14 : 0.25;
    if (rng() >= marryChance) continue;

    const bachelor = youngEligible[0];
    // First try an accepting foreign dynasty match
    const others = Object.values(map.dynasties).filter((d) => d.id !== dyn.id);
    let married = false;
    for (const other of others) {
      const candidates = Object.values(map.characters).filter(
        (c) => c.dynastyId === other.id && isMarriageEligible(map, c) && c.age >= 18 && c.age <= 40,
      );
      if (candidates.length === 0) continue;
      const res = arrangeMarriage(map, bachelor.id, candidates[0].id, rng);
      if (res.ok) {
        map = res.nextMap;
        changes?.push({ kind: 'alliance_formed', year, dynastyId: dyn.id, summary: res.message });
        married = true;
        break;
      }
    }

    // Fallback: marry a local minor noble of their own realm so the bloodline endures
    if (!married && livingCount <= 6) {
      const spouse = createLocalNobleSpouse(map, bachelor, year, rng);
      map.characters[spouse.id] = spouse;
      map.characters[bachelor.id].spouseIds.push(spouse.id);
      entries.push({
        id: `loc_mar_${year}_${bachelor.id}`,
        year,
        category: 'diplomacy',
        dynastyId: dyn.id,
        characterId: bachelor.id,
        title: `Noble Marriage: ${bachelor.name}`,
        detail: `${bachelor.name} wed ${spouse.name} from a local noble family to continue Dynasty ${dyn.name}.`,
      });
    }
  }

  // 4. Autonomous AI Turns for every non-player dynasty
  const aiDynasties = Object.values(map.dynasties).filter((d) => d.id !== playerDynastyId);
  for (const dyn of aiDynasties) {
    const ruler = findRulerForDynasty(map, dyn.id);
    if (!ruler) continue;
    const others = Object.values(map.dynasties).filter(
      (d) => d.id !== dyn.id && findRulerForDynasty(map, d.id),
    );
    if (others.length === 0) continue;

    // A) AI Border War on existing favorable claim
    const myClaim = map.claims.find((c) => c.claimantDynastyId === dyn.id);
    if (myClaim && rng() < 0.34) {
      const warCalc = previewWarPower(map, dyn.id, myClaim.targetDynastyId);
      if (warCalc.attackerTotalPower >= warCalc.defenderTotalPower * 0.9) {
        const res = declareBorderWar(map, myClaim.id, rng);
        if (res.ok) {
          map = res.nextMap;
          changes?.push({ kind: 'war_resolved', year, dynastyId: dyn.id, hexKey: myClaim.hexKey, summary: res.message });
          continue;
        }
      }
    }

    // B) AI Fabricate Claim on neighbor hex
    if (
      dyn.treasury.gold >= CLAIM_GOLD_COST * 2.2 &&
      dyn.prestige >= CLAIM_PRESTIGE_COST * 2 &&
      rng() < 0.22
    ) {
      const targetDyn = [...others].sort(
        (a, b) => getOpinion(map, dyn.id, a.id) - getOpinion(map, dyn.id, b.id),
      )[0];
      if (targetDyn && getOpinion(map, dyn.id, targetDyn.id) < 35) {
        const targetOwnerIds = new Set(
          map.owners.filter((o) => o.dynastyId === targetDyn.id).map((o) => o.id),
        );
        const candidates = Object.values(map.tiles).filter(
          (t) =>
            t.ownerId &&
            targetOwnerIds.has(t.ownerId) &&
            !map.claims.some((c) => c.hexKey === t.key && c.claimantDynastyId === dyn.id),
        );
        if (candidates.length > 0) {
          const picked = candidates[Math.floor(rng() * candidates.length)];
          const res = fabricateClaim(map, dyn.id, picked.key, rng);
          if (res.ok) {
            map = res.nextMap;
            changes?.push({ kind: 'claim_fabricated', year, dynastyId: dyn.id, hexKey: picked.key, summary: res.message });
            continue;
          }
        }
      }
    }

    // C) AI Assassinate Scheme (ambitious/deceitful rulers targeting rivals -> enables organic Blood Grudges!)
    const hasKill = (map.schemes ?? []).some(
      (s) => s.ownerDynastyId === dyn.id && s.type === 'assassinate',
    );
    const isRuthless =
      ruler.traitIds.includes('ambitious') ||
      ruler.traitIds.includes('deceitful') ||
      ruler.traitIds.includes('schemer');
    if (!hasKill && isRuthless && rng() < 0.09) {
      const rival = [...others].sort(
        (a, b) => getOpinion(map, dyn.id, a.id) - getOpinion(map, dyn.id, b.id),
      )[0];
      if (rival && getOpinion(map, dyn.id, rival.id) < 15) {
        const targetRuler = findRulerForDynasty(map, rival.id);
        if (targetRuler) {
          const res = startScheme(map, 'assassinate', dyn.id, targetRuler.id, rng);
          if (res.ok) {
            map = res.nextMap;
            continue;
          }
        }
      }
    }

    // D) AI Sway Scheme to improve diplomacy
    const hasSway = (map.schemes ?? []).some((s) => s.ownerDynastyId === dyn.id && s.type === 'sway');
    if (!hasSway && rng() < 0.16) {
      const friendlyTarget = others[Math.floor(rng() * others.length)];
      const tRuler = findRulerForDynasty(map, friendlyTarget.id);
      if (tRuler) {
        const res = startScheme(map, 'sway', dyn.id, tRuler.id, rng);
        if (res.ok) {
          map = res.nextMap;
        }
      }
    }
  }

  // 5. Refresh Succession / Cadet Factions (respecting pacifiedUntilYear cooldowns!)
  const nextFactions: Faction[] = [];
  for (const dyn of Object.values(map.dynasties)) {
    const ruler = findRulerForDynasty(map, dyn.id);
    if (!ruler) continue;

    // Keep any currently pacified cooldown entries
    const pacified = (map.factions ?? []).filter(
      (f) => f.dynastyId === dyn.id && f.pacifiedUntilYear && f.pacifiedUntilYear > year,
    );
    const pacifiedLeaders = new Set(pacified.map((f) => f.leaderCharId));
    nextFactions.push(...pacified);

    const rivals = Object.values(map.characters).filter(
      (c) =>
        c.dynastyId === dyn.id &&
        c.alive &&
        c.id !== ruler.id &&
        c.age >= 18 &&
        !pacifiedLeaders.has(c.id) &&
        (c.traitIds.includes('ambitious') ||
          c.traitIds.includes('deceitful') ||
          map.houses[c.houseId]?.isCadetBranch),
    );

    if (rivals.length === 0) continue;
    const leader = rivals[0];
    const old = (map.factions ?? []).find((f) => f.dynastyId === dyn.id && f.leaderCharId === leader.id);
    const rulerDip = getEffectiveAttributes(ruler).diplomacy;
    const leaderInt = getEffectiveAttributes(leader).intrigue;
    const delta = Math.round(5 + (leaderInt - rulerDip) * 1.4);
    const rawDiscontent = Math.max(0, (old?.discontent ?? 20) + delta);
    const strengthPct = Math.max(
      18,
      Math.min(130, Math.round(35 + rivals.length * 16 + (leader.heldHexKeys.length > 0 ? 18 : 0))),
    );

    const factionType = map.houses[leader.houseId]?.isCadetBranch
      ? 'cadet_autonomy'
      : leader.traitIds.includes('ambitious')
        ? 'claimant'
        : 'liberty';

    // For player dynasty, clamp at 95 so interactive Cadet Branch Ultimatum ALWAYS fires cleanly!
    if (dyn.id === playerDynastyId) {
      const clamped = Math.min(95, rawDiscontent);
      if (clamped >= 20) {
        nextFactions.push({
          id: old?.id ?? `fac_${dyn.id}_${leader.id}`,
          dynastyId: dyn.id,
          type: factionType,
          leaderCharId: leader.id,
          discontent: clamped,
          strengthPct,
          formedYear: old?.formedYear ?? year,
        });
      }
      continue;
    }

    if (rawDiscontent >= 100) {
      dyn.prestige = Math.max(0, dyn.prestige - 35);
      dyn.treasury.gold = Math.max(0, dyn.treasury.gold - 25);
      entries.push({
        id: `fac_press_${year}_${leader.id}`,
        year,
        category: 'event',
        dynastyId: dyn.id,
        characterId: leader.id,
        title: `Faction Demand Pressed: ${leader.name}`,
        detail: `The ${factionType.replace('_', ' ')} faction forced concessions from ${ruler.name} (-25 Gold, -35 Prestige).`,
      });
      nextFactions.push({
        id: old?.id ?? `fac_${dyn.id}_${leader.id}`,
        dynastyId: dyn.id,
        type: factionType,
        leaderCharId: leader.id,
        discontent: 10,
        strengthPct,
        formedYear: old?.formedYear ?? year,
        pacifiedUntilYear: year + 12,
      });
    } else if (rawDiscontent >= 20) {
      nextFactions.push({
        id: old?.id ?? `fac_${dyn.id}_${leader.id}`,
        dynastyId: dyn.id,
        type: factionType,
        leaderCharId: leader.id,
        discontent: rawDiscontent,
        strengthPct,
        formedYear: old?.formedYear ?? year,
      });
    }
  }
  map.factions = nextFactions;

  // Bubble newly added AI chronicle entries into `entries` so callers get accurate counts
  const addedCount = map.chronicle.length - prevChronicleLen;
  if (addedCount > 0) {
    const newAiLogs = map.chronicle.slice(0, addedCount);
    entries.push(...newAiLogs);
  }

  return map;
}
