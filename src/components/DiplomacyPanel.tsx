import { useMemo, useState } from 'react';
import {
  CLAIM_GOLD_COST,
  CLAIM_PRESTIGE_COST,
  computeMarriageAcceptance,
  computeSchemeChance,
  findRulerForDynasty,
  getAlliesForDynasty,
  getOpinion,
  isMarriageEligible,
  previewWarPower,
} from '../game/diplomacy';
import { TERRAIN_MAP } from '../game/catalog';
import { HeraldicCrest } from './HeraldicCrest';
import { RulerPortrait } from './RulerPortrait';
import { getPrimaryTitle } from '../game/dynastyData';
import type { HexKey, HexMapData, SchemeType } from '../game/types';

interface DiplomacyPanelProps {
  map: HexMapData;
  selectedDynastyId: string;
  onSelectDynasty: (id: string) => void;
  onArrangeMarriage: (charAId: string, charBId: string) => void;
  onFabricateClaim: (claimantDynastyId: string, hexKey: HexKey) => void;
  onDeclareWar: (claimId: string) => void;
  onStartScheme: (type: SchemeType, ownerDynastyId: string, targetCharId: string) => void;
  onCancelScheme: (schemeId: string) => void;
  onFocusHex: (key: HexKey) => void;
  onOpenCharacter: (charId: string) => void;
}

