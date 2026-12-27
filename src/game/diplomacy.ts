import { computeCharacterEffects, getEffectiveAttributes, syncHeldHexKeys } from './dynastyData';
import { cloneMap } from './mapStore';
import type {
  ActiveEventCard,
  Alliance,
  Character,
  ChronicleEntry,
  Dynasty,
  EventChoice,
  HexClaim,
  HexKey,
  HexMapData,
  Scheme,
  SchemeType,
} from './types';

export const CLAIM_GOLD_COST = 40;
export const CLAIM_PRESTIGE_COST = 25;

export function opinionKey(dynA: string, dynB: string): string {
  return [dynA, dynB].sort().join('|');
}

export function getOpinion(map: HexMapData, dynA: string, dynB: string): number {
  if (dynA === dynB) return 100;
  return map.opinions[opinionKey(dynA, dynB)] ?? 10;
}

export function adjustOpinion(map: HexMapData, dynA: string, dynB: string, delta: number): void {
  if (dynA === dynB) return;
  const k = opinionKey(dynA, dynB);
  const curr = map.opinions[k] ?? 10;
  map.opinions[k] = Math.max(-100, Math.min(100, curr + delta));
}

export function getAlliesForDynasty(map: HexMapData, dynastyId: string): Dynasty[] {
  const allyIds = new Set<string>();
  for (const a of map.alliances) {
    if (a.dynastyA === dynastyId) allyIds.add(a.dynastyB);
    else if (a.dynastyB === dynastyId) allyIds.add(a.dynastyA);
  }
  return Array.from(allyIds)
    .map((id) => map.dynasties[id])
    .filter((d): d is Dynasty => Boolean(d));
}

export function areAllied(map: HexMapData, dynA: string, dynB: string): boolean {
  return map.alliances.some(
    (a) =>
      (a.dynastyA === dynA && a.dynastyB === dynB) ||
      (a.dynastyA === dynB && a.dynastyB === dynA),
  );
}

export function findRulerForDynasty(map: HexMapData, dynastyId: string): Character | null {
  const living = Object.values(map.characters).filter((c) => c.dynastyId === dynastyId && c.alive);
  if (living.length === 0) return null;
  const titled = living.find((c) => c.primaryTitleId && map.titles[c.primaryTitleId]);
  return titled ?? living.sort((a, b) => b.prestige - a.prestige)[0];
}

export function computeMarriageAcceptance(
  map: HexMapData,
  fromDynId: string,
  toDynId: string,
  fromChar: Character,
  toChar: Character,
): { score: number; accepted: boolean; reasons: string[] } {
  const fromDyn = map.dynasties[fromDynId];
  const toDyn = map.dynasties[toDynId];
  if (!fromDyn || !toDyn) {
    return { score: 0, accepted: false, reasons: ['Invalid dynasty'] };
  }

  const op = getOpinion(map, fromDynId, toDynId);
  const prestigeDiff = Math.round((fromDyn.prestige - toDyn.prestige) / 35);
  const diploBonus = Math.round(
    (getEffectiveAttributes(fromChar).diplomacy + getEffectiveAttributes(toChar).diplomacy) * 0.8,
  );
  const reasons: string[] = [];

  reasons.push(`Opinion: ${op >= 0 ? '+' : ''}${op}`);
  if (prestigeDiff !== 0) {
    reasons.push(`Prestige standing: ${prestigeDiff >= 0 ? '+' : ''}${prestigeDiff}`);
  }
  reasons.push(`Diplomacy appeal: +${diploBonus}`);

  const base = 15 + Math.round(op * 0.65) + Math.max(-25, Math.min(25, prestigeDiff)) + diploBonus;
  const score = Math.max(0, Math.min(100, base));
  return {
    score,
    accepted: score >= 50,
    reasons,
  };
}

export function seedInitialOpinions(dynastyIds: string[]): Record<string, number> {
  const opinions: Record<string, number> = {};
  for (let i = 0; i < dynastyIds.length; i++) {
    for (let j = i + 1; j < dynastyIds.length; j++) {
      const k = opinionKey(dynastyIds[i], dynastyIds[j]);
      opinions[k] = -10 + ((i * 19 + j * 13) % 45);
    }
  }
  return opinions;
}

