import type {
  Character,
  CharacterAttributes,
  CharacterTrait,
  Dynasty,
  Gender,
  HexKey,
  HexMapData,
  HexTile,
  House,
  RealmOwner,
  Title,
  TitleTier,
} from './types';

export const TRAIT_LIST: CharacterTrait[] = [
  { id: 'brave', name: 'Brave', category: 'personality', color: '#e07a5f', modifiers: { martial: 3, intrigue: -1 }, summary: 'Commands respect in battle (+3 Martial).' },
  { id: 'greedy', name: 'Greedy', category: 'personality', color: '#f2c94c', modifiers: { stewardship: 2, diplomacy: -2 }, summary: 'Squeezes extra tax gold (+2 Stewardship, -2 Diplomacy).' },
  { id: 'just', name: 'Just', category: 'personality', color: '#78b7e6', modifiers: { diplomacy: 2, stewardship: 1, intrigue: -1 }, summary: 'Fair rule boosts realm trust.' },
  { id: 'ambitious', name: 'Ambitious', category: 'personality', color: '#d95d7a', modifiers: { martial: 2, stewardship: 2, intrigue: 2, diplomacy: 1 }, summary: 'Hungers for crowns and hexes.' },
  { id: 'deceitful', name: 'Deceitful', category: 'personality', color: '#9f7aea', modifiers: { intrigue: 4, diplomacy: -2 }, summary: 'Master of whispers (+4 Intrigue).' },
  { id: 'gregarious', name: 'Gregarious', category: 'personality', color: '#68d391', modifiers: { diplomacy: 3 }, summary: 'Wins alliances easily (+3 Diplomacy).' },
  { id: 'zealous', name: 'Zealous', category: 'personality', color: '#63b3ed', modifiers: { martial: 1, learning: 2, diplomacy: -1 }, summary: 'Empowers temples and crusades.' },
  { id: 'patient', name: 'Patient', category: 'personality', color: '#81e6d9', modifiers: { stewardship: 2, learning: 1 }, summary: 'Steady builder of estates.' },
  { id: 'genius', name: 'Genius', category: 'congenital', color: '#f6d365', modifiers: { martial: 4, stewardship: 4, intrigue: 4, diplomacy: 4, learning: 4 }, summary: 'Rare bloodline intellect (+4 all stats).' },
  { id: 'strong', name: 'Hale', category: 'congenital', color: '#e6914c', modifiers: { martial: 2 }, summary: 'Hardy stock (+2 Martial).' },
  { id: 'strategist', name: 'Strategist', category: 'education', color: '#c45b4b', modifiers: { martial: 3, stewardship: 1 }, summary: 'Excels in terrain warfare.' },
  { id: 'architect', name: 'Architect', category: 'education', color: '#c9a24b', modifiers: { stewardship: 3, learning: 1 }, summary: 'Boosts building adjacency & dev.' },
  { id: 'schemer', name: 'Schemer', category: 'education', color: '#8b5cf6', modifiers: { intrigue: 3 }, summary: 'Sharpens plots & assassination odds.' },
  { id: 'diplomat', name: 'Silver Tongue', category: 'education', color: '#4fd1c5', modifiers: { diplomacy: 3 }, summary: 'Unlocks stronger marriage pacts.' },
  { id: 'scholar', name: 'Scholar', category: 'education', color: '#7dd3fc', modifiers: { learning: 4 }, summary: 'Accelerates county development.' },
];

export const TRAIT_MAP: Record<string, CharacterTrait> = Object.fromEntries(
  TRAIT_LIST.map((t) => [t.id, t]),
);

export const TIER_ORDER: TitleTier[] = ['empire', 'kingdom', 'duchy', 'county', 'barony'];

export const TIER_LABELS: Record<TitleTier, string> = {
  empire: 'Empire',
  kingdom: 'Kingdom',
  duchy: 'Duchy',
  county: 'County',
  barony: 'Barony',
};

export const TIER_COLORS: Record<TitleTier, string> = {
  empire: '#f5d061',
  kingdom: '#d9a441',
  duchy: '#8ebee8',
  county: '#b8c4d0',
  barony: '#8c96a2',
};

