import { useMemo, useState } from 'react';
import { getAlliesForDynasty } from '../game/diplomacy';
import { getRecentMemoriesForChar } from '../game/memory';
import { inspectRealmModifiers } from '../game/modifiers';
import { DEFAULT_RULESET, getDynastyRules } from '../game/ruleset';
import { HeraldicCrest } from './HeraldicCrest';
import {
  TIER_COLORS,
  TIER_LABELS,
  TIER_ORDER,
  TRAIT_LIST,
  TRAIT_MAP,
  computeCharacterEffects,
  getEffectiveAttributes,
  getHeldTitles,
  getPrimaryTitle,
} from '../game/dynastyData';
import type {
  Character,
  Gender,
  HexKey,
  HexMapData,
  SuccessionLaw,
} from '../game/types';
import { FamilyTreeView } from './FamilyTreeView';

interface DynastyPanelProps {
  map: HexMapData;
  selectedDynastyId: string;
  selectedCharId: string | null;
  onSelectDynasty: (id: string) => void;
  onSelectChar: (id: string) => void;
  onChangeSuccessionLaw: (dynastyId: string, law: SuccessionLaw) => void;
  onFocusHex: (key: HexKey) => void;
  onFocusOwner: (ownerHexKeys: HexKey[]) => void;
  onToggleAlive: (charId: string) => void;
  onAddChild: (parentId: string, name: string, gender: Gender) => void;
  onAddSpouse: (charId: string, name: string, gender: Gender) => void;
  onToggleTrait: (charId: string, traitId: string) => void;
  onFoundCadetBranch: (founderId: string, name: string, motto: string) => void;
  onCloseToMap: () => void;
}