export function isMarriageEligible(map: HexMapData, char: Character): boolean {
  if (!char.alive) return false;
  if (char.age < 16) return false;
  const hasLivingSpouse = char.spouseIds.some((sid) => map.characters[sid]?.alive);
  return !hasLivingSpouse;
}

export function arrangeMarriage(
  prev: HexMapData,
  charAId: string,
  charBId: string,
): { ok: true; nextMap: HexMapData; message: string } | { ok: false; error: string } {
  const charA = prev.characters[charAId];
  const charB = prev.characters[charBId];
  if (!charA || !charB) return { ok: false, error: 'Selected character not found.' };
  if (!charA.alive || !charB.alive) return { ok: false, error: 'Both characters must be alive.' };
  if (charA.age < 16 || charB.age < 16) return { ok: false, error: 'Both characters must be at least age 16.' };
  if (charA.spouseIds.some((sid) => prev.characters[sid]?.alive) || charB.spouseIds.some((sid) => prev.characters[sid]?.alive)) {
    return { ok: false, error: 'Both characters must be unmarried.' };
  }
  if (charA.id === charB.id) return { ok: false, error: 'Cannot marry a character to themselves.' };
  if (charA.spouseIds.includes(charB.id)) return { ok: false, error: 'Already married.' };

  const evalRes = computeMarriageAcceptance(prev, charA.dynastyId, charB.dynastyId, charA, charB);
  const map = cloneMap(prev);
  const year = map.settings.currentYear;
  const dynA = map.dynasties[charA.dynastyId];
  const dynB = map.dynasties[charB.dynastyId];

  if (!evalRes.accepted) {
    adjustOpinion(map, charA.dynastyId, charB.dynastyId, -3);
    const entry: ChronicleEntry = {
      id: `dip_rej_${year}_${Math.floor(Math.random() * 99999)}`,
      year,
      category: 'diplomacy',
      dynastyId: charA.dynastyId,
      characterId: charA.id,
      title: `Marriage Proposal Declined`,
      detail: `${dynB?.name ?? 'Target'} rejected ${charA.name} & ${charB.name} (acceptance ${evalRes.score}%).`,
    };
    map.chronicle = [entry, ...map.chronicle].slice(0, 400);
    return { ok: false, error: `Rejected (${evalRes.score}% acceptance; needs 50%+ via Opinion/Prestige).` };
  }

  // Link spouses
  map.characters[charAId].spouseIds.push(charBId);
  map.characters[charBId].spouseIds.push(charAId);

  // Boost opinion & prestige
  adjustOpinion(map, charA.dynastyId, charB.dynastyId, 28);
  if (dynA) dynA.prestige += 25;
  if (dynB) dynB.prestige += 25;

  // Create formal Alliance if different dynasties and not yet allied
  let allianceCreated = false;
  if (charA.dynastyId !== charB.dynastyId && !areAllied(map, charA.dynastyId, charB.dynastyId)) {
    const alliance: Alliance = {
      id: `ally_${year}_${Math.floor(Math.random() * 99999)}`,
      dynastyA: charA.dynastyId,
      dynastyB: charB.dynastyId,
      formedYear: year,
      reason: `Marriage of ${charA.name} & ${charB.name}`,
    };
    map.alliances.push(alliance);
    allianceCreated = true;
  }

  const entry: ChronicleEntry = {
    id: `dip_mar_${year}_${Math.floor(Math.random() * 99999)}`,
    year,
    category: 'diplomacy',
    dynastyId: charA.dynastyId,
    characterId: charA.id,
    title: allianceCreated
      ? `Marriage & Alliance: ${dynA?.name} – ${dynB?.name}`
      : `Royal Marriage: ${charA.name} & ${charB.name}`,
    detail: allianceCreated
      ? `${charA.name} wed ${charB.name}, forging a military alliance (+28 Opinion, +25 Prestige).`
      : `${charA.name} wed ${charB.name} (+25 Prestige).`,
  };
  map.chronicle = [entry, ...map.chronicle].slice(0, 400);

  return {
    ok: true,
    nextMap: map,
    message: allianceCreated
      ? `Married! Alliance forged with ${dynB?.name}.`
      : `Married ${charA.name} & ${charB.name}.`,
  };
}