export function getEffectiveAttributes(char: Character): CharacterAttributes {
  const result: CharacterAttributes = { ...char.attributes };
  for (const tid of char.traitIds) {
    const tr = TRAIT_MAP[tid];
    if (!tr) continue;
    result.martial += tr.modifiers.martial ?? 0;
    result.stewardship += tr.modifiers.stewardship ?? 0;
    result.intrigue += tr.modifiers.intrigue ?? 0;
    result.diplomacy += tr.modifiers.diplomacy ?? 0;
    result.learning += tr.modifiers.learning ?? 0;
  }
  return {
    martial: Math.max(0, result.martial),
    stewardship: Math.max(0, result.stewardship),
    intrigue: Math.max(0, result.intrigue),
    diplomacy: Math.max(0, result.diplomacy),
    learning: Math.max(0, result.learning),
  };
}

export interface CharacterEffects {
  levyModifierPct: number;
  goldIncomePct: number;
  domainLimit: number;
  plotPowerPct: number;
  schemeDefensePct: number;
  vassalOpinion: number;
  maxAlliances: number;
  devGrowthPct: number;
}

export function computeCharacterEffects(char: Character): CharacterEffects {
  const a = getEffectiveAttributes(char);
  return {
    levyModifierPct: (a.martial - 8) * 5,
    goldIncomePct: (a.stewardship - 8) * 6,
    domainLimit: Math.max(2, Math.floor(3 + a.stewardship / 4)),
    plotPowerPct: Math.round(50 + a.intrigue * 7),
    schemeDefensePct: Math.round(a.intrigue * 4),
    vassalOpinion: (a.diplomacy - 8) * 3,
    maxAlliances: Math.max(1, Math.floor(1 + a.diplomacy / 6)),
    devGrowthPct: (a.learning - 8) * 5,
  };
}

export function getPrimaryTitle(char: Character, titles: Record<string, Title>): Title | null {
  if (char.primaryTitleId && titles[char.primaryTitleId]) {
    return titles[char.primaryTitleId];
  }
  return Object.values(titles).find((t) => t.holderId === char.id) ?? null;
}

export function getHeldTitles(charId: string, titles: Record<string, Title>): Title[] {
  return Object.values(titles)
    .filter((t) => t.holderId === charId)
    .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
}

/**
 * Recompute each character's `heldHexKeys` strictly from the titles they hold.
 */
export function syncHeldHexKeys(map: HexMapData): HexMapData {
  const hexSets = new Map<string, Set<HexKey>>();
  for (const cid of Object.keys(map.characters)) {
    hexSets.set(cid, new Set());
  }
  for (const title of Object.values(map.titles)) {
    if (!title.holderId) continue;
    const set = hexSets.get(title.holderId);
    if (!set) continue;
    for (const hk of title.hexKeys) {
      set.add(hk);
    }
  }
  const nextChars: Record<string, Character> = {};
  for (const [cid, char] of Object.entries(map.characters)) {
    nextChars[cid] = {
      ...char,
      heldHexKeys: Array.from(hexSets.get(cid) ?? []),
    };
  }
  return { ...map, characters: nextChars };
}

/**
 * Simple eldest-living-child heir helper for quick succession preview.
 */
export function pickHeirId(char: Character, characters: Record<string, Character>): string | null {
  const livingKids = char.childIds
    .map((id) => characters[id])
    .filter((c): c is Character => Boolean(c && c.alive))
    .sort((a, b) => a.birthYear - b.birthYear);
  if (livingKids.length > 0) return livingKids[0].id;
  const livingSpouse = char.spouseIds
    .map((id) => characters[id])
    .find((c): c is Character => Boolean(c && c.alive));
  return livingSpouse?.id ?? null;
}

export function getTitleHexesRecursively(
  titleId: string,
  titles: Record<string, Title>,
  visited = new Set<string>(),
): HexKey[] {
  if (visited.has(titleId)) return [];
  visited.add(titleId);
  const title = titles[titleId];
  if (!title) return [];
  const result = new Set<HexKey>(title.hexKeys);
  for (const other of Object.values(titles)) {
    if (other.parentTitleId === titleId) {
      for (const hk of getTitleHexesRecursively(other.id, titles, visited)) {
        result.add(hk);
      }
    }
  }
  return Array.from(result);
}

