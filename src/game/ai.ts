import {
  CLAIM_GOLD_COST,
  CLAIM_PRESTIGE_COST,
  adjustOpinion,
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
import type { ChronicleEntry, Faction, HexMapData } from './types';

const THREAT_COALITION_THRESHOLD = 35;

/**
 * Decay threat slightly each year, check defensive coalitions,
 * refresh succession/cadet factions, and run autonomous AI turns
 * for non-player dynasties.
 */
export function runAutonomousAiAndFactions(
  initialMap: HexMapData,
  playerDynastyId: string | undefined,
  entries: ChronicleEntry[],
): HexMapData {
  let map = initialMap;
  const year = map.settings.currentYear;

  // 1. Annual threat decay
  for (const d of Object.values(map.dynasties)) {
    if (d.threat > 0) {
      d.threat = Math.max(0, d.threat - 3);
    }
  }

  // 2. Defensive Coalition / Pact Check
  const nextPacts = [];
  for (const target of Object.values(map.dynasties)) {
    if (target.threat < THREAT_COALITION_THRESHOLD) {
      // Dissolve old pact if threat fell below 20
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
      if (op <= 18 || target.threat >= 55) {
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

  // 3. Autonomous AI Turns for every non-player dynasty
  const aiDynasties = Object.values(map.dynasties).filter((d) => d.id !== playerDynastyId);
  for (const dyn of aiDynasties) {
    const others = Object.values(map.dynasties).filter((d) => d.id !== dyn.id);
    if (others.length === 0) continue;

    // A) AI Border War on existing favorable claim
    const myClaim = map.claims.find((c) => c.claimantDynastyId === dyn.id);
    if (myClaim && Math.random() < 0.34) {
      const warCalc = previewWarPower(map, dyn.id, myClaim.targetDynastyId);
      if (warCalc.attackerTotalPower >= warCalc.defenderTotalPower * 0.9) {
        const res = declareBorderWar(map, myClaim.id);
        if (res.ok) {
          map = res.nextMap;
          continue; // One major action per AI per year
        }
      }
    }

    // B) AI Fabricate Claim on neighbor hex (spends fraction of gold/prestige)
    if (
      dyn.treasury.gold >= CLAIM_GOLD_COST * 2.2 &&
      dyn.prestige >= CLAIM_PRESTIGE_COST * 2 &&
      Math.random() < 0.22
    ) {
      // Prefer lower-opinion rival (including other AI houses!)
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
          const picked = candidates[Math.floor(Math.random() * candidates.length)];
          const res = fabricateClaim(map, dyn.id, picked.key);
          if (res.ok) {
            map = res.nextMap;
            continue;
          }
        }
      }
    }

    // C) AI Arrange Marriage between eligible unmarried adults
    if (Math.random() < 0.24) {
      const myEligible = Object.values(map.characters).filter(
        (c) => c.dynastyId === dyn.id && isMarriageEligible(map, c),
      );
      if (myEligible.length > 0) {
        const otherTarget = others[Math.floor(Math.random() * others.length)];
        const theirEligible = Object.values(map.characters).filter(
          (c) => c.dynastyId === otherTarget.id && isMarriageEligible(map, c),
        );
        if (theirEligible.length > 0) {
          const res = arrangeMarriage(map, myEligible[0].id, theirEligible[0].id);
          if (res.ok) {
            map = res.nextMap;
            continue;
          }
        }
      }
    }

    // D) AI Sway Scheme to improve diplomacy
    const hasSway = (map.schemes ?? []).some((s) => s.ownerDynastyId === dyn.id && s.type === 'sway');
    if (!hasSway && Math.random() < 0.16) {
      const friendlyTarget = others[Math.floor(Math.random() * others.length)];
      const tRuler = findRulerForDynasty(map, friendlyTarget.id);
      if (tRuler) {
        const res = startScheme(map, 'sway', dyn.id, tRuler.id);
        if (res.ok) {
          map = res.nextMap;
        }
      }
    }
  }

  // 4. Refresh Succession / Cadet Factions
  const nextFactions: Faction[] = [];
  for (const dyn of Object.values(map.dynasties)) {
    const ruler = findRulerForDynasty(map, dyn.id);
    if (!ruler) continue;

    // Look for ambitious / deceitful / cadet living kin who aren't the ruler
    const rivals = Object.values(map.characters).filter(
      (c) =>
        c.dynastyId === dyn.id &&
        c.alive &&
        c.id !== ruler.id &&
        c.age >= 18 &&
        (c.traitIds.includes('ambitious') ||
          c.traitIds.includes('deceitful') ||
          map.houses[c.houseId]?.isCadetBranch),
    );

    if (rivals.length === 0) continue;
    const leader = rivals[0];
    const old = (map.factions ?? []).find((f) => f.dynastyId === dyn.id && f.leaderCharId === leader.id);
    const rulerDip = getEffectiveAttributes(ruler).diplomacy;
    const leaderInt = getEffectiveAttributes(leader).intrigue;
    const delta = Math.round(6 + (leaderInt - rulerDip) * 1.6);
    const discontent = Math.max(0, Math.min(100, (old?.discontent ?? 22) + delta));
    const strengthPct = Math.max(
      18,
      Math.min(130, Math.round(35 + rivals.length * 16 + (leader.heldHexKeys.length > 0 ? 18 : 0))),
    );

    const factionType = map.houses[leader.houseId]?.isCadetBranch
      ? 'cadet_autonomy'
      : leader.traitIds.includes('ambitious')
        ? 'claimant'
        : 'liberty';

    if (discontent >= 100) {
      // Press faction demand!
      dyn.prestige = Math.max(0, dyn.prestige - 35);
      dyn.treasury.gold = Math.max(0, dyn.treasury.gold - 25);
      adjustOpinion(map, dyn.id, dyn.id, 0);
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
        discontent: 30,
        strengthPct,
        formedYear: old?.formedYear ?? year,
      });
    } else if (discontent >= 20) {
      nextFactions.push({
        id: old?.id ?? `fac_${dyn.id}_${leader.id}`,
        dynastyId: dyn.id,
        type: factionType,
        leaderCharId: leader.id,
        discontent,
        strengthPct,
        formedYear: old?.formedYear ?? year,
      });
    }
  }
  map.factions = nextFactions;

  return map;
}