export function fabricateClaim(
  prev: HexMapData,
  claimantDynastyId: string,
  hexKey: HexKey,
): { ok: true; nextMap: HexMapData; message: string } | { ok: false; error: string } {
  const tile = prev.tiles[hexKey];
  if (!tile) return { ok: false, error: 'Hex not found.' };
  if (!tile.ownerId) return { ok: false, error: 'Cannot fabricate a claim on unclaimed land.' };

  const targetOwner = prev.owners.find((o) => o.id === tile.ownerId);
  const targetDynastyId = targetOwner?.dynastyId;
  if (!targetDynastyId) return { ok: false, error: 'Hex owner is not linked to a dynasty.' };
  if (targetDynastyId === claimantDynastyId) return { ok: false, error: 'You already control this hex.' };

  const claimant = prev.dynasties[claimantDynastyId];
  if (!claimant) return { ok: false, error: 'Claimant dynasty not found.' };

  const existing = prev.claims.some(
    (c) => c.hexKey === hexKey && c.claimantDynastyId === claimantDynastyId,
  );
  if (existing) return { ok: false, error: 'You already have an active claim on this hex.' };

  if (claimant.treasury.gold < CLAIM_GOLD_COST || claimant.prestige < CLAIM_PRESTIGE_COST) {
    return {
      ok: false,
      error: `Needs ${CLAIM_GOLD_COST} Gold and ${CLAIM_PRESTIGE_COST} Prestige.`,
    };
  }

  const map = cloneMap(prev);
  const year = map.settings.currentYear;
  map.dynasties[claimantDynastyId].treasury.gold -= CLAIM_GOLD_COST;
  map.dynasties[claimantDynastyId].prestige -= CLAIM_PRESTIGE_COST;
  map.dynasties[claimantDynastyId].threat = Math.min(100, (map.dynasties[claimantDynastyId].threat ?? 0) + 7);
  adjustOpinion(map, claimantDynastyId, targetDynastyId, -18);

  const claim: HexClaim = {
    id: `clm_${year}_${Math.floor(Math.random() * 99999)}`,
    hexKey,
    claimantDynastyId,
    targetDynastyId,
    createdYear: year,
  };
  map.claims.push(claim);

  const targetDyn = map.dynasties[targetDynastyId];
  const entry: ChronicleEntry = {
    id: `dip_clm_${year}_${Math.floor(Math.random() * 99999)}`,
    year,
    category: 'diplomacy',
    dynastyId: claimantDynastyId,
    hexKey,
    title: `Claim Fabricated on (${hexKey})`,
    detail: `Dynasty ${claimant.name} forged a claim against ${targetDyn?.name ?? 'rival'} (-${CLAIM_GOLD_COST} Gold, -${CLAIM_PRESTIGE_COST} Prestige, -18 Opinion).`,
  };
  map.chronicle = [entry, ...map.chronicle].slice(0, 400);

  return {
    ok: true,
    nextMap: map,
    message: `Claim fabricated on (${hexKey})! Ready to declare war.`,
  };
}

export interface WarCalculation {
  attackerDynastyId: string;
  defenderDynastyId: string;
  attackerBaseLevies: number;
  attackerAllyLevies: number;
  attackerMartialPct: number;
  attackerTotalPower: number;
  attackerAllies: string[];
  defenderBaseLevies: number;
  defenderAllyLevies: number;
  defenderMartialPct: number;
  defenderTotalPower: number;
  defenderAllies: string[];
}

