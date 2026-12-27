import fs from 'node:fs';
import { generateHexMap } from '../src/game/mapGen.ts';
import { deserializeMap, serializeMap } from '../src/game/mapStore.ts';
import { DEFAULT_RULESET, getDynastyRules, validateRuleset } from '../src/game/ruleset.ts';
import { evaluateRealmModifiers, inspectRealmModifiers } from '../src/game/modifiers.ts';
import { getLargestContiguousCluster } from '../src/render/hexRenderer.ts';
import { createSeededRng } from '../src/game/turnChanges.ts';
import { runYearTurn } from '../src/game/turnManager.ts';
import { applyEventChoice, resolveBelligerentSides, previewWarPower } from '../src/game/diplomacy.ts';
import {
  EVENT_REGISTRY,
  matchOwnedHexes,
  pickRegisteredEvent,
  pruneDeadRulerEvents,
  recordFiredEvent,
} from '../src/game/eventRegistry.ts';
import { pruneOldMemories, recordMemory } from '../src/game/memory.ts';
import { phaseStoryArcs } from '../src/game/storyArcs.ts';

const failures: string[] = [];
function check(cond: boolean, label: string, detail?: string) {
  if (!cond) {
    failures.push(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    console.error(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    console.log(`PASS: ${label}${detail ? ` (${detail})` : ''}`);
  }
}

// 1. Ruleset static validation
const rsErrs = validateRuleset(DEFAULT_RULESET);
check(rsErrs.length === 0, 'validateRuleset() passed', `${rsErrs.length} errors`);

// 2. Deterministic 100-year reproducibility check
function runYears(seed: number, years: number) {
  let sim = generateHexMap(22, 16, 4207);
  const pDyn = Object.keys(sim.dynasties)[0];
  const rng = createSeededRng(seed);
  let totalChanges = 0;
  let events = 0;
  for (let y = 0; y < years; y++) {
    const res = runYearTurn(sim, pDyn, rng);
    sim = res.nextMap;
    totalChanges += res.changes.length;
    if (res.triggeredEvent) {
      events++;
      sim = applyEventChoice(sim, res.triggeredEvent, res.triggeredEvent.choices[0], rng);
    }
  }
  return { sim, totalChanges, events };
}

const runA = runYears(202608, 100);
const runB = runYears(202608, 100);
const snap = (r: ReturnType<typeof runYears>) =>
  JSON.stringify({
    year: r.sim.settings.currentYear,
    chars: Object.keys(r.sim.characters).length,
    living: Object.values(r.sim.characters).filter((c) => c.alive).length,
    gold: Object.values(r.sim.dynasties).map((d) => d.treasury.gold),
    fired: r.sim.firedEventIds,
    changes: r.totalChanges,
    events: r.events,
  });
check(snap(runA) === snap(runB), 'Deterministic 100y seed reproducibility (exact match)', snap(runA));

// Verify TurnChange[] NOT persisted inside serialized saves
const serialized = serializeMap(runA.sim);
check(!serialized.includes('"changes"'), 'Ephemeral TurnChange[] NOT persisted in JSON saves');
check(serialized.length < 700_000, 'Save file stays compact after 100y run', `${serialized.length} bytes`);

// 3. 200-year firedEventIds hygiene: dyn:* survives FIFO flood & dead rul:* are pruned
const hygieneMap = generateHexMap(22, 16, 4207);
const pDyn = Object.keys(hygieneMap.dynasties)[0];
hygieneMap.firedEventIds = [];
recordFiredEvent(hygieneMap, `dyn:${pDyn}:harbor_storm_boom`);
for (let i = 0; i < 240; i++) {
  recordFiredEvent(hygieneMap, `rul:ghost_${i}:coronation_oath`);
}
const hasDynBeforePrune = hygieneMap.firedEventIds.includes(`dyn:${pDyn}:harbor_storm_boom`);
const rulCountCapped = hygieneMap.firedEventIds.filter((k) => k.startsWith('rul:')).length <= 200;
check(hasDynBeforePrune && rulCountCapped, 'dyn:* milestone never evicted by rul:* cap', `len=${hygieneMap.firedEventIds.length}`);
const pruned = pruneDeadRulerEvents(hygieneMap);
check(
  pruned === 200 && hygieneMap.firedEventIds.includes(`dyn:${pDyn}:harbor_storm_boom`),
  'pruneDeadRulerEvents sweeps all dead/missing rul:* entries and preserves dyn:*',
  `pruned=${pruned}, remaining=${hygieneMap.firedEventIds.length}`,
);

const run200 = runYears(202609, 200);
const deadRulLeft = (run200.sim.firedEventIds ?? []).filter((k) => {
  if (!k.startsWith('rul:')) return false;
  const cid = k.split(':')[1];
  return !run200.sim.characters[cid]?.alive;
});
check(deadRulLeft.length === 0, '200y run leaves zero dead rul:* keys in firedEventIds', `total=${run200.sim.firedEventIds?.length ?? 0}`);

// 4. resolveBelligerentSides mutual ally exclusion + coalition parity
const bellMap = generateHexMap(22, 16, 4207);
const ids = Object.keys(bellMap.dynasties);
bellMap.alliances.push(
  { id: 'a1', dynastyA: ids[0], dynastyB: ids[2], formedYear: 1066, reason: 'test' },
  { id: 'a2', dynastyA: ids[1], dynastyB: ids[2], formedYear: 1066, reason: 'mutual' },
);
bellMap.defensivePacts.push({ id: 'p1', targetDynastyId: ids[0], memberDynastyIds: [ids[3]], formedYear: 1066 });
const sides = resolveBelligerentSides(bellMap, ids[0], ids[1]);
const prevWar = previewWarPower(bellMap, ids[0], ids[1]);
check(
  !sides.attackerAllies.some((d) => d.id === ids[2]) && !sides.defenderAllies.some((d) => d.id === ids[2]),
  'Mutual ally excluded from both warring sides',
);
check(
  sides.defenderAllies.some((d) => d.id === ids[3]) && prevWar.defenderAllies.includes(bellMap.dynasties[ids[3]].name),
  'Defensive coalition member matches previewWarPower identically',
);

// 5. Event Registry scope checks
const evtMap = generateHexMap(22, 16, 4207);
const portDyn = Object.keys(evtMap.dynasties).find(
  (dId) => matchOwnedHexes(evtMap, dId, { structures: ['port'] }).length > 0,
);
if (portDyn) {
  const dyn = evtMap.dynasties[portDyn];
  const ruler = Object.values(evtMap.characters).find((c) => c.dynastyId === portDyn && c.alive && c.primaryTitleId) ?? null;
  const harborTpl = EVENT_REGISTRY.find((t) => t.id === 'harbor_storm_boom')!;
  check(harborTpl.onceScope === 'dynasty', 'Harbor milestone is dynasty-scoped');
  evtMap.firedEventIds = [`dyn:${dyn.id}:harbor_storm_boom`];
  const eRng = createSeededRng(77);
  let repeated = false;
  for (let i = 0; i < 40; i++) {
    const e = pickRegisteredEvent(evtMap, dyn, ruler, undefined, eRng);
    if (e?.title === 'Grand Harbor Trade Charter') repeated = true;
  }
  check(!repeated, 'Dynasty-scoped event never repeats for same dynasty');
}
const rulerTpl = EVENT_REGISTRY.find((t) => t.id === 'coronation_oath')!;
check(rulerTpl.onceScope === 'ruler', 'Coronation Oath is ruler-scoped');

// 6. Conditional Modifier Gates
const fortressRules = getDynastyRules('feudal', ['Fortress Builders']);
const noCastle = evaluateRealmModifiers(fortressRules, {
  hasAlly: false,
  threat: 0,
  ownedStructures: new Set(),
  ownsRiverHex: false,
});
const withCastle = evaluateRealmModifiers(fortressRules, {
  hasAlly: false,
  threat: 0,
  ownedStructures: new Set(['castle']),
  ownsRiverHex: false,
});
check(noCastle.levyModifierPct === 10 && withCastle.levyModifierPct === 16, 'Fortress Builders gate triggers only with castle');

const repRules = getDynastyRules('republic', ['Harbor Guilds', 'Silver Tongues']);
const bareRep = evaluateRealmModifiers(repRules, {
  hasAlly: false,
  threat: 0,
  ownedStructures: new Set(),
  ownsRiverHex: false,
});
const fullRep = evaluateRealmModifiers(repRules, {
  hasAlly: true,
  threat: 0,
  ownedStructures: new Set(['port']),
  ownsRiverHex: false,
});
check(
  bareRep.goldIncomePct === 15 && bareRep.prestigePct === 0 && fullRep.goldIncomePct === 27 && fullRep.prestigePct === 8,
  'Harbor Guilds & Silver Tongues gate cleanly on port & alliance',
);

// 7. Track A: Political memory pruning & Story Arc orphan cleanup
const memMap = generateHexMap(22, 16, 4207);
const memDynIds = Object.keys(memMap.dynasties);
const memRng = createSeededRng(333);
recordMemory(memMap, {
  year: 1066,
  kind: 'betrayal',
  subjectDynastyId: memDynIds[0],
  objectDynastyId: memDynIds[1],
  reason: 'Permanent blood betrayal',
  salience: 3,
  opinionHint: -20,
}, memRng);
for (let i = 0; i < 140; i++) {
  recordMemory(memMap, {
    year: 1070 + i,
    kind: 'snub',
    subjectDynastyId: memDynIds[0],
    objectDynastyId: memDynIds[1],
    reason: `Minor snub #${i}`,
    salience: 1,
    opinionHint: -2,
  }, memRng);
}
const prunedMems = pruneOldMemories(memMap.memories ?? []);
check(
  prunedMems.length <= 120 && prunedMems.some((m) => m.reason === 'Permanent blood betrayal'),
  'Memory pruning caps list at 120 while preserving salience=3 entries',
  `len=${prunedMems.length}`,
);

memMap.activeArcs = [
  {
    id: 'orphan_arc',
    templateId: 'succession_tension',
    dynastyId: memDynIds[0],
    castCharId: 'nonexistent_dead_char',
    step: 0,
    startedYear: 1066,
    lastBeatYear: 1064,
  },
];
phaseStoryArcs(memMap, 1068, [], [], memRng);
check(
  !(memMap.activeArcs ?? []).some((a) => a.id === 'orphan_arc'),
  'phaseStoryArcs orphan-cleanup guard aborts dead-cast arcs cleanly',
);

// 8. Track B: inspectRealmModifiers active/unmet split & BFS largest cluster centroid
const inspected = inspectRealmModifiers(getDynastyRules('republic', ['Harbor Guilds', 'Silver Tongues']), {
  hasAlly: false,
  threat: 0,
  ownedStructures: new Set(['port']),
  ownsRiverHex: false,
});
check(
  inspected.active.some((m) => m.label === 'Harbor Guilds') &&
    inspected.unmet.some((m) => m.label === 'Silver Tongues' && m.requirement?.includes('alliance')),
  'inspectRealmModifiers cleanly separates active vs unmet conditional modifiers',
);

const fragMap = generateHexMap(12, 10, 999);
for (const t of Object.values(fragMap.tiles)) t.ownerId = null;
// Big cluster of 3 adjacent hexes + tiny disconnected exclave of 1 hex
const keys = ['2,2', '3,2', '2,3', '8,6'];
for (const k of keys) {
  if (fragMap.tiles[k]) fragMap.tiles[k].ownerId = 'test_owner';
}
const bestCluster = getLargestContiguousCluster(fragMap.tiles, new Set(['test_owner']));
check(
  bestCluster.length === 3 && !bestCluster.some((t) => t.key === '8,6'),
  'BFS getLargestContiguousCluster excludes disconnected exclaves',
  `clusterSize=${bestCluster.length}`,
);

// 9. Schema v6 user save compatibility check (if local save exists)
const savePath = 'save/hexdynasty-4207.json';
if (fs.existsSync(savePath)) {
  const userRaw = fs.readFileSync(savePath, 'utf8');
  const userLoaded = deserializeMap(userRaw);
  check(
    userLoaded.ok &&
      userLoaded.data.schemaVersion === 6 &&
      Array.isArray(userLoaded.data.firedEventIds) &&
      Array.isArray(userLoaded.data.memories) &&
      Array.isArray(userLoaded.data.activeArcs),
    'User save hexdynasty-4207.json loads cleanly (Schema v6 + v0.9 defaults intact)',
    userLoaded.ok ? userLoaded.warning : userLoaded.error,
  );
} else {
  console.log('SKIP: save/hexdynasty-4207.json not present in working dir');
}

if (failures.length > 0) {
  console.error(`\nFAILED: ${failures.length} check(s)`);
  process.exit(1);
}
console.log('\nALL SOAK CHECKS PASSED.');