export function DynastyPanel({
  map,
  selectedDynastyId,
  selectedCharId,
  onSelectDynasty,
  onSelectChar,
  onChangeSuccessionLaw,
  onFocusHex,
  onFocusOwner,
  onToggleAlive,
  onAddChild,
  onAddSpouse,
  onToggleTrait,
  onFoundCadetBranch,
  onCloseToMap,
}: DynastyPanelProps) {
  const [aliveOnly, setAliveOnly] = useState(false);
  const [showAddChild, setShowAddChild] = useState(false);
  const [showAddSpouse, setShowAddSpouse] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonGender, setNewPersonGender] = useState<Gender>('male');
  const [showTraitPicker, setShowTraitPicker] = useState(false);

  const dynasties = useMemo(() => Object.values(map.dynasties), [map.dynasties]);
  const dynasty = map.dynasties[selectedDynastyId] ?? dynasties[0];

  const dynastyHouses = useMemo(
    () => Object.values(map.houses).filter((h) => h.dynastyId === dynasty?.id),
    [map.houses, dynasty?.id],
  );

  const dynastyCharacters = useMemo(() => {
    if (!dynasty) return [];
    return Object.values(map.characters)
      .filter((c) => c.dynastyId === dynasty.id)
      .filter((c) => (!aliveOnly ? true : c.alive))
      .sort((a, b) => Number(b.alive) - Number(a.alive) || a.birthYear - b.birthYear);
  }, [map.characters, dynasty, aliveOnly]);

  const dynastyTitles = useMemo(() => {
    if (!dynasty) return [];
    const dynCharIds = new Set(
      Object.values(map.characters)
        .filter((c) => c.dynastyId === dynasty.id)
        .map((c) => c.id),
    );
    return Object.values(map.titles)
      .filter((t) => (t.holderId ? dynCharIds.has(t.holderId) : false))
      .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
  }, [map.titles, map.characters, dynasty]);

  const selectedChar: Character | null =
    (selectedCharId && map.characters[selectedCharId]) ||
    dynastyCharacters.find((c) => c.alive) ||
    dynastyCharacters[0] ||
    null;

  if (!dynasty) {
    return (
      <div className="dynasty-shell">
        <div className="empty-state">No dynasty data seeded yet.</div>
      </div>
    );
  }

  const effStats = selectedChar ? getEffectiveAttributes(selectedChar) : null;
  const effects = selectedChar ? computeCharacterEffects(selectedChar) : null;
  const primaryTitle = selectedChar ? getPrimaryTitle(selectedChar, map.titles) : null;
  const heldTitles = selectedChar ? getHeldTitles(selectedChar.id, map.titles) : [];
  const charHouse = selectedChar ? map.houses[selectedChar.houseId] : null;
  const charAllies = selectedChar ? getAlliesForDynasty(map, selectedChar.dynastyId) : [];
  const dynastyFactions = (map.factions ?? []).filter((f) => f.dynastyId === dynasty.id);
  const dynastyArcs = (map.activeArcs ?? []).filter((a) => a.dynastyId === dynasty.id);
  const dynastyModStatus = useMemo(() => {
    const ownerIds = new Set(map.owners.filter((o) => o.dynastyId === dynasty.id).map((o) => o.id));
    const ownedStructures = new Set(
      Object.values(map.tiles)
        .filter((t) => t.ownerId && ownerIds.has(t.ownerId) && t.structure !== 'none')
        .map((t) => t.structure),
    );
    const ownsRiverHex = Object.values(map.tiles).some(
      (t) => t.ownerId && ownerIds.has(t.ownerId) && t.riverEdges.length > 0,
    );
    return inspectRealmModifiers(getDynastyRules(dynasty.governmentTag, dynasty.legacies), {
      hasAlly: getAlliesForDynasty(map, dynasty.id).length > 0,
      threat: dynasty.threat ?? 0,
      ownedStructures,
      ownsRiverHex,
    });
  }, [map, dynasty]);
  const charMemories = selectedChar
    ? getRecentMemoriesForChar(map, selectedChar.id, selectedChar.dynastyId, 5)
    : [];
  const allDynastyHexes = Array.from(new Set(dynastyTitles.flatMap((t) => t.hexKeys)));

  const handleSubmitChild = () => {
    if (!selectedChar || !newPersonName.trim()) return;
    onAddChild(selectedChar.id, newPersonName.trim(), newPersonGender);
    setNewPersonName('');
    setShowAddChild(false);
  };

  const handleSubmitSpouse = () => {
    if (!selectedChar || !newPersonName.trim()) return;
    onAddSpouse(selectedChar.id, newPersonName.trim(), newPersonGender);
    setNewPersonName('');
    setShowAddSpouse(false);
  };

  return (
    <div className="dynasty-shell">
      {/* Left Dock: Dynasties, Houses, Titles */}
      <aside className="dock dock-left">
        <div className="dock-header">
          <span>Dynasties &amp; Houses</span>
          <button className="btn btn-sm" onClick={onCloseToMap}>
            Map
          </button>
        </div>

        <div className="dock-section">
          <div className="section-label">Great Bloodlines</div>
          <div className="brush-list">
            {dynasties.map((d) => (
              <button
                key={d.id}
                className={`brush-card ${d.id === dynasty.id ? 'active' : ''}`}
                onClick={() => onSelectDynasty(d.id)}
              >
                <HeraldicCrest
                  dynastyId={d.id}
                  color={d.color}
                  borderColor={d.borderColor}
                  size={24}
                  title={d.name}
                />
                <div style={{ minWidth: 0 }}>
                  <div className="brush-title">Dynasty {d.name}</div>
                  <div className="brush-meta">
                    {d.governmentTag.toUpperCase()} · Prestige {d.prestige}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="dock-section">
          <div className="section-label">
            <span>Houses ({dynastyHouses.length})</span>
          </div>
          <div className="brush-list">
            {dynastyHouses.map((h) => (
              <div key={h.id} className="house-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span className="swatch" style={{ background: h.color, borderColor: h.borderColor }} />
                  <div style={{ fontWeight: 700, fontSize: 12 }}>{h.name}</div>
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 3 }}>
                  {h.isCadetBranch ? 'Cadet Branch' : 'Main Line'} · Prestige {h.prestige}
                </div>
                <div style={{ fontSize: 10.5, fontStyle: 'italic', color: 'var(--text-muted)', marginTop: 2 }}>
                  “{h.motto}”
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="dock-section">
          <div className="section-label">
            <span>Members</span>
            <button className="btn btn-sm" onClick={() => setAliveOnly((v) => !v)}>
              {aliveOnly ? 'Living' : 'All'}
            </button>
          </div>
          <div className="brush-list">
            {dynastyCharacters.map((c) => (
              <button
                key={c.id}
                className={`brush-card ${selectedChar?.id === c.id ? 'active' : ''}`}
                onClick={() => onSelectChar(c.id)}
              >
                <span
                  className="swatch"
                  style={{
                    background: c.alive ? dynasty.color : '#3c434d',
                    borderRadius: '50%',
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div className="brush-title">{c.name}</div>
                  <div className="brush-meta">
                    {c.alive ? `Age ${c.age}` : `Died ${c.deathYear}`} · {c.heldHexKeys.length} hexes
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="dock-section" style={{ flex: 1 }}>
          <div className="section-label">
            <span>Titles ({dynastyTitles.length})</span>
          </div>
          <div className="brush-list">
            {dynastyTitles.map((t) => {
              const holder = t.holderId ? map.characters[t.holderId] : null;
              const heir = t.heirId ? map.characters[t.heirId] : null;
              return (
                <button
                  key={t.id}
                  className="brush-card"
                  onClick={() => {
                    if (t.holderId) onSelectChar(t.holderId);
                  }}
                >
                  <span className="tier-dot" style={{ background: TIER_COLORS[t.tier] }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="brush-title">
                      {t.name}{' '}
                      <span style={{ fontSize: 9.5, color: TIER_COLORS[t.tier] }}>
                        ({TIER_LABELS[t.tier]})
                      </span>
                    </div>
                    <div className="brush-meta">
                      Holder: {holder?.name ?? '—'} · Heir: {heir?.name ?? '—'} · {t.hexKeys.length} hex
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Center: Dynasty Banner & Interactive Family Tree */}
      <section className="tree-stage">
        <div className="dynasty-banner" style={{ borderColor: dynasty.borderColor }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <HeraldicCrest
              dynastyId={dynasty.id}
              color={dynasty.color}
              borderColor={dynasty.borderColor}
              size={44}
              title={`Dynasty ${dynasty.name}`}
            />
            <div>
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700, color: 'var(--gold-bright)' }}>
                Dynasty {dynasty.name}
              </div>
              <div style={{ fontStyle: 'italic', color: 'var(--text-muted)', fontSize: 12 }}>
                “{dynasty.motto}” · Founded {dynasty.foundedYear} by {dynasty.founderName}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="banner-stat">
              <span>Gold</span>
              <strong style={{ color: '#f5cb54' }}>{dynasty.treasury.gold}</strong>
            </div>
            <div className="banner-stat">
              <span>Food</span>
              <strong style={{ color: '#7dd86d' }}>{dynasty.treasury.food}</strong>
            </div>
            <div className="banner-stat">
              <span>Levies</span>
              <strong style={{ color: '#e08989' }}>{dynasty.treasury.levies}</strong>
            </div>
            <div className="banner-stat">
              <span>Prestige</span>
              <strong>{dynasty.prestige}</strong>
            </div>
            <div className="banner-stat">
              <span>Renown</span>
              <strong>{dynasty.renown}</strong>
            </div>
            <div className="banner-stat">
              <span>Year</span>
              <strong>{map.settings.currentYear}</strong>
            </div>
            <select
              className="select"
              style={{ width: 128 }}
              value={dynasty.successionLaw}
              onChange={(e) => onChangeSuccessionLaw(dynasty.id, e.target.value as SuccessionLaw)}
              title="Succession Law applied when a ruler dies"
            >
              <option value="primogeniture">Primogeniture</option>
              <option value="partition">Partition</option>
            </select>
            <button
              className="btn gold"
              onClick={() => onFocusOwner(allDynastyHexes)}
              disabled={allDynastyHexes.length === 0}
            >
              View Realm ({allDynastyHexes.length} Hex)
            </button>
          </div>
        </div>

        <div className="legacy-row">
          <span className="section-label" style={{ margin: 0 }}>Government &amp; Legacies:</span>
          <span
            className="trait-chip"
            style={{
              borderColor: DEFAULT_RULESET.governments[dynasty.governmentTag].color,
              color: '#f2e8c9',
            }}
            title={DEFAULT_RULESET.governments[dynasty.governmentTag].summary}
          >
            {DEFAULT_RULESET.governments[dynasty.governmentTag].label}
          </span>
          {dynastyModStatus.active.map((m, idx) => (
            <span
              key={`act_${idx}_${m.label}`}
              className="legacy-chip"
              style={{ borderColor: '#68d391', color: '#c4f5d6' }}
              title={m.requirement ? `Active (${m.requirement})` : 'Always active'}
            >
              ✓ {m.label} ({m.effectText})
            </span>
          ))}
          {dynastyModStatus.unmet.map((m, idx) => (
            <span
              key={`unm_${idx}_${m.label}`}
              className="trait-chip"
              style={{ borderColor: 'rgba(152,164,179,0.45)', color: 'var(--text-dim)' }}
              title={m.requirement ?? 'Requirement not met'}
            >
              ○ {m.label} ({m.requirement ?? 'Unmet'})
            </span>
          ))}
          {dynasty.threat > 0 && (
            <span
              className="trait-chip"
              style={{ marginLeft: 'auto', borderColor: dynasty.threat >= 35 ? '#ff7d6b' : '#d9b153', color: dynasty.threat >= 35 ? '#ff968b' : '#f2cf72' }}
            >
              Expansion Threat: {dynasty.threat}/100
            </span>
          )}
          {dynastyFactions.length > 0 && (
            <span className="trait-chip" style={{ borderColor: '#e08989', color: '#ffd6d1' }}>
              Faction Discontent: {dynastyFactions[0].discontent}% ({dynastyFactions[0].type.replace('_', ' ')})
            </span>
          )}
          {dynastyArcs.map((arc) => (
            <span
              key={arc.id}
              className="trait-chip"
              style={{ borderColor: '#73c6f0', color: '#d0efff' }}
            >
              Arc: {arc.templateId.replace(/_/g, ' ')} (Beat {arc.step + 1})
            </span>
          ))}
        </div>

        <div className="tree-container">
          <FamilyTreeView
            dynasty={dynasty}
            houses={map.houses}
            characters={map.characters}
            titles={map.titles}
            selectedCharId={selectedChar?.id ?? null}
            onSelectChar={onSelectChar}
          />
        </div>
      </section>

      {/* Right Dock: Character Sheet */}
      <aside className="dock dock-right">
        <div className="dock-header">
          <span>Character Sheet</span>
          {selectedChar && (
            <button
              className="btn btn-sm"
              onClick={() => onToggleAlive(selectedChar.id)}
              title="Toggle living/deceased to test succession"
            >
              {selectedChar.alive ? 'Mark Dead' : 'Revive'}
            </button>
          )}
        </div>

        {!selectedChar || !effStats || !effects ? (
          <div className="empty-state">Select a character from the family tree.</div>
        ) : (
          <>
            <div className="dock-section">
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <HeraldicCrest
                  dynastyId={charHouse?.dynastyId ?? dynasty.id}
                  color={charHouse?.color ?? dynasty.color}
                  borderColor={selectedChar.alive ? dynasty.borderColor : '#66707c'}
                  size={44}
                  title={charHouse?.name ?? dynasty.name}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: 15, fontWeight: 700, color: 'var(--gold-bright)' }}>
                    {selectedChar.name}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {selectedChar.alive ? `Age ${selectedChar.age}` : `Died ${selectedChar.deathYear} (Age ${selectedChar.age})`} ·{' '}
                    <span style={{ textTransform: 'capitalize' }}>{selectedChar.gender}</span>
                  </div>
                  <div style={{ fontSize: 11, color: selectedChar.alive ? 'var(--success)' : 'var(--danger)' }}>
                    {selectedChar.alive ? 'Alive' : 'Deceased'} · {charHouse?.name ?? dynasty.name}
                  </div>
                </div>
              </div>

              {charAllies.length > 0 && (
                <div className="chip-wrap" style={{ marginTop: 9 }}>
                  {charAllies.map((ally) => (
                    <span
                      key={ally.id}
                      className="alliance-badge"
                      style={{ borderColor: ally.borderColor, color: ally.borderColor }}
                      title={`Military alliance with Dynasty ${ally.name}`}
                    >
                      Allied: {ally.name}
                    </span>
                  ))}
                </div>
              )}

              <div className="char-actions-row">
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setShowAddChild((v) => !v);
                    setShowAddSpouse(false);
                  }}
                >
                  + Child
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setShowAddSpouse((v) => !v);
                    setShowAddChild(false);
                  }}
                >
                  + Spouse
                </button>
                <button
                  className="btn btn-sm gold"
                  onClick={() => onFocusOwner(selectedChar.heldHexKeys)}
                  disabled={selectedChar.heldHexKeys.length === 0}
                >
                  Focus Land
                </button>
                {selectedChar.alive &&
                  selectedChar.age >= 16 &&
                  charHouse &&
                  !(charHouse.headId === selectedChar.id && !charHouse.isCadetBranch) && (
                    <button
                      className="btn btn-sm"
                      style={{ borderColor: '#d99ec2', color: '#f3d1e6' }}
                      onClick={() =>
                        onFoundCadetBranch(
                          selectedChar.id,
                          `${dynasty.name}-${selectedChar.name.split(' ')[0]}`,
                          `Branch of ${selectedChar.name}`,
                        )
                      }
                      title="Split into a new Cadet House branch"
                    >
                      Cadet House
                    </button>
                  )}
              </div>

              {(showAddChild || showAddSpouse) && (
                <div className="mini-form">
                  <div className="field-label">{showAddChild ? 'Add Child' : 'Add Spouse'}</div>
                  <input
                    className="input"
                    placeholder="Full name"
                    value={newPersonName}
                    onChange={(e) => setNewPersonName(e.target.value)}
                  />
                  <div className="grid-2" style={{ marginTop: 6 }}>
                    <select
                      className="select"
                      value={newPersonGender}
                      onChange={(e) => setNewPersonGender(e.target.value as Gender)}
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                    <button
                      className="btn gold"
                      style={{ justifyContent: 'center' }}
                      onClick={showAddChild ? handleSubmitChild : handleSubmitSpouse}
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* CK3 Attributes & Derived Effects */}
            <div className="dock-section">
              <div className="section-label">CK3 Attributes &amp; Impact</div>
              <div className="stat-rows">
                {[
                  { label: 'Martial', val: effStats.martial, color: '#e07a5f', fx: `Levies ${effects.levyModifierPct >= 0 ? '+' : ''}${effects.levyModifierPct}%` },
                  { label: 'Stewardship', val: effStats.stewardship, color: '#f2c94c', fx: `Gold ${effects.goldIncomePct >= 0 ? '+' : ''}${effects.goldIncomePct}% · Domain ${effects.domainLimit}` },
                  { label: 'Intrigue', val: effStats.intrigue, color: '#b48ef2', fx: `Plot ${effects.plotPowerPct}% · Def ${effects.schemeDefensePct}%` },
                  { label: 'Diplomacy', val: effStats.diplomacy, color: '#68d391', fx: `Opinion ${effects.vassalOpinion >= 0 ? '+' : ''}${effects.vassalOpinion} · Alliances ${effects.maxAlliances}` },
                  { label: 'Learning', val: effStats.learning, color: '#7dd3fc', fx: `Dev Growth ${effects.devGrowthPct >= 0 ? '+' : ''}${effects.devGrowthPct}%` },
                ].map((s) => (
                  <div key={s.label} className="stat-row">
                    <div className="stat-badge" style={{ borderColor: s.color, color: s.color }}>
                      {s.val}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 12 }}>{s.label}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{s.fx}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Traits */}
            <div className="dock-section">
              <div className="section-label">
                <span>Traits ({selectedChar.traitIds.length})</span>
                <button className="btn btn-sm" onClick={() => setShowTraitPicker((v) => !v)}>
                  {showTraitPicker ? 'Done' : 'Edit'}
                </button>
              </div>
              <div className="chip-wrap">
                {selectedChar.traitIds.map((tid) => {
                  const tr = TRAIT_MAP[tid];
                  if (!tr) return null;
                  return (
                    <span
                      key={tid}
                      className="trait-chip"
                      style={{ borderColor: tr.color, color: tr.color }}
                      title={tr.summary}
                    >
                      {tr.name}
                    </span>
                  );
                })}
                {selectedChar.traitIds.length === 0 && (
                  <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>No traits assigned.</span>
                )}
              </div>
              {showTraitPicker && (
                <div className="chip-wrap" style={{ marginTop: 8 }}>
                  {TRAIT_LIST.map((tr) => {
                    const active = selectedChar.traitIds.includes(tr.id);
                    return (
                      <button
                        key={tr.id}
                        className={`btn btn-sm ${active ? 'active' : ''}`}
                        style={{ borderColor: active ? tr.color : undefined }}
                        onClick={() => onToggleTrait(selectedChar.id, tr.id)}
                        title={tr.summary}
                      >
                        {tr.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Family Graph Links */}
            <div className="dock-section">
              <div className="section-label">Family Graph</div>
              {[
                { label: 'Father', ids: selectedChar.fatherId ? [selectedChar.fatherId] : [] },
                { label: 'Mother', ids: selectedChar.motherId ? [selectedChar.motherId] : [] },
                { label: 'Spouses', ids: selectedChar.spouseIds },
                { label: 'Children', ids: selectedChar.childIds },
              ].map((rel) => (
                <div key={rel.label} className="field">
                  <div className="field-label">{rel.label}</div>
                  {rel.ids.length === 0 ? (
                    <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>—</div>
                  ) : (
                    <div className="chip-wrap">
                      {rel.ids.map((rid) => {
                        const target = map.characters[rid];
                        if (!target) return null;
                        return (
                          <button
                            key={rid}
                            className="btn btn-sm"
                            onClick={() => {
                              onSelectDynasty(target.dynastyId);
                              onSelectChar(target.id);
                            }}
                          >
                            {target.name} {!target.alive ? '†' : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Political Memory */}
            <div className="dock-section">
              <div className="section-label">
                <span>Political Memory ({charMemories.length})</span>
              </div>
              {charMemories.length === 0 ? (
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                  No notable favors, snubs, or betrayals recorded yet.
                </div>
              ) : (
                <div className="brush-list">
                  {charMemories.map((mem) => (
                    <div key={mem.id} className="house-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                        <strong
                          style={{
                            textTransform: 'uppercase',
                            color:
                              mem.kind === 'betrayal' || mem.kind === 'war_loss'
                                ? '#ff968b'
                                : mem.kind === 'marriage' || mem.kind === 'favor'
                                  ? '#68d391'
                                  : '#f2cf72',
                          }}
                        >
                          {mem.kind.replace('_', ' ')}
                        </strong>
                        <span style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
                          {mem.year}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {mem.reason}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Owned Land & Titles */}
            <div className="dock-section">
              <div className="section-label">
                <span>Owned Land &amp; Titles</span>
                <span className="field-value">{selectedChar.heldHexKeys.length} hex</span>
              </div>
              {primaryTitle && (
                <div style={{ marginBottom: 8, fontSize: 11.5 }}>
                  Primary:{' '}
                  <strong style={{ color: TIER_COLORS[primaryTitle.tier] }}>
                    {primaryTitle.name} ({TIER_LABELS[primaryTitle.tier]})
                  </strong>
                </div>
              )}
              {heldTitles.length > 0 && (
                <div className="brush-list" style={{ marginBottom: 8 }}>
                  {heldTitles.map((t) => (
                    <div key={t.id} className="house-card">
                      <div style={{ fontWeight: 600, fontSize: 11.5, color: TIER_COLORS[t.tier] }}>
                        {t.name} · {TIER_LABELS[t.tier]}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                        Heir: {t.heirId ? map.characters[t.heirId]?.name ?? '—' : '—'} · {t.hexKeys.length} hexes
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="chip-wrap">
                {selectedChar.heldHexKeys.slice(0, 18).map((hk) => (
                  <button
                    key={hk}
                    className="btn btn-sm"
                    style={{ fontFamily: 'var(--font-mono)' }}
                    onClick={() => onFocusHex(hk)}
                  >
                    ({hk})
                  </button>
                ))}
                {selectedChar.heldHexKeys.length > 18 && (
                  <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                    +{selectedChar.heldHexKeys.length - 18} more
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
