import { useMemo, useState } from 'react';
import {
  CLAIM_GOLD_COST,
  CLAIM_PRESTIGE_COST,
  computeMarriageAcceptance,
  getAlliesForDynasty,
  getOpinion,
  previewWarPower,
} from '../game/diplomacy';
import { TERRAIN_MAP } from '../game/catalog';
import type { HexKey, HexMapData } from '../game/types';

interface DiplomacyPanelProps {
  map: HexMapData;
  selectedDynastyId: string;
  onSelectDynasty: (id: string) => void;
  onArrangeMarriage: (charAId: string, charBId: string) => void;
  onFabricateClaim: (claimantDynastyId: string, hexKey: HexKey) => void;
  onDeclareWar: (claimId: string) => void;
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
      .filter((c) => c.dynastyId === activeDyn.id && c.alive && c.age >= 16)
      .sort((a, b) => a.spouseIds.length - b.spouseIds.length || a.age - b.age);
  }, [map.characters, activeDyn]);

  const theirCandidates = useMemo(() => {
    if (!safeTargetId) return [];
    return Object.values(map.characters)
      .filter((c) => c.dynastyId === safeTargetId && c.alive && c.age >= 16)
      .sort((a, b) => a.spouseIds.length - b.spouseIds.length || a.age - b.age);
  }, [map.characters, safeTargetId]);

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
                <span className="swatch" style={{ background: d.color, borderColor: d.borderColor }} />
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

        <div className="dock-section" style={{ flex: 1 }}>
          <div className="section-label">
            <span>Alliances ({allies.length})</span>
          </div>
          {allies.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.45 }}>
              No active alliances yet. Arrange a royal marriage to forge a military pact.
            </div>
          ) : (
            <div className="brush-list">
              {allies.map((a) => (
                <div key={a.id} className="house-card" style={{ borderColor: a.borderColor }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span className="swatch" style={{ background: a.color, borderColor: a.borderColor }} />
                    <strong style={{ fontSize: 12 }}>Allied: {a.name}</strong>
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 3 }}>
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
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700, color: 'var(--gold-bright)' }}>
              Diplomacy &amp; Border Wars — {activeDyn.name}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Gold {activeDyn.treasury.gold} · Prestige {activeDyn.prestige} · Levies {activeDyn.treasury.levies} · Allies {allies.length}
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
                return (
                  <button
                    key={d.id}
                    className={`brush-card ${safeTargetId === d.id ? 'active' : ''}`}
                    onClick={() => setTargetDynId(d.id)}
                  >
                    <span className="swatch" style={{ background: d.color, borderColor: d.borderColor }} />
                    <div style={{ flex: 1 }}>
                      <div className="brush-title" style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Dynasty {d.name}</span>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            color: op >= 20 ? 'var(--success)' : op < 0 ? 'var(--danger)' : 'var(--gold-bright)',
                          }}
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
                  <div className="field-label">From {activeDyn.name}</div>
                  <select
                    className="select"
                    value={effectiveCharA}
                    onChange={(e) => setCharAId(e.target.value)}
                  >
                    {myCandidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Age {c.age}{c.spouseIds.length ? ', Married' : ''})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <div className="field-label">From {map.dynasties[safeTargetId].name}</div>
                  <select
                    className="select"
                    value={effectiveCharB}
                    onChange={(e) => setCharBId(e.target.value)}
                  >
                    {theirCandidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Age {c.age}{c.spouseIds.length ? ', Married' : ''})
                      </option>
                    ))}
                  </select>
                </div>

                {marriagePreview && (
                  <div className="house-card" style={{ marginTop: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span>Acceptance Chance</span>
                      <strong
                        style={{
                          fontFamily: 'var(--font-mono)',
                          color: marriagePreview.accepted ? 'var(--success)' : 'var(--danger)',
                        }}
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
                    <div style={{ fontSize: 10.5, color: 'var(--text-dim)', marginTop: 6 }}>
                      {marriagePreview.reasons.join(' · ')}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                  <button
                    className="btn gold"
                    style={{ flex: 1, justifyContent: 'center' }}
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

          {/* Fabricate Claim */}
          <div className="diplo-card" style={{ gridColumn: '1 / -1' }}>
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
                  <div key={t.key} className="house-card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontWeight: 700, fontSize: 11.5 }}>
                      {t.name || TERRAIN_MAP[t.terrain].label} ({t.q},{t.r})
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                      {TERRAIN_MAP[t.terrain].label} · {t.structure !== 'none' ? t.structure : 'open land'}
                    </div>
                    <div style={{ display: 'flex', gap: 4, marginTop: 2 }}>
                      <button
                        className="btn btn-sm gold"
                        style={{ flex: 1, justifyContent: 'center' }}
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
                <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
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
        <div className="dock-section" style={{ flex: 1 }}>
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
                  <div key={clm.id} className="house-card" style={{ borderColor: 'rgba(224,101,88,0.45)' }}>
                    <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--gold-bright)' }}>
                      Claim on Hex ({clm.hexKey})
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      Target: Dynasty {targetDyn?.name ?? '—'}
                    </div>
                    <div className="war-vs">
                      <div>
                        <div style={{ color: 'var(--success)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                          {war.attackerTotalPower}
                        </div>
                        <div style={{ fontSize: 9.5, color: 'var(--text-dim)' }}>
                          You {war.attackerAllies.length > 0 ? `+ ${war.attackerAllies.length} ally` : ''}
                        </div>
                      </div>
                      <span style={{ color: 'var(--text-dim)', fontSize: 10 }}>VS</span>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ color: 'var(--danger)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                          {war.defenderTotalPower}
                        </div>
                        <div style={{ fontSize: 9.5, color: 'var(--text-dim)' }}>
                          Defender {war.defenderAllies.length > 0 ? `+ ${war.defenderAllies.length} ally` : ''}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                      <button
                        className="btn btn-sm"
                        style={{
                          flex: 1,
                          justifyContent: 'center',
                          background: 'rgba(196, 69, 54, 0.28)',
                          borderColor: '#e06558',
                          color: '#ffd6d1',
                        }}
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