interface DynastyBlueprint {
  ownerId: string;
  dynastyName: string;
  motto: string;
  founderName: string;
  founderGender: Gender;
  legacies: string[];
  rulerName: string;
  rulerGender: Gender;
  spouseName: string;
  spouseGender: Gender;
  siblingName: string;
  siblingGender: Gender;
  children: { name: string; gender: Gender; age: number; traits: string[] }[];
  cadetHouseName?: string;
  cadetMotto?: string;
  realmTier: TitleTier;
  realmName: string;
  duchyName: string;
  rulerTraits: string[];
  rulerStats: CharacterAttributes;
}

const BLUEPRINTS: DynastyBlueprint[] = [
  {
    ownerId: 'house_valen',
    dynastyName: 'Valen',
    motto: 'Iron Holds What Blood Claims',
    founderName: 'Lord Cedric Valen',
    founderGender: 'male',
    legacies: ['Fortress Builders', 'Line of Wardens'],
    rulerName: 'Duke Aldric Valen',
    rulerGender: 'male',
    spouseName: 'Duchess Lyra Ashborn',
    spouseGender: 'female',
    siblingName: 'Ser Rowan Valen',
    siblingGender: 'male',
    children: [
      { name: 'Edric Valen', gender: 'male', age: 18, traits: ['brave', 'ambitious'] },
      { name: 'Elena Valen', gender: 'female', age: 15, traits: ['patient', 'diplomat'] },
      { name: 'Garrick Valen', gender: 'male', age: 11, traits: ['strong'] },
    ],
    cadetHouseName: 'Valen-Redwatch',
    cadetMotto: 'Watchful at Dusk',
    realmTier: 'kingdom',
    realmName: 'Kingdom of Valen',
    duchyName: 'Duchy of Redwatch',
    rulerTraits: ['brave', 'just', 'strategist'],
    rulerStats: { martial: 16, stewardship: 11, intrigue: 9, diplomacy: 12, learning: 8 },
  },
  {
    ownerId: 'crown_solis',
    dynastyName: 'Solari',
    motto: 'By Dawn Our Banner Rises',
    founderName: 'King Aurelian the First',
    founderGender: 'male',
    legacies: ['Golden Treasury', 'Radiant Legitimacy'],
    rulerName: 'Queen Aurelia I',
    rulerGender: 'female',
    spouseName: 'Prince Cassian Solari',
    spouseGender: 'male',
    siblingName: 'Lady Celeste Solari',
    siblingGender: 'female',
    children: [
      { name: 'Princess Helena Solari', gender: 'female', age: 19, traits: ['genius', 'gregarious'] },
      { name: 'Prince Julian Solari', gender: 'male', age: 14, traits: ['greedy', 'architect'] },
    ],
    realmTier: 'kingdom',
    realmName: 'Crown of Solis',
    duchyName: 'Duchy of Sunreach',
    rulerTraits: ['ambitious', 'gregarious', 'architect'],
    rulerStats: { martial: 10, stewardship: 17, intrigue: 12, diplomacy: 15, learning: 13 },
  },
  {
    ownerId: 'ironmarch',
    dynastyName: 'Ironmarch',
    motto: 'Steel Never Kneels',
    founderName: 'Warlord Halvar the Frostborn',
    founderGender: 'male',
    legacies: ['Winter Raiders', 'Hardy Kin'],
    rulerName: 'High Chief Torin',
    rulerGender: 'male',
    spouseName: 'Shieldmaiden Astrid',
    spouseGender: 'female',
    siblingName: 'Freya Ironmarch',
    siblingGender: 'female',
    children: [
      { name: 'Bjorn Ironmarch', gender: 'male', age: 20, traits: ['strong', 'brave'] },
      { name: 'Sigrid Ironmarch', gender: 'female', age: 16, traits: ['deceitful', 'schemer'] },
    ],
    realmTier: 'duchy',
    realmName: 'High Chiefdom of Ironmarch',
    duchyName: 'Hold of Frostgate',
    rulerTraits: ['brave', 'strong', 'strategist'],
    rulerStats: { martial: 18, stewardship: 8, intrigue: 11, diplomacy: 7, learning: 6 },
  },
  {
    ownerId: 'emerald_reach',
    dynastyName: 'Voss',
    motto: 'Gold Flows Where Rivers Run',
    founderName: 'Merchant-Prince Orin Voss',
    founderGender: 'male',
    legacies: ['Harbor Guilds', 'Silver Tongues'],
    rulerName: 'Doge Maren Voss',
    rulerGender: 'female',
    spouseName: 'Consort Luca Verdant',
    spouseGender: 'male',
    siblingName: 'Admiral Theo Voss',
    siblingGender: 'male',
    children: [
      { name: 'Clara Voss', gender: 'female', age: 17, traits: ['patient', 'gregarious'] },
      { name: 'Marcus Voss', gender: 'male', age: 13, traits: ['greedy'] },
    ],
    realmTier: 'duchy',
    realmName: 'Emerald Republic',
    duchyName: 'Merchant League of Emerald',
    rulerTraits: ['greedy', 'diplomat', 'architect'],
    rulerStats: { martial: 8, stewardship: 18, intrigue: 13, diplomacy: 16, learning: 11 },
  },
  {
    ownerId: 'ashen_see',
    dynastyName: 'Seraphim',
    motto: 'From Ash, Eternal Law',
    founderName: 'Arch-Prelate Malakor',
    founderGender: 'male',
    legacies: ['Monastic Order', 'Sacred Bloodline'],
    rulerName: 'Arch-Prelate Seraph',
    rulerGender: 'male',
    spouseName: 'Matron Vespera',
    spouseGender: 'female',
    siblingName: 'Brother Darian',
    siblingGender: 'male',
    children: [
      { name: 'Sera Seraphim', gender: 'female', age: 16, traits: ['zealous', 'scholar'] },
    ],
    realmTier: 'duchy',
    realmName: 'Ashen Theocracy',
    duchyName: 'Bishopric of Cinder',
    rulerTraits: ['zealous', 'deceitful', 'scholar'],
    rulerStats: { martial: 9, stewardship: 12, intrigue: 16, diplomacy: 11, learning: 18 },
  },
];

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

