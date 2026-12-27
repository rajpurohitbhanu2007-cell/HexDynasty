import { useMemo } from 'react';
import { TERRAIN_MAP } from '../game/catalog';
import { findRulerForDynasty, getAlliesForDynasty } from '../game/diplomacy';
import { getPrimaryTitle } from '../game/dynastyData';
import { HeraldicCrest } from './HeraldicCrest';
import { RulerPortrait } from './RulerPortrait';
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
        const ruler = findRulerForDynasty(map, d.id);
        return { dynasty: d, ruler, landCount, sharePct, livingMembers, allies, milestone };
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
          <div className="panel-title panel-title--lg">
            Realm Ledger &amp; Victory Tracker
          </div>
          <div className="panel-subtitle">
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
              <div className="text-xs text-upper text-dim">
                {victoryReached ? 'Hegemony Achieved!' : 'Leading Dynasty'}
              </div>
              <div className="text-bold text-gold">
                {leader.dynasty.name} ({leader.sharePct}% land · {leader.milestone.label})
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="ledger-grid">
        {/* Standings Table */}
        <div className="diplo-card panel-span-full">
          <div className="section-label">Dynasty Standings &amp; Land Share</div>
          <div className="ledger-table">
            {standings.map(({ dynasty: d, ruler, landCount, sharePct, livingMembers, allies, milestone }) => (
              <div
                key={d.id}
                className="ledger-row"
                onClick={() => onSelectDynasty(d.id)}
              >
                <div className="row" style={{ minWidth: 196 }}>
                  {ruler ? (
                    <RulerPortrait
                      character={ruler}
                      dynasty={d}
                      house={map.houses[ruler.houseId] ?? null}
                      primaryTitle={getPrimaryTitle(ruler, map.titles)}
                      size="sm"
                      showCrestBadge
                    />
                  ) : (
                    <HeraldicCrest dynastyId={d.id} color={d.color} borderColor={d.borderColor} size={26} />
                  )}
                  <div>
                    <div className="text-bold" style={{ fontSize: 12.5 }}>Dynasty {d.name}</div>
                    <div className="text-xs text-dim">
                      {ruler ? `${ruler.name} · ` : ''}{d.governmentTag.toUpperCase()} · {livingMembers} living
                    </div>
                  </div>
                </div>
                <div className="flex-1" style={{ minWidth: 150 }}>
                  <div className="row--between text-sm">
                    <span>{landCount} hexes ({sharePct}%)</span>
                    <span className="text-bold" style={{ color: milestone.color }}>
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
                  <span className="stat-gold">G {d.treasury.gold}</span>
                  <span className="stat-levy">L {d.treasury.levies}</span>
                  <span className="text-success">A {allies}</span>
                  <span className={d.threat >= 35 ? 'text-danger' : 'text-dim'}>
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
            <div className="note-empty">
              No active coalitions. Aggressive expansion (Threat ≥ 35) unites neighbors.
            </div>
          ) : (
            <div className="brush-list">
              {map.defensivePacts.map((p) => (
                <div key={p.id} className="house-card card-danger">
                  <div className="text-bold text-danger text-md">
                    Pact vs {map.dynasties[p.targetDynastyId]?.name ?? p.targetDynastyId}
                  </div>
                  <div className="text-sm text-muted">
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
            <div className="note-empty">
              No blood grudges recorded. Exposed assassination plots leave lasting enmity.
            </div>
          ) : (
            <div className="brush-list">
              {map.grudges.slice(0, 8).map((g) => (
                <div key={g.id} className="house-card card-royal">
                  <div className="text-bold text-royal text-sm">
                    {map.dynasties[g.victimDynastyId]?.name ?? 'House'} vs{' '}
                    {map.dynasties[g.offenderDynastyId]?.name ?? 'Rival'} ({g.opinionPenalty} Opinion)
                  </div>
                  <div className="text-xs text-dim">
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
            <div className="note-empty">
              All realms are internally stable.
            </div>
          ) : (
            <div className="brush-list">
              {map.factions.map((f) => (
                <div key={f.id} className="house-card">
                  <div className="text-bold text-gold text-sm">
                    {map.dynasties[f.dynastyId]?.name}: {f.type.replace('_', ' ')}
                  </div>
                  <div className="text-xs text-muted">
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
            <div className="note-empty">
              Every noble house still has living heirs.
            </div>
          ) : (
            <div className="brush-list">
              {extinctHouses.map((h) => (
                <div key={h.id} className="house-card">
                  <div className="text-bold text-muted text-sm">
                    {h.name} †
                  </div>
                  <div className="text-xs text-dim text-italic">“{h.motto}”</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
