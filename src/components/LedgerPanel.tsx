import { useMemo } from 'react';
import { TERRAIN_MAP } from '../game/catalog';
import { getAlliesForDynasty } from '../game/diplomacy';
import { HeraldicCrest } from './HeraldicCrest';
import type { HexMapData } from '../game/types';

interface LedgerPanelProps {
  map: HexMapData;
  onSelectDynasty: (id: string) => void;
}

function getRenownMilestone(renown: number): { label: string; color: string; next: number } {
  if (renown >= 1800) return { label: 'Legendary', color: '#f5d061', next: 1800 };
  if (renown >= 1200) return { label: 'Glorious', color: '#c8a2f2', next: 1800 };
  if (renown >= 750) return { label: 'Famous', color: '#73c6f0', next: 1200 };
  if (renown >= 400) return { label: 'Notable', color: '#68d391', next: 750 };
  return { label: 'Obscure', color: '#98a4b3', next: 400 };
}

export function LedgerPanel({ map, onSelectDynasty }: LedgerPanelProps) {
  const totalLand = useMemo(
    () => Object.values(map.tiles).filter((t) => !TERRAIN_MAP[t.terrain].isWater).length || 1,
    [map.tiles],
  );

  const standings = useMemo(() => {
    return Object.values(map.dynasties)
      .map((d) => {
        const ownerIds = new Set(map.owners.filter((o) => o.dynastyId === d.id).map((o) => o.id));
        const landCount = Object.values(map.tiles).filter(
          (t) => t.ownerId && ownerIds.has(t.ownerId),
        ).length;
        const livingMembers = Object.values(map.characters).filter(
          (c) => c.dynastyId === d.id && c.alive,
        ).length;
        const sharePct = Math.round((landCount / totalLand) * 100);
        const allies = getAlliesForDynasty(map, d.id).length;
        const milestone = getRenownMilestone(d.renown);
        return { dynasty: d, landCount, sharePct, livingMembers, allies, milestone };
      })
      .sort((a, b) => b.sharePct - a.sharePct || b.dynasty.renown - a.dynasty.renown);
  }, [map, totalLand]);

  const extinctHouses = useMemo(
    () =>
      Object.values(map.houses).filter(
        (h) => !Object.values(map.characters).some((c) => c.houseId === h.id && c.alive),
      ),
    [map.houses, map.characters],
  );

  const leader = standings[0];
  const victoryReached = leader && (leader.sharePct >= 50 || leader.dynasty.renown >= 1800);

  return (
    <div className="ledger-shell">
      <div className="dynasty-banner">
        <div>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 19, fontWeight: 700, color: 'var(--gold-bright)' }}>
            Realm Ledger &amp; Victory Tracker
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Year {map.settings.currentYear} · Total Land: {totalLand} hexes · Schema v{map.schemaVersion} · Victory at 50% Land Share or Legendary Renown (1800)
          </div>
        </div>
        {leader && (
          <div className="victory-chip">
            <HeraldicCrest
              dynastyId={leader.dynasty.id}
              color={leader.dynasty.color}
              borderColor={leader.dynasty.borderColor}
              size={28}
            />
            <div>
              <div style={{ fontSize: 10, textTransform: 'uppercase', color: 'var(--text-dim)' }}>
                {victoryReached ? 'Hegemony Achieved!' : 'Leading Dynasty'}
              </div>
              <div style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>
                {leader.dynasty.name} ({leader.sharePct}% land · {leader.milestone.label})
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="ledger-grid">
        {/* Standings Table */}
        <div className="diplo-card" style={{ gridColumn: '1 / -1' }}>
          <div className="section-label">Dynasty Standings &amp; Land Share</div>
          <div className="ledger-table">
            {standings.map(({ dynasty: d, landCount, sharePct, livingMembers, allies, milestone }) => (
              <div
                key={d.id}
                className="ledger-row"
                onClick={() => onSelectDynasty(d.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 165 }}>
                  <HeraldicCrest dynastyId={d.id} color={d.color} borderColor={d.borderColor} size={26} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 12.5 }}>Dynasty {d.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                      {d.governmentTag.toUpperCase()} · {livingMembers} living
                    </div>
                  </div>
                </div>
                <div style={{ flex: 1, minWidth: 150 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                    <span>{landCount} hexes ({sharePct}%)</span>
                    <span style={{ color: milestone.color, fontWeight: 700 }}>
                      {milestone.label} ({d.renown} Renown)
                    </span>
                  </div>
                  <div className="accept-bar">
                    <div
                      className="accept-fill"
                      style={{ width: `${Math.min(100, sharePct * 2)}%`, background: d.borderColor }}
                    />
                  </div>
                </div>
                <div className="ledger-stats">
                  <span style={{ color: '#f5cb54' }}>G {d.treasury.gold}</span>
                  <span style={{ color: '#e08989' }}>L {d.treasury.levies}</span>
                  <span style={{ color: '#68d391' }}>A {allies}</span>
                  <span style={{ color: d.threat >= 35 ? '#ff7d6b' : 'var(--text-dim)' }}>
                    Threat {d.threat}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Defensive Coalitions */}
        <div className="diplo-card">
          <div className="section-label">Defensive Coalitions ({map.defensivePacts.length})</div>
          {map.defensivePacts.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
              No active coalitions. Aggressive expansion (Threat ≥ 35) unites neighbors.
            </div>
          ) : (
            <div className="brush-list">
              {map.defensivePacts.map((p) => (
                <div key={p.id} className="house-card" style={{ borderColor: '#e0584e' }}>
                  <div style={{ fontWeight: 700, color: '#ff968b', fontSize: 12 }}>
                    Pact vs {map.dynasties[p.targetDynastyId]?.name ?? p.targetDynastyId}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    Members: {p.memberDynastyIds.map((id) => map.dynasties[id]?.name ?? id).join(', ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Persistent Grudges */}
        <div className="diplo-card">
          <div className="section-label">Blood Grudges ({map.grudges.length})</div>
          {map.grudges.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
              No blood grudges recorded. Exposed assassination plots leave lasting enmity.
            </div>
          ) : (
            <div className="brush-list">
              {map.grudges.slice(0, 8).map((g) => (
                <div key={g.id} className="house-card" style={{ borderColor: 'rgba(180,142,242,0.45)' }}>
                  <div style={{ fontWeight: 700, fontSize: 11.5, color: '#e5d4ff' }}>
                    {map.dynasties[g.victimDynastyId]?.name ?? 'House'} vs{' '}
                    {map.dynasties[g.offenderDynastyId]?.name ?? 'Rival'} ({g.opinionPenalty} Opinion)
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                    {g.reason} ({g.createdYear})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Factions */}
        <div className="diplo-card">
          <div className="section-label">Active Factions ({map.factions.length})</div>
          {map.factions.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
              All realms are internally stable.
            </div>
          ) : (
            <div className="brush-list">
              {map.factions.map((f) => (
                <div key={f.id} className="house-card">
                  <div style={{ fontWeight: 700, fontSize: 11.5, color: 'var(--gold-bright)' }}>
                    {map.dynasties[f.dynastyId]?.name}: {f.type.replace('_', ' ')}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    Leader: {map.characters[f.leaderCharId]?.name ?? '—'} · Discontent {f.discontent}% · Strength {f.strengthPct}%
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Extinct Houses */}
        <div className="diplo-card">
          <div className="section-label">Extinct Houses ({extinctHouses.length})</div>
          {extinctHouses.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
              Every noble house still has living heirs.
            </div>
          ) : (
            <div className="brush-list">
              {extinctHouses.map((h) => (
                <div key={h.id} className="house-card">
                  <div style={{ fontWeight: 700, fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {h.name} †
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>“{h.motto}”</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