export function seedDynasticData(
  owners: RealmOwner[],
  tiles: Record<HexKey, HexTile>,
  currentYear = 1066,
): {
  dynasties: Record<string, Dynasty>;
  houses: Record<string, House>;
  characters: Record<string, Character>;
  titles: Record<string, Title>;
  owners: RealmOwner[];
} {
  const dynasties: Record<string, Dynasty> = {};
  const houses: Record<string, House> = {};
  const characters: Record<string, Character> = {};
  const titles: Record<string, Title> = {};

  const updatedOwners = owners.map((owner, idx) => {
    const bp = BLUEPRINTS.find((b) => b.ownerId === owner.id) ?? BLUEPRINTS[idx % BLUEPRINTS.length];
    const dynastyId = `dyn_${owner.id}`;
    const mainHouseId = `hs_${owner.id}`;
    const founderId = `chr_${owner.id}_founder`;
    const founderSpouseId = `chr_${owner.id}_matriarch`;
    const rulerId = `chr_${owner.id}_ruler`;
    const spouseId = `chr_${owner.id}_spouse`;
    const siblingId = `chr_${owner.id}_sibling`;

    const childIds: string[] = bp.children.map((_, ci) => `chr_${owner.id}_child_${ci + 1}`);
    const founderBirth = currentYear - 86;
    const founderDeath = currentYear - 18;
    const rulerAge = 38 + (idx * 3) % 9;

    dynasties[dynastyId] = {
      id: dynastyId,
      name: bp.dynastyName,
      motto: bp.motto,
      color: owner.color,
      borderColor: owner.borderColor,
      founderName: bp.founderName,
      founderId,
      foundedYear: founderBirth + 20,
      prestige: 650 + (5 - idx) * 180,
      renown: 240 + (5 - idx) * 60,
      threat: 0,
      governmentTag: owner.governmentTag,
      successionLaw: idx === 0 || idx === 2 ? 'partition' : 'primogeniture',
      legacies: bp.legacies,
      treasury: {
        gold: 120 + (5 - idx) * 25,
        food: 80 + (5 - idx) * 12,
        levies: 300 + (5 - idx) * 45,
        lastGoldDelta: 0,
        lastFoodDelta: 0,
        lastPrestigeDelta: 0,
      },
    };

    houses[mainHouseId] = {
      id: mainHouseId,
      dynastyId,
      name: `House ${bp.dynastyName}`,
      motto: bp.motto,
      color: owner.color,
      borderColor: owner.borderColor,
      founderId,
      headId: rulerId,
      prestige: 420 + (5 - idx) * 110,
      isCadetBranch: false,
    };

    // Optional cadet branch led by sibling for rich House/Dynasty demo
    let siblingHouseId = mainHouseId;
    if (bp.cadetHouseName) {
      siblingHouseId = `hs_${owner.id}_cadet`;
      houses[siblingHouseId] = {
        id: siblingHouseId,
        dynastyId,
        name: `House ${bp.cadetHouseName}`,
        motto: bp.cadetMotto ?? bp.motto,
        color: '#a84f40',
        borderColor: '#f29f8d',
        founderId: siblingId,
        headId: siblingId,
        prestige: 160,
        isCadetBranch: true,
      };
    }

    // Collect hexes owned by this realm
    const ownedHexes = Object.values(tiles).filter((t) => t.ownerId === owner.id);
    const capitalHex =
      ownedHexes.find((t) => t.structure === 'castle' || t.structure === 'city' || t.structure === 'temple') ??
      ownedHexes[0] ??
      null;

    // Build Title hierarchy: Top Realm Title -> Duchy -> County / Barony
    const topTitleId = `t_${owner.id}_${slugify(bp.realmName)}`;
    const duchyTitleId = `t_${owner.id}_${slugify(bp.duchyName)}`;
    const countyTitleId = `t_${owner.id}_capital_county`;

    const baronyHexes = ownedHexes.filter((t) => t.structure !== 'none' && t.key !== capitalHex?.key).slice(0, 3);
    const countyHexes = ownedHexes.map((t) => t.key);

    const heirId = childIds[0] ?? siblingId;

    titles[topTitleId] = {
      id: topTitleId,
      name: bp.realmName,
      tier: bp.realmTier,
      holderId: rulerId,
      heirId,
      parentTitleId: null,
      hexKeys: countyHexes,
      color: owner.color,
      borderColor: owner.borderColor,
    };

    titles[duchyTitleId] = {
      id: duchyTitleId,
      name: bp.duchyName,
      tier: 'duchy',
      holderId: rulerId,
      heirId,
      parentTitleId: topTitleId,
      hexKeys: countyHexes,
      color: owner.color,
      borderColor: owner.borderColor,
    };

    titles[countyTitleId] = {
      id: countyTitleId,
      name: capitalHex?.name ? `County of ${capitalHex.name}` : `County of ${bp.dynastyName}`,
      tier: 'county',
      holderId: rulerId,
      heirId,
      parentTitleId: duchyTitleId,
      hexKeys: countyHexes,
      color: owner.color,
      borderColor: owner.borderColor,
    };

    // Give first named holding barony to sibling to showcase vassal/cadet land holding
    baronyHexes.forEach((bh, bi) => {
      const btId = `t_${owner.id}_barony_${bi + 1}`;
      const holder = bi === 0 ? siblingId : rulerId;
      titles[btId] = {
        id: btId,
        name: bh.name ? `Barony of ${bh.name}` : `Barony of (${bh.q},${bh.r})`,
        tier: 'barony',
        holderId: holder,
        heirId: holder === siblingId ? rulerId : heirId,
        parentTitleId: countyTitleId,
        hexKeys: [bh.key],
        color: owner.color,
        borderColor: owner.borderColor,
      };
      bh.titleId = btId;
    });

    for (const ht of ownedHexes) {
      if (!ht.titleId) {
        ht.titleId = countyTitleId;
      }
    }

    // Gen 1: Deceased founder & spouse
    characters[founderId] = {
      id: founderId,
      name: bp.founderName,
      age: founderDeath - founderBirth,
      birthYear: founderBirth,
      deathYear: founderDeath,
      gender: bp.founderGender,
      alive: false,
      dynastyId,
      houseId: mainHouseId,
      fatherId: null,
      motherId: null,
      spouseIds: [founderSpouseId],
      childIds: [rulerId, siblingId],
      attributes: { martial: 14, stewardship: 13, intrigue: 10, diplomacy: 12, learning: 10 },
      traitIds: ['ambitious', 'brave'],
      primaryTitleId: null,
      heldHexKeys: [],
      prestige: 900,
      piety: 320,
      notes: `Founder of Dynasty ${bp.dynastyName}.`,
    };

    characters[founderSpouseId] = {
      id: founderSpouseId,
      name: `Lady Isolde of ${bp.dynastyName}`,
      age: 62,
      birthYear: founderBirth + 4,
      deathYear: founderBirth + 66,
      gender: bp.founderGender === 'male' ? 'female' : 'male',
      alive: false,
      dynastyId,
      houseId: mainHouseId,
      fatherId: null,
      motherId: null,
      spouseIds: [founderId],
      childIds: [rulerId, siblingId],
      attributes: { martial: 7, stewardship: 14, intrigue: 11, diplomacy: 15, learning: 12 },
      traitIds: ['patient', 'just'],
      primaryTitleId: null,
      heldHexKeys: [],
      prestige: 340,
      piety: 280,
      notes: 'Consort to the dynasty founder.',
    };

    // Gen 2: Current ruler, spouse, sibling
    characters[rulerId] = {
      id: rulerId,
      name: bp.rulerName,
      age: rulerAge,
      birthYear: currentYear - rulerAge,
      deathYear: null,
      gender: bp.rulerGender,
      alive: true,
      dynastyId,
      houseId: mainHouseId,
      fatherId: founderId,
      motherId: founderSpouseId,
      spouseIds: [spouseId],
      childIds,
      attributes: bp.rulerStats,
      traitIds: bp.rulerTraits,
      primaryTitleId: topTitleId,
      heldHexKeys: [...countyHexes],
      prestige: 520,
      piety: 240,
      notes: `Current head of House ${bp.dynastyName}.`,
    };

    characters[spouseId] = {
      id: spouseId,
      name: bp.spouseName,
      age: rulerAge - 3,
      birthYear: currentYear - (rulerAge - 3),
      deathYear: null,
      gender: bp.spouseGender,
      alive: true,
      dynastyId,
      houseId: mainHouseId,
      fatherId: null,
      motherId: null,
      spouseIds: [rulerId],
      childIds,
      attributes: { martial: 8, stewardship: 13, intrigue: 12, diplomacy: 14, learning: 11 },
      traitIds: ['gregarious', 'patient'],
      primaryTitleId: null,
      heldHexKeys: [],
      prestige: 210,
      piety: 150,
      notes: 'Royal consort.',
    };

    const siblingBarony = baronyHexes[0] ? `t_${owner.id}_barony_1` : null;
    characters[siblingId] = {
      id: siblingId,
      name: bp.siblingName,
      age: rulerAge - 4,
      birthYear: currentYear - (rulerAge - 4),
      deathYear: null,
      gender: bp.siblingGender,
      alive: true,
      dynastyId,
      houseId: siblingHouseId,
      fatherId: founderId,
      motherId: founderSpouseId,
      spouseIds: [],
      childIds: [],
      attributes: { martial: 14, stewardship: 9, intrigue: 13, diplomacy: 10, learning: 8 },
      traitIds: ['ambitious', 'deceitful'],
      primaryTitleId: siblingBarony,
      heldHexKeys: baronyHexes[0] ? [baronyHexes[0].key] : [],
      prestige: 185,
      piety: 90,
      notes: bp.cadetHouseName
        ? `Founded cadet branch House ${bp.cadetHouseName}.`
        : 'Younger sibling and claimant.',
    };

    // Gen 3: Children / heirs
    bp.children.forEach((child, ci) => {
      const cid = childIds[ci];
      characters[cid] = {
        id: cid,
        name: child.name,
        age: child.age,
        birthYear: currentYear - child.age,
        deathYear: null,
        gender: child.gender,
        alive: true,
        dynastyId,
        houseId: mainHouseId,
        fatherId: bp.rulerGender === 'male' ? rulerId : spouseId,
        motherId: bp.rulerGender === 'female' ? rulerId : spouseId,
        spouseIds: [],
        childIds: [],
        attributes: {
          martial: 7 + ((ci * 3 + idx) % 8),
          stewardship: 8 + ((ci * 2 + idx) % 7),
          intrigue: 6 + ((ci * 4 + idx) % 8),
          diplomacy: 8 + ((ci * 2 + idx * 2) % 7),
          learning: 7 + ((ci * 3 + 1) % 7),
        },
        traitIds: child.traits,
        primaryTitleId: null,
        heldHexKeys: [],
        prestige: 40 + ci * 15,
        piety: 20,
        notes: ci === 0 ? `Primary heir to ${bp.realmName}.` : 'Line of succession.',
      };
    });

    return {
      ...owner,
      dynastyId,
      houseId: mainHouseId,
      primaryTitleId: topTitleId,
      rulerPlaceholder: bp.rulerName,
    };
  });

  return {
    dynasties,
    houses,
    characters,
    titles,
    owners: updatedOwners,
  };
}