export function previewWarPower(
  map: HexMapData,
  attackerDynastyId: string,
  defenderDynastyId: string,
): WarCalculation {
  const atkDyn = map.dynasties[attackerDynastyId];
  const defDyn = map.dynasties[defenderDynastyId];
  const atkRuler = findRulerForDynasty(map, attackerDynastyId);
  const defRuler = findRulerForDynasty(map, defenderDynastyId);

  const atkMartialPct = atkRuler ? computeCharacterEffects(atkRuler).levyModifierPct : 0;
  const defMartialPct = defRuler ? computeCharacterEffects(defRuler).levyModifierPct : 0;

  // Exclude mutual allies from joining either side
  const atkAlliesRaw = getAlliesForDynasty(map, attackerDynastyId).filter(
    (d) => d.id !== defenderDynastyId,
  );
  const defAlliesRaw = getAlliesForDynasty(map, defenderDynastyId).filter(
    (d) => d.id !== attackerDynastyId,
  );
  // Defensive coalition members automatically defend against the high-threat attacker
  const pactMembers = (map.defensivePacts ?? [])
    .filter((p) => p.targetDynastyId === attackerDynastyId)
    .flatMap((p) => p.memberDynastyIds)
    .filter((id) => id !== attackerDynastyId && id !== defenderDynastyId)
    .map((id) => map.dynasties[id])
    .filter((d): d is Dynasty => Boolean(d));
  const defAlliesCombined = [...defAlliesRaw];
  for (const pm of pactMembers) {
    if (!defAlliesCombined.some((d) => d.id === pm.id)) {
      defAlliesCombined.push(pm);
    }
  }
  const atkAllies = atkAlliesRaw.filter((d) => !defAlliesCombined.some((x) => x.id === d.id));
  const defAllies = defAlliesCombined.filter((d) => !atkAlliesRaw.some((x) => x.id === d.id));

  const atkBase = atkDyn?.treasury.levies ?? 200;
  const defBase = defDyn?.treasury.levies ?? 200;
  const atkAllyLevies = Math.round(atkAllies.reduce((s, d) => s + d.treasury.levies * 0.55, 0));
  const defAllyLevies = Math.round(defAllies.reduce((s, d) => s + d.treasury.levies * 0.55, 0));

  const atkTotal = Math.round((atkBase + atkAllyLevies) * Math.max(0.5, 1 + atkMartialPct / 100));
  const defTotal = Math.round((defBase + defAllyLevies) * Math.max(0.5, 1 + defMartialPct / 100));

  return {
    attackerDynastyId,
    defenderDynastyId,
    attackerBaseLevies: atkBase,
    attackerAllyLevies: atkAllyLevies,
    attackerMartialPct: atkMartialPct,
    attackerTotalPower: atkTotal,
    attackerAllies: atkAllies.map((d) => d.name),
    defenderBaseLevies: defBase,
    defenderAllyLevies: defAllyLevies,
    defenderMartialPct: defMartialPct,
    defenderTotalPower: defTotal,
    defenderAllies: defAllies.map((d) => d.name),
  };
}