export function DiplomacyPanel({
  map,
  selectedDynastyId,
  onSelectDynasty,
  onArrangeMarriage,
  onFabricateClaim,
  onDeclareWar,
  onStartScheme,
  onCancelScheme,
  onFocusHex,
  onOpenCharacter,
}: DiplomacyPanelProps) {
  const dynasties = useMemo(() => Object.values(map.dynasties), [map.dynasties]);
  const activeDyn = map.dynasties[selectedDynastyId] ?? dynasties[0];
  const otherDynasties = useMemo(
    () => dynasties.filter((d) => d.id !== activeDyn?.id),
    [dynasties, activeDyn?.id],
  );

  const [targetDynId, setTargetDynId] = useState<string>(otherDynasties[0]?.id ?? '');
  const safeTargetId =
    targetDynId && targetDynId !== activeDyn?.id && map.dynasties[targetDynId]
      ? targetDynId
      : otherDynasties[0]?.id ?? '';

  const myCandidates = useMemo(() => {
    if (!activeDyn) return [];
    return Object.values(map.characters)
      .filter((c) => c.dynastyId === activeDyn.id && isMarriageEligible(map, c))
      .sort((a, b) => a.age - b.age);
  }, [map, activeDyn]);

  const theirCandidates = useMemo(() => {
    if (!safeTargetId) return [];
    return Object.values(map.characters)
      .filter((c) => c.dynastyId === safeTargetId && isMarriageEligible(map, c))
      .sort((a, b) => a.age - b.age);
  }, [map, safeTargetId]);

  const schemeTargets = useMemo(() => {
    if (!safeTargetId) return [];
    return Object.values(map.characters)
      .filter((c) => c.dynastyId === safeTargetId && c.alive)
      .sort((a, b) => Number(Boolean(b.primaryTitleId)) - Number(Boolean(a.primaryTitleId)));
  }, [map.characters, safeTargetId]);

  const [schemeTargetId, setSchemeTargetId] = useState<string>('');
  const effectiveSchemeTargetId =
    (schemeTargetId && schemeTargets.some((c) => c.id === schemeTargetId)
      ? schemeTargetId
      : schemeTargets[0]?.id) ?? '';
  const activeRuler = activeDyn ? findRulerForDynasty(map, activeDyn.id) : null;
  const schemeTargetChar = map.characters[effectiveSchemeTargetId] ?? null;
  const swayChance =
    activeRuler && schemeTargetChar
      ? computeSchemeChance(map, 'sway', activeRuler, schemeTargetChar)
      : 0;
  const killChance =
    activeRuler && schemeTargetChar
      ? computeSchemeChance(map, 'assassinate', activeRuler, schemeTargetChar)
      : 0;
  const mySchemes = useMemo(
    () => (activeDyn ? (map.schemes ?? []).filter((s) => s.ownerDynastyId === activeDyn.id) : []),
    [map.schemes, activeDyn],
  );

  const [charAId, setCharAId] = useState<string>('');
  const [charBId, setCharBId] = useState<string>('');

  const effectiveCharA =
    (charAId && myCandidates.some((c) => c.id === charAId) ? charAId : myCandidates[0]?.id) ?? '';
  const effectiveCharB =
    (charBId && theirCandidates.some((c) => c.id === charBId) ? charBId : theirCandidates[0]?.id) ?? '';

  const charA = map.characters[effectiveCharA];
  const charB = map.characters[effectiveCharB];
  const marriagePreview =
    activeDyn && safeTargetId && charA && charB
      ? computeMarriageAcceptance(map, activeDyn.id, safeTargetId, charA, charB)
      : null;

  const allies = useMemo(
    () => (activeDyn ? getAlliesForDynasty(map, activeDyn.id) : []),
    [map, activeDyn],
  );

  const myClaims = useMemo(
    () => (activeDyn ? map.claims.filter((c) => c.claimantDynastyId === activeDyn.id) : []),
    [map.claims, activeDyn],
  );

  const targetHexes = useMemo(() => {
    if (!safeTargetId) return [];
    const ownerIds = new Set(
      map.owners.filter((o) => o.dynastyId === safeTargetId).map((o) => o.id),
    );
    return Object.values(map.tiles)
      .filter((t) => t.ownerId && ownerIds.has(t.ownerId))
      .slice(0, 12);
  }, [map.owners, map.tiles, safeTargetId]);

  if (!activeDyn) {
    return <div className="empty-state">No dynasties available.</div>;
  }

  return (
    <div className="diplomacy-shell">
      {/* Left Dock: Active Dynasty & Alliances / Opinions */}
      <aside className="dock dock-left">
        <div className="dock-header">
          <span>Your Realm</span>
        </div>

        <div className="dock-section">
          <div className="section-label">Playing / Viewing As</div>
          <div className="brush-list">
            {dynasties.map((d) => (
              <button
                key={d.id}
                className={`brush-card ${d.id === activeDyn.id ? 'active' : ''}`}
                onClick={() => onSelectDynasty(d.id)}
              >
                <HeraldicCrest
                  dynastyId={d.id}
                  color={d.color}
                  borderColor={d.borderColor}
                  size={24}
                  title={d.name}
                />
                <div>
                  <div className="brush-title">Dynasty {d.name}</div>
                  <div className="brush-meta">
                    G {d.treasury.gold} · P {d.prestige} · Lev {d.treasury.levies}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="dock-section grow">
          <div className="section-label">
            <span>Alliances ({allies.length})</span>
          </div>
          {allies.length === 0 ? (
            <div className="note-empty">
              No active alliances yet. Arrange a royal marriage to forge a military pact.
            </div>
          ) : (
            <div className="brush-list">
              {allies.map((a) => (
                <div key={a.id} className="house-card" style={{ borderColor: a.borderColor }}>
                  <div className="row">
                    <HeraldicCrest
                      dynastyId={a.id}
                      color={a.color}
                      borderColor={a.borderColor}
                      size={20}
                      title={a.name}
                    />
                    <strong className="text-md">Allied: {a.name}</strong>
                  </div>
                  <div className="text-xs text-dim mt-1">
                    Contributes ~{Math.round(a.treasury.levies * 0.55)} allied levies
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* Center: Diplomatic Relations + Arrange Marriage */}
      <section className="diplo-center">
        <div className="dynasty-banner" style={{ borderColor: activeDyn.borderColor }}>
          <div className="row">
            {activeRuler ? (
              <RulerPortrait
                character={activeRuler}
                dynasty={activeDyn}
                house={map.houses[activeRuler.houseId] ?? null}
                primaryTitle={getPrimaryTitle(activeRuler, map.titles)}
                size="md"
                showCrestBadge
              />
            ) : (
              <HeraldicCrest
                dynastyId={activeDyn.id}
                color={activeDyn.color}
                borderColor={activeDyn.borderColor}
                size={36}
              />
            )}
            <div>
              <div className="panel-title">
                Diplomacy &amp; Border Wars — {activeDyn.name}
              </div>
              <div className="panel-subtitle">
                {activeRuler ? `Ruler: ${activeRuler.name} · ` : ''}Gold {activeDyn.treasury.gold} · Prestige {activeDyn.prestige} · Levies {activeDyn.treasury.levies} · Allies {allies.length}
              </div>
            </div>
          </div>
        </div>

        <div className="diplo-grid">
          {/* Opinion Matrix */}
          <div className="diplo-card">
            <div className="section-label">Foreign Dynasties &amp; Opinion</div>
            <div className="brush-list">
              {otherDynasties.map((d) => {
                const op = getOpinion(map, activeDyn.id, d.id);
                const isAlly = allies.some((a) => a.id === d.id);
                const fRuler = findRulerForDynasty(map, d.id);
                return (
                  <button
                    key={d.id}
                    className={`brush-card ${safeTargetId === d.id ? 'active' : ''}`}
                    onClick={() => setTargetDynId(d.id)}
                  >
                    {fRuler ? (
                      <RulerPortrait
                        character={fRuler}
                        dynasty={d}
                        house={map.houses[fRuler.houseId] ?? null}
                        primaryTitle={getPrimaryTitle(fRuler, map.titles)}
                        size="sm"
                        showCrestBadge
                      />
                    ) : (
                      <HeraldicCrest
                        dynastyId={d.id}
                        color={d.color}
                        borderColor={d.borderColor}
                        size={26}
                        title={d.name}
                      />
                    )}
                    <div className="flex-1">
                      <div className="brush-title row--between">
                        <span>Dynasty {d.name}</span>
                        <span
                          className={`text-mono ${
                            op >= 20 ? 'text-success' : op < 0 ? 'text-danger' : 'text-gold'
                          }`}
                        >
                          {op >= 0 ? '+' : ''}
                          {op}
                        </span>
                      </div>
                      <div className="brush-meta">
                        {isAlly ? 'ALLIED · ' : ''}Prestige {d.prestige} · Levies {d.treasury.levies}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Arrange Marriage */}
          <div className="diplo-card">
            <div className="section-label">Arrange Marriage &amp; Forge Alliance</div>
            {safeTargetId && map.dynasties[safeTargetId] ? (
              <>
                <div className="field">
                  <div className="field-label">
                    <span>From {activeDyn.name}</span>
                    <span>{myCandidates.length} eligible</span>
                  </div>
                  <select
                    className="select"
                    value={effectiveCharA}
                    disabled={myCandidates.length === 0}
                    onChange={(e) => setCharAId(e.target.value)}
                  >
                    {myCandidates.length === 0 ? (
                      <option value="">No unmarried adults (16+)</option>
                    ) : (
                      myCandidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Age {c.age})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="field">
                  <div className="field-label">
                    <span>From {map.dynasties[safeTargetId].name}</span>
                    <span>{theirCandidates.length} eligible</span>
                  </div>
                  <select
                    className="select"
                    value={effectiveCharB}
                    disabled={theirCandidates.length === 0}
                    onChange={(e) => setCharBId(e.target.value)}
                  >
                    {theirCandidates.length === 0 ? (
                      <option value="">No unmarried adults (16+)</option>
                    ) : (
                      theirCandidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Age {c.age})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {marriagePreview && (
                  <div className="house-card mt-2">
                    <div className="row--between mb-2">
                      <div className="row row--tight">
                        {charA && (
                          <RulerPortrait
                            character={charA}
                            dynasty={activeDyn}
                            house={map.houses[charA.houseId] ?? null}
                            primaryTitle={getPrimaryTitle(charA, map.titles)}
                            size="sm"
                          />
                        )}
                        <span className="text-xs text-gold text-bold">&amp;</span>
                        {charB && (
                          <RulerPortrait
                            character={charB}
                            dynasty={map.dynasties[safeTargetId]}
                            house={map.houses[charB.houseId] ?? null}
                            primaryTitle={getPrimaryTitle(charB, map.titles)}
                            size="sm"
                          />
                        )}
                      </div>
                      <strong
                        className={`text-mono text-md ${marriagePreview.accepted ? 'text-success' : 'text-danger'}`}
                      >
                        {marriagePreview.score}% {marriagePreview.accepted ? '(Will Accept)' : '(Too Low)'}
                      </strong>
                    </div>
                    <div className="accept-bar">
                      <div
                        className="accept-fill"
                        style={{
                          width: `${marriagePreview.score}%`,
                          background: marriagePreview.accepted ? '#68d391' : '#e06558',
                        }}
                      />
                    </div>
                    <div className="text-xs text-dim mt-1">
                      {marriagePreview.reasons.join(' · ')}
                    </div>
                  </div>
                )}

                <div className="row mt-2">
                  <button
                    className="btn gold btn--center"
                    disabled={!effectiveCharA || !effectiveCharB}
                    onClick={() => onArrangeMarriage(effectiveCharA, effectiveCharB)}
                  >
                    Propose Marriage
                  </button>
                  {charA && (
                    <button className="btn" onClick={() => onOpenCharacter(charA.id)}>
                      Inspect
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="empty-state">Select a target dynasty.</div>
            )}
          </div>

          {/* Intrigue & Schemes Panel */}
          <div className="diplo-card panel-span-full">
            <div className="section-label">
              <span>Intrigue &amp; Schemes (Progresses Each Year Tick)</span>
              <span>Active: {mySchemes.length}</span>
            </div>
            <div className="grid-2" style={{ gap: 12 }}>
              <div>
                <div className="field">
                  <div className="field-label">Target in {map.dynasties[safeTargetId]?.name ?? 'Foreign Court'}</div>
                  <div className="row">
                    {schemeTargetChar && (
                      <RulerPortrait
                        character={schemeTargetChar}
                        dynasty={map.dynasties[schemeTargetChar.dynastyId]}
                        house={map.houses[schemeTargetChar.houseId] ?? null}
                        primaryTitle={getPrimaryTitle(schemeTargetChar, map.titles)}
                        size="sm"
                      />
                    )}
                    <select
                      className="select flex-1"
                      value={effectiveSchemeTargetId}
                      disabled={schemeTargets.length === 0}
                      onChange={(e) => setSchemeTargetId(e.target.value)}
                    >
                      {schemeTargets.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Age {c.age} · Int {c.attributes.intrigue} · Dip {c.attributes.diplomacy})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="row mt-2">
                  <button
                    className="btn btn--sway btn--center"
                    disabled={!effectiveSchemeTargetId}
                    onClick={() => onStartScheme('sway', activeDyn.id, effectiveSchemeTargetId)}
                  >
                    Start Sway ({swayChance}%)
                  </button>
                  <button
                    className="btn btn--intrigue btn--center"
                    disabled={!effectiveSchemeTargetId}
                    onClick={() => onStartScheme('assassinate', activeDyn.id, effectiveSchemeTargetId)}
                  >
                    Assassinate ({killChance}%)
                  </button>
                </div>
              </div>
              <div className="brush-list">
                {mySchemes.length === 0 ? (
                  <div className="note-empty mt-1">
                    No active schemes. Sway boosts opinion; Assassinate pits Intrigue vs target Intrigue.
                  </div>
                ) : (
                  mySchemes.map((sch) => {
                    const target = map.characters[sch.targetCharId];
                    return (
                      <div key={sch.id} className="house-card">
                        <div className="row--between">
                          <strong
                            className={`text-sm ${sch.type === 'sway' ? 'text-success' : 'text-royal'}`}
                          >
                            {sch.type === 'sway' ? 'Sway' : 'Assassinate'}: {target?.name ?? '—'}
                          </strong>
                          <button className="btn btn-sm" onClick={() => onCancelScheme(sch.id)}>
                            Cancel
                          </button>
                        </div>
                        <div className="accept-bar">
                          <div
                            className="accept-fill"
                            style={{
                              width: `${sch.progress}%`,
                              background: sch.type === 'sway' ? '#68d391' : '#b48ef2',
                            }}
                          />
                        </div>
                        <div className="text-xs text-dim mt-1">
                          Progress {sch.progress}% · Odds {sch.successChance}% · Started {sch.startedYear}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Fabricate Claim */}
          <div className="diplo-card panel-span-full">
            <div className="section-label">
              <span>Fabricate Claim on {map.dynasties[safeTargetId]?.name ?? 'Rival'} Hexes</span>
              <span>
                Cost: {CLAIM_GOLD_COST} Gold · {CLAIM_PRESTIGE_COST} Prestige
              </span>
            </div>
            <div className="claim-hex-grid">
              {targetHexes.map((t) => {
                const alreadyClaimed = map.claims.some(
                  (c) => c.hexKey === t.key && c.claimantDynastyId === activeDyn.id,
                );
                return (
                  <div key={t.key} className="house-card stack-xs">
                    <div className="text-bold text-sm">
                      {t.name || TERRAIN_MAP[t.terrain].label} ({t.q},{t.r})
                    </div>
                    <div className="text-xs text-dim">
                      {TERRAIN_MAP[t.terrain].label} · {t.structure !== 'none' ? t.structure : 'open land'}
                    </div>
                    <div className="row row--tight mt-1">
                      <button
                        className="btn btn-sm gold btn--center"
                        disabled={alreadyClaimed}
                        onClick={() => onFabricateClaim(activeDyn.id, t.key)}
                      >
                        {alreadyClaimed ? 'Claimed' : 'Claim'}
                      </button>
                      <button className="btn btn-sm" onClick={() => onFocusHex(t.key)}>
                        Map
                      </button>
                    </div>
                  </div>
                );
              })}
              {targetHexes.length === 0 && (
                <div className="note-empty">
                  Selected dynasty currently holds no painted hexes.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Right Dock: Active Claims & Declare War */}
      <aside className="dock dock-right">
        <div className="dock-header">
          <span>Active Claims ({myClaims.length})</span>
        </div>
        <div className="dock-section grow">
          {myClaims.length === 0 ? (
            <div className="empty-state">
              Fabricate a claim on a rival's hex (from here or the Map Tile Inspector) to declare a border war.
            </div>
          ) : (
            <div className="brush-list">
              {myClaims.map((clm) => {
                const targetDyn = map.dynasties[clm.targetDynastyId];
                const war = previewWarPower(map, activeDyn.id, clm.targetDynastyId);
                return (
                  <div key={clm.id} className="house-card card-danger">
                    <div className="text-bold text-md text-gold">
                      Claim on Hex ({clm.hexKey})
                    </div>
                    <div className="text-xs text-muted mt-1">
                      Target: Dynasty {targetDyn?.name ?? '—'}
                    </div>
                    <div className="war-vs">
                      <div>
                        <div className="text-success text-bold text-mono">
                          {war.attackerTotalPower}
                        </div>
                        <div className="text-xs text-dim">
                          You {war.attackerAllies.length > 0 ? `+ ${war.attackerAllies.length} ally` : ''}
                        </div>
                      </div>
                      <span className="text-dim text-xs">VS</span>
                      <div className="text-right">
                        <div className="text-danger text-bold text-mono">
                          {war.defenderTotalPower}
                        </div>
                        <div className="text-xs text-dim">
                          Defender {war.defenderAllies.length > 0 ? `+ ${war.defenderAllies.length} ally` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="row row--tight mt-2">
                      <button
                        className="btn btn-sm btn--war btn--center"
                        onClick={() => onDeclareWar(clm.id)}
                      >
                        Declare War
                      </button>
                      <button className="btn btn-sm" onClick={() => onFocusHex(clm.hexKey)}>
                        View Hex
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