/**
 * Create a new Cadet Branch house led by an ambitious sibling/younger heir.
 */
export function foundCadetBranch(
  map: HexMapData,
  founderId: string,
  branchName: string,
  motto: string,
): { ok: true; nextMap: HexMapData; houseId: string } | { ok: false; error: string } {
  const founder = map.characters[founderId];
  if (!founder || !founder.alive) return { ok: false, error: 'Founder must be alive.' };
  if (founder.age < 16) return { ok: false, error: 'Founder must be at least 16.' };
  const dyn = map.dynasties[founder.dynastyId];
  if (!dyn) return { ok: false, error: 'Dynasty not found.' };
  const currentHouse = map.houses[founder.houseId];
  if (currentHouse?.headId === founder.id && !currentHouse.isCadetBranch) {
    return { ok: false, error: 'The main house head cannot break off a cadet branch.' };
  }

  const houseId = `hs_${founder.dynastyId}_cadet_${Date.now()}`;
  const cleanName = branchName.trim() || `${dyn.name}-${founder.name.split(' ')[0]}`;
  const newHouse: House = {
    id: houseId,
    dynastyId: dyn.id,
    name: cleanName.startsWith('House ') ? cleanName : `House ${cleanName}`,
    motto: motto.trim() || `${dyn.motto} — Branch`,
    color: '#7c5368',
    borderColor: '#d99ec2',
    founderId: founder.id,
    headId: founder.id,
    prestige: 120,
    isCadetBranch: true,
  };

  const nextChars = { ...map.characters };
  nextChars[founder.id] = { ...founder, houseId, prestige: founder.prestige + 40 };
  // Move living children into the new cadet house as well
  for (const cid of founder.childIds) {
    if (nextChars[cid]) {
      nextChars[cid] = { ...nextChars[cid], houseId };
    }
  }

  const entry = {
    id: `cadet_${map.settings.currentYear}_${Math.floor(Math.random() * 99999)}`,
    year: map.settings.currentYear,
    category: 'succession' as const,
    dynastyId: dyn.id,
    characterId: founder.id,
    title: `Cadet Branch Founded: ${newHouse.name}`,
    detail: `${founder.name} broke from the main line to found ${newHouse.name} (“${newHouse.motto}”).`,
  };

  return {
    ok: true,
    houseId,
    nextMap: {
      ...map,
      houses: { ...map.houses, [houseId]: newHouse },
      characters: nextChars,
      chronicle: [entry, ...map.chronicle].slice(0, 400),
    },
  };
}