export function declareBorderWar(
  prev: HexMapData,
  claimId: string,
): { ok: true; nextMap: HexMapData; victory: boolean; message: string } | { ok: false; error: string } {
  const claim = prev.claims.find((c) => c.id === claimId);
  if (!claim) return { ok: false, error: 'Claim not found.' };

  const atkOwner = prev.owners.find((o) => o.dynastyId === claim.claimantDynastyId);
  if (!atkOwner) return { ok: false, error: 'Claimant has no realm owner color.' };

  const map = cloneMap(prev);
  const year = map.settings.currentYear;
  const calc = previewWarPower(map, claim.claimantDynastyId, claim.targetDynastyId);
  const atkDyn = map.dynasties[claim.claimantDynastyId];
  const defDyn = map.dynasties[claim.targetDynastyId];

  // Quick 3-skirmish resolution with mild battlefield variance
  let atkWins = 0;
  let defWins = 0;
  for (let i = 0; i < 3; i++) {
    const atkRoll = calc.attackerTotalPower * (0.82 + Math.random() * 0.36);
    const defRoll = calc.defenderTotalPower * (0.82 + Math.random() * 0.36);
    if (atkRoll >= defRoll) atkWins++;
    else defWins++;
  }
  const victory = atkWins >= 2;

  // Apply levy losses & prestige/opinion changes
  const atkLoss = Math.round(atkDyn.treasury.levies * (victory ? 0.14 : 0.28));
  const defLoss = Math.round(defDyn.treasury.levies * (victory ? 0.28 : 0.14));
  atkDyn.treasury.levies = Math.max(40, atkDyn.treasury.levies - atkLoss);
  defDyn.treasury.levies = Math.max(40, defDyn.treasury.levies - defLoss);

  // Break alliance between warring houses if one existed
  map.alliances = map.alliances.filter(
    (a) =>
      !(
        (a.dynastyA === claim.claimantDynastyId && a.dynastyB === claim.targetDynastyId) ||
        (a.dynastyA === claim.targetDynastyId && a.dynastyB === claim.claimantDynastyId)
      ),
  );
  adjustOpinion(map, claim.claimantDynastyId, claim.targetDynastyId, -35);

  // Consume claim
  map.claims = map.claims.filter((c) => c.id !== claimId);

  if (victory) {
    // Flip contested hex on the map & sync title hexKeys
    const tile = map.tiles[claim.hexKey];
    if (tile) {
      tile.ownerId = atkOwner.id;
      tile.titleId = atkOwner.primaryTitleId ?? tile.titleId;
    }
    const allTiles = Object.values(map.tiles);
    for (const [tid, title] of Object.entries(map.titles)) {
      const ownerForTitle = map.owners.find((o) => o.primaryTitleId === tid);
      if (ownerForTitle) {
        map.titles[tid] = {
          ...title,
          hexKeys: allTiles.filter((t) => t.ownerId === ownerForTitle.id).map((t) => t.key),
        };
      }
      if (title.tier === 'county') {
        const parent = title.parentTitleId ? map.titles[title.parentTitleId] : null;
        const ownerForCounty = map.owners.find(
          (o) => o.primaryTitleId === parent?.id || o.primaryTitleId === parent?.parentTitleId,
        );
        if (ownerForCounty) {
          map.titles[tid] = {
            ...title,
            hexKeys: allTiles.filter((t) => t.ownerId === ownerForCounty.id).map((t) => t.key),
          };
        }
      }
    }

    atkDyn.prestige += 80;
    atkDyn.threat = Math.min(100, (atkDyn.threat ?? 0) + 11);
    defDyn.prestige = Math.max(0, defDyn.prestige - 35);
    atkDyn.treasury.gold += 25;

    const entry: ChronicleEntry = {
      id: `war_win_${year}_${Math.floor(Math.random() * 99999)}`,
      year,
      category: 'war',
      dynastyId: claim.claimantDynastyId,
      hexKey: claim.hexKey,
      title: `Peace Victory: ${atkDyn.name} seized (${claim.hexKey})`,
      detail: `Skirmishes ${atkWins}-${defWins} (${calc.attackerTotalPower} vs ${calc.defenderTotalPower}${calc.attackerAllies.length ? `, backed by ${calc.attackerAllies.join(', ')}` : ''}). +80 Prestige, +25 War Spoils.`,
    };
    map.chronicle = [entry, ...map.chronicle].slice(0, 400);

    return {
      ok: true,
      nextMap: syncHeldHexKeys(map),
      victory: true,
      message: `Victory (${atkWins}-${defWins})! Claimed hex (${claim.hexKey}).`,
    };
  } else {
    atkDyn.prestige = Math.max(0, atkDyn.prestige - 45);
    defDyn.prestige += 65;

    const entry: ChronicleEntry = {
      id: `war_loss_${year}_${Math.floor(Math.random() * 99999)}`,
      year,
      category: 'war',
      dynastyId: claim.claimantDynastyId,
      hexKey: claim.hexKey,
      title: `Peace Defeat: ${defDyn.name} held (${claim.hexKey})`,
      detail: `Skirmishes ${atkWins}-${defWins} (${calc.attackerTotalPower} vs ${calc.defenderTotalPower}). ${atkDyn.name}'s assault was repelled.`,
    };
    map.chronicle = [entry, ...map.chronicle].slice(0, 400);

    return {
      ok: true,
      nextMap: syncHeldHexKeys(map),
      victory: false,
      message: `Defeat (${atkWins}-${defWins}). ${defDyn.name} defended (${claim.hexKey}).`,
    };
  }
}

export function rollInteractiveEvent(
  map: HexMapData,
  focusDynastyId: string,
): ActiveEventCard | null {
  const dyn = map.dynasties[focusDynastyId];
  if (!dyn) return null;
  const others = Object.values(map.dynasties).filter((d) => d.id !== focusDynastyId);
  const rival = others.length > 0 ? others[Math.floor(Math.random() * others.length)] : undefined;
  const ruler = findRulerForDynasty(map, focusDynastyId);
  const year = map.settings.currentYear;
  const id = `evt_${year}_${Math.floor(Math.random() * 99999)}`;

  const roll = Math.random();

  if (roll < 0.25) {
    return {
      id,
      year,
      dynastyId: dyn.id,
      targetDynastyId: rival?.id,
      characterId: ruler?.id,
      category: 'unrest',
      title: 'Peasant Unrest in the Shires',
      description: `A harsh harvest has stirred murmurs across Dynasty ${dyn.name}'s estates. Village elders demand temporary tax relief before mobs threaten the granaries.`,
      choices: [
        {
          id: 'cut_tax',
          label: 'Lower Taxes & Feed the Poor',
          summary: '-30 Gold, -15 Food → +20 Prestige, +10 Opinion',
          effect: { gold: -30, food: -15, prestige: 20, opinionDelta: 10 },
          outcomeText: `The peasants praised ${ruler?.name ?? dyn.name}'s mercy and peace returned.`,
        },
        {
          id: 'crush_unrest',
          label: 'Send Garrison Levies',
          summary: '+20 Gold, -40 Levies, -15 Prestige',
          effect: { gold: 20, levies: -40, prestige: -15 },
          outcomeText: `Order was restored by steel, though bitterness lingers in the fields.`,
        },
      ],
    };
  }

  if (roll < 0.5 && rival) {
    return {
      id,
      year,
      dynastyId: dyn.id,
      targetDynastyId: rival.id,
      characterId: ruler?.id,
      category: 'wedding',
      title: `Royal Banquet with ${rival.name}`,
      description: `Envoys from Dynasty ${rival.name} invite your court to celebrate a grand wedding feast. Hosting lavishly will sway their nobles, but the coffers will feel the strain.`,
      choices: [
        {
          id: 'lavish',
          label: 'Host a Lavish Feast',
          summary: `-45 Gold → +60 Prestige, +22 Opinion with ${rival.name}`,
          effect: { gold: -45, prestige: 60, opinionDelta: 22 },
          outcomeText: `Bards sang of Dynasty ${dyn.name}'s splendor throughout the realm.`,
        },
        {
          id: 'modest',
          label: 'Keep It Modest',
          summary: '+15 Gold, -10 Prestige, +5 Opinion',
          effect: { gold: 15, prestige: -10, opinionDelta: 5 },
          outcomeText: `You saved coin for war, leaving envoys politely underwhelmed.`,
        },
      ],
    };
  }

  if (roll < 0.75 && rival) {
    return {
      id,
      year,
      dynastyId: dyn.id,
      targetDynastyId: rival.id,
      characterId: ruler?.id,
      category: 'raid',
      title: `Border Raid from ${rival.name}`,
      description: `Outriders bearing ${rival.name}'s colors have swept across a border village, rustling cattle and testing your watchtowers.`,
      choices: [
        {
          id: 'retaliate',
          label: 'Ride Out in Pursuit',
          summary: `-50 Levies → +55 Prestige, -15 Opinion with ${rival.name}`,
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
    };
  }

  return {
    id,
    year,
    dynastyId: dyn.id,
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
  };
}

export function applyEventChoice(
  prev: HexMapData,
  card: ActiveEventCard,
  choice: EventChoice,
): HexMapData {
  const map = cloneMap(prev);
  const dyn = map.dynasties[card.dynastyId];
  if (dyn) {
    const fx = choice.effect;
    if (fx.gold) dyn.treasury.gold = Math.max(0, dyn.treasury.gold + fx.gold);
    if (fx.food) dyn.treasury.food = Math.max(0, dyn.treasury.food + fx.food);
    if (fx.prestige) dyn.prestige = Math.max(0, dyn.prestige + fx.prestige);
    if (fx.levies) dyn.treasury.levies = Math.max(20, dyn.treasury.levies + fx.levies);
    if (fx.opinionDelta && card.targetDynastyId) {
      adjustOpinion(map, card.dynastyId, card.targetDynastyId, fx.opinionDelta);
    } else if (fx.opinionDelta) {
      for (const other of Object.values(map.dynasties)) {
        if (other.id !== card.dynastyId) {
          adjustOpinion(map, card.dynastyId, other.id, Math.round(fx.opinionDelta / 2));
        }
      }
    }
    if (fx.addTraitId && card.characterId && map.characters[card.characterId]) {
      const ch = map.characters[card.characterId];
      if (!ch.traitIds.includes(fx.addTraitId)) {
        ch.traitIds.push(fx.addTraitId);
      }
    }
    if (fx.factionAction) {
      const fac = (map.factions ?? []).find((f) => f.dynastyId === card.dynastyId);
      if (fac) {
        if (fx.factionAction === 'concede') {
          const leader = map.characters[fac.leaderCharId];
          if (leader) {
            // Grant cadet branch status / autonomy and reduce discontent
            const existingHouse = map.houses[leader.houseId];
            if (existingHouse && !existingHouse.isCadetBranch) {
              const hsId = `hs_${dyn.id}_cadet_${card.year}`;
              map.houses[hsId] = {
                id: hsId,
                dynastyId: dyn.id,
                name: `House ${dyn.name}-${leader.name.split(' ')[0]}`,
                motto: `Autonomy Won in ${card.year}`,
                color: '#7c5368',
                borderColor: '#d99ec2',
                founderId: leader.id,
                headId: leader.id,
                prestige: 140,
                isCadetBranch: true,
              };
              leader.houseId = hsId;
            }
          }
          map.factions = map.factions.filter((f) => f.id !== fac.id);
          // Mark leader pacified via 15-year truce record so faction doesn't immediately respawn
          map.factions.push({
            ...fac,
            discontent: 0,
            pacifiedUntilYear: card.year + 15,
          });
        } else if (fx.factionAction === 'buy') {
          fac.discontent = 10;
          fac.pacifiedUntilYear = card.year + 10;
        } else if (fx.factionAction === 'civil_war') {
          const ruler = findRulerForDynasty(map, dyn.id);
          const rulerPower =
            dyn.treasury.levies *
            (1 + ((ruler ? computeCharacterEffects(ruler).levyModifierPct : 0) / 100));
          const rebelPower = dyn.treasury.levies * (fac.strengthPct / 100);
          const won = rulerPower * (0.85 + Math.random() * 0.35) >= rebelPower;
          dyn.treasury.levies = Math.max(40, Math.round(dyn.treasury.levies * (won ? 0.85 : 0.65)));
          if (won) {
            dyn.prestige += 55;
            fac.discontent = 0;
            fac.pacifiedUntilYear = card.year + 15;
          } else {
            dyn.prestige = Math.max(0, dyn.prestige - 60);
            dyn.treasury.gold = Math.max(0, dyn.treasury.gold - 30);
            fac.discontent = 20;
            fac.pacifiedUntilYear = card.year + 10;
          }
          map.chronicle.unshift({
            id: `civ_${card.year}_${Math.floor(Math.random() * 99999)}`,
            year: card.year,
            category: 'war',
            dynastyId: dyn.id,
            characterId: fac.leaderCharId,
            title: won
              ? `Civil War Won: ${dyn.name} Crushed Rebels`
              : `Civil War Lost: Concessions Forced in ${dyn.name}`,
            detail: won
              ? `Royal forces broke the faction (${Math.round(rulerPower)} vs ${Math.round(rebelPower)}). +55 Prestige.`
              : `Rebels overwhelmed royal levies (${Math.round(rulerPower)} vs ${Math.round(rebelPower)}). -60 Prestige, -30 Gold.`,
          });
        }
      }
    }
  }

  const entry: ChronicleEntry = {
    id: `evt_res_${card.year}_${Math.floor(Math.random() * 99999)}`,
    year: card.year,
    category: 'event',
    dynastyId: card.dynastyId,
    characterId: card.characterId,
    title: `${card.title}: ${choice.label}`,
    detail: choice.outcomeText,
  };
  map.chronicle = [entry, ...map.chronicle].slice(0, 400);
  return map;
}

export function computeSchemeChance(
  map: HexMapData,
  type: SchemeType,
  ownerChar: Character,
  targetChar: Character,
): number {
  const oa = getEffectiveAttributes(ownerChar);
  const ta = getEffectiveAttributes(targetChar);
  if (type === 'sway') {
    const op = getOpinion(map, ownerChar.dynastyId, targetChar.dynastyId);
    const raw = 62 + (oa.diplomacy - 8) * 3 + Math.round(op * 0.15);
    return Math.max(25, Math.min(95, raw));
  }
  // Assassinate: owner Intrigue vs target Intrigue
  const raw = 48 + (oa.intrigue - ta.intrigue) * 6;
  return Math.max(12, Math.min(92, raw));
}

export function startScheme(
  prev: HexMapData,
  type: SchemeType,
  ownerDynastyId: string,
  targetCharId: string,
): { ok: true; nextMap: HexMapData; message: string } | { ok: false; error: string } {
  const ownerChar = findRulerForDynasty(prev, ownerDynastyId);
  const targetChar = prev.characters[targetCharId];
  if (!ownerChar) return { ok: false, error: 'No living ruler to lead the scheme.' };
  if (!targetChar || !targetChar.alive) return { ok: false, error: 'Target must be alive.' };
  if (targetChar.dynastyId === ownerDynastyId) {
    return { ok: false, error: 'Choose a target from a foreign dynasty.' };
  }

  const already = prev.schemes.some(
    (s) => s.ownerDynastyId === ownerDynastyId && s.type === type,
  );
  if (already) {
    return {
      ok: false,
      error: `Already running a ${type} scheme. Cancel it first to start another.`,
    };
  }

  const map = cloneMap(prev);
  const chance = computeSchemeChance(map, type, ownerChar, targetChar);
  const scheme: Scheme = {
    id: `sch_${type}_${map.settings.currentYear}_${Math.floor(Math.random() * 99999)}`,
    type,
    ownerDynastyId,
    ownerCharId: ownerChar.id,
    targetCharId: targetChar.id,
    targetDynastyId: targetChar.dynastyId,
    progress: 0,
    successChance: chance,
    startedYear: map.settings.currentYear,
  };
  map.schemes.push(scheme);

  const entry: ChronicleEntry = {
    id: `sch_start_${map.settings.currentYear}_${Math.floor(Math.random() * 99999)}`,
    year: map.settings.currentYear,
    category: 'diplomacy',
    dynastyId: ownerDynastyId,
    characterId: targetChar.id,
    title: type === 'sway' ? `Sway Scheme Begun: ${targetChar.name}` : `Plot Begun: Assassinate ${targetChar.name}`,
    detail: `${ownerChar.name} initiated a ${type} scheme (${chance}% estimated success).`,
  };
  map.chronicle = [entry, ...map.chronicle].slice(0, 400);

  return {
    ok: true,
    nextMap: map,
    message: `Started ${type === 'sway' ? 'Sway' : 'Assassinate'} scheme on ${targetChar.name} (${chance}%).`,
  };
}

export function cancelScheme(prev: HexMapData, schemeId: string): HexMapData {
  const map = cloneMap(prev);
  map.schemes = map.schemes.filter((s) => s.id !== schemeId);
  return map;
}
